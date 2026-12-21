package com.kygon.employee;

import com.kygon.audit.AuditService;
import com.kygon.common.FileStorageService;
import com.kygon.common.PageResponse;
import com.kygon.department.Department;
import com.kygon.department.DepartmentRepository;
import com.kygon.department.Designation;
import com.kygon.department.DesignationRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.notification.NotificationService;
import com.kygon.security.SecurityUtils;
import com.kygon.user.Role;
import com.kygon.user.RoleRepository;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.persistence.criteria.Predicate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EmployeeService {

    private final EmployeeRepository employeeRepository;
    private final EmployeeDocumentRepository employeeDocumentRepository;
    private final DepartmentRepository departmentRepository;
    private final DesignationRepository designationRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public PageResponse<EmployeeDto> list(String search, UUID departmentId, String status, int page, int size, String sortBy, String sortDir) {
        String safeSort = switch (sortBy != null ? sortBy : "createdAt") {
            case "firstName", "lastName", "email", "employeeCode", "joiningDate", "employmentStatus", "createdAt" -> sortBy;
            default -> "createdAt";
        };
        Sort sort = "asc".equalsIgnoreCase(sortDir) ? Sort.by(safeSort).ascending() : Sort.by(safeSort).descending();
        String normalizedSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        String normalizedStatus = (status != null && !status.isBlank()) ? status.trim().toUpperCase() : null;

        Specification<Employee> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.isNull(root.get("deletedAt")));
            if (normalizedSearch != null) {
                String pattern = "%" + normalizedSearch.toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.<String>get("firstName")), pattern),
                        cb.like(cb.lower(root.<String>get("lastName")), pattern),
                        cb.like(cb.lower(root.<String>get("email")), pattern),
                        cb.like(cb.lower(root.<String>get("employeeCode")), pattern)
                ));
            }
            if (departmentId != null) {
                predicates.add(cb.equal(root.get("departmentId"), departmentId));
            }
            if (normalizedStatus != null) {
                predicates.add(cb.equal(root.get("employmentStatus"), normalizedStatus));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Employee> result = employeeRepository.findAll(spec, PageRequest.of(page, size, sort));
        Map<UUID, String> deptMap = departmentRepository.findAll().stream()
                .collect(Collectors.toMap(Department::getId, Department::getName));
        Map<UUID, String> desigMap = designationRepository.findAll().stream()
                .collect(Collectors.toMap(Designation::getId, Designation::getTitle));
        Map<UUID, String> empNames = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, Employee::getFullName));

        boolean includeSalary = SecurityUtils.isSuperAdmin();
        UUID currentUserId = SecurityUtils.currentUserId();

        Page<EmployeeDto> mapped = result.map(e -> toDto(e, deptMap, desigMap, empNames,
                includeSalary || currentUserId.equals(e.getUserId())));
        return PageResponse.from(mapped);
    }

    @Transactional(readOnly = true)
    public List<EmployeeSummaryDto> listAllCompact() {
        Map<UUID, String> deptMap = departmentRepository.findAll().stream()
                .collect(Collectors.toMap(Department::getId, Department::getName));
        return employeeRepository.findAll().stream()
                .filter(e -> e.getDeletedAt() == null && !"TERMINATED".equalsIgnoreCase(e.getEmploymentStatus()))
                .map(e -> EmployeeSummaryDto.builder()
                        .id(e.getId())
                        .userId(e.getUserId())
                        .employeeCode(e.getEmployeeCode())
                        .fullName(e.getFullName())
                        .email(e.getEmail())
                        .departmentId(e.getDepartmentId())
                        .departmentName(e.getDepartmentId() != null ? deptMap.get(e.getDepartmentId()) : null)
                        .build())
                .toList();
    }

    @Transactional(readOnly = true)
    public EmployeeDto getById(UUID id) {
        Employee emp = employeeRepository.findById(id)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        if (!SecurityUtils.isSuperAdmin() && !SecurityUtils.isManager()
                && !SecurityUtils.currentUserId().equals(emp.getUserId())) {
            throw new AccessDeniedException("Employees can only view their own profile");
        }
        return enrichSingle(emp);
    }

    @Transactional(readOnly = true)
    public EmployeeDto getMyProfile() {
        UUID userId = SecurityUtils.currentUserId();
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee profile not linked to this account"));
        return enrichSingle(emp);
    }

    @Transactional
    public EmployeeDto create(@Valid EmployeeRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        if (employeeRepository.existsByEmailIgnoreCase(email)) {
            throw new BusinessException("An employee with this email already exists");
        }

        String code = (request.getEmployeeCode() != null && !request.getEmployeeCode().isBlank())
                ? request.getEmployeeCode().trim().toUpperCase()
                : generateNextEmployeeCode();

        if (employeeRepository.existsByEmployeeCodeIgnoreCase(code)) {
            throw new BusinessException("Employee code already exists: " + code);
        }

        UUID linkedUserId = request.getUserId();
        if (linkedUserId == null && Boolean.TRUE.equals(request.getCreateUserAccount())) {
            if (userRepository.existsByEmailIgnoreCase(email)) {
                throw new BusinessException("A user account with this email already exists");
            }
            String roleName = (request.getRole() != null && !request.getRole().isBlank())
                    ? request.getRole().trim().toUpperCase()
                    : "EMPLOYEE";
            Role role = roleRepository.findByName(roleName)
                    .orElseThrow(() -> new BusinessException("Role not found: " + roleName));
            User user = new User();
            user.setEmail(email);
            user.setFullName(request.getFirstName().trim() + " " + request.getLastName().trim());
            user.setPhone(request.getPhone());
            String rawPassword = (request.getInitialPassword() != null && !request.getInitialPassword().isBlank())
                    ? request.getInitialPassword()
                    : "Kygon@2026";
            user.setPasswordHash(passwordEncoder.encode(rawPassword));
            user.setActive(true);
            user.setRoles(Set.of(role));
            linkedUserId = userRepository.save(user).getId();
        }

        Employee emp = new Employee();
        emp.setEmployeeCode(code);
        emp.setUserId(linkedUserId);
        emp.setDepartmentId(request.getDepartmentId());
        emp.setDesignationId(request.getDesignationId());
        emp.setReportingManagerId(request.getReportingManagerId());
        emp.setFirstName(request.getFirstName().trim());
        emp.setLastName(request.getLastName().trim());
        emp.setEmail(email);
        emp.setPhone(request.getPhone());
        emp.setJoiningDate(request.getJoiningDate());
        emp.setEmploymentStatus(request.getEmploymentStatus() != null ? request.getEmploymentStatus().toUpperCase() : "ACTIVE");
        emp.setEmploymentType(request.getEmploymentType() != null ? request.getEmploymentType().toUpperCase() : "FULL_TIME");
        emp.setSalary(request.getSalary());
        emp.setAddress(request.getAddress());
        emp.setEmergencyContactName(request.getEmergencyContactName());
        emp.setEmergencyContactPhone(request.getEmergencyContactPhone());
        emp.setWorkHistory(request.getWorkHistory());
        if (request.getLeaveBalance() != null) {
            emp.setLeaveBalance(request.getLeaveBalance());
        }

        Employee saved = employeeRepository.save(emp);
        auditService.log("CREATE_EMPLOYEE", "EMPLOYEE", saved.getId().toString(),
                "Created employee " + saved.getFullName() + " (" + saved.getEmployeeCode() + ")");

        if (saved.getUserId() != null) {
            notificationService.send(saved.getUserId(), "ONBOARDING",
                    "Welcome to Kygon", "Your employee profile (" + saved.getEmployeeCode() + ") has been created.", "/profile");
        }
        return enrichSingle(saved);
    }

    @Transactional
    public EmployeeDto update(UUID id, @Valid EmployeeRequest request) {
        Employee emp = employeeRepository.findById(id)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));

        boolean isAdmin = SecurityUtils.isSuperAdmin();
        boolean isSelf = SecurityUtils.currentUserId().equals(emp.getUserId());
        if (!isAdmin && !isSelf) {
            throw new AccessDeniedException("You do not have permission to update this employee");
        }

        if (isAdmin) {
            emp.setFirstName(request.getFirstName().trim());
            emp.setLastName(request.getLastName().trim());
            emp.setDepartmentId(request.getDepartmentId());
            emp.setDesignationId(request.getDesignationId());
            emp.setReportingManagerId(request.getReportingManagerId());
            if (request.getJoiningDate() != null) {
                emp.setJoiningDate(request.getJoiningDate());
            }
            if (request.getEmploymentStatus() != null) {
                emp.setEmploymentStatus(request.getEmploymentStatus().toUpperCase());
            }
            if (request.getEmploymentType() != null) {
                emp.setEmploymentType(request.getEmploymentType().toUpperCase());
            }
            if (request.getSalary() != null) {
                emp.setSalary(request.getSalary());
            }
            emp.setWorkHistory(request.getWorkHistory());
            if (request.getLeaveBalance() != null) {
                emp.setLeaveBalance(request.getLeaveBalance());
            }
        }

        emp.setPhone(request.getPhone());
        emp.setAddress(request.getAddress());
        emp.setEmergencyContactName(request.getEmergencyContactName());
        emp.setEmergencyContactPhone(request.getEmergencyContactPhone());

        Employee saved = employeeRepository.save(emp);
        auditService.log("UPDATE_EMPLOYEE", "EMPLOYEE", id.toString(), "Updated employee " + saved.getFullName());
        return enrichSingle(saved);
    }

    @Transactional
    public EmployeeDto updateStatus(UUID id, String status) {
        Employee emp = employeeRepository.findById(id)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        String normalized = status.trim().toUpperCase();
        emp.setEmploymentStatus(normalized);
        if ("INACTIVE".equals(normalized) || "TERMINATED".equals(normalized)) {
            if (emp.getUserId() != null) {
                userRepository.findById(emp.getUserId()).ifPresent(u -> {
                    u.setActive(false);
                    userRepository.save(u);
                });
            }
        } else if ("ACTIVE".equals(normalized) && emp.getUserId() != null) {
            userRepository.findById(emp.getUserId()).ifPresent(u -> {
                u.setActive(true);
                userRepository.save(u);
            });
        }
        Employee saved = employeeRepository.save(emp);
        auditService.log("UPDATE_EMPLOYEE_STATUS", "EMPLOYEE", id.toString(), "Status=" + normalized);
        return enrichSingle(saved);
    }

    @Transactional
    public EmployeeDto uploadPhoto(UUID id, MultipartFile file) {
        Employee emp = employeeRepository.findById(id)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        if (!SecurityUtils.isSuperAdmin() && !SecurityUtils.currentUserId().equals(emp.getUserId())) {
            throw new AccessDeniedException("Cannot update another employee's photo");
        }
        var stored = fileStorageService.store(file, "employee-photos/" + id);
        emp.setProfilePhotoUrl(stored.storagePath());
        Employee saved = employeeRepository.save(emp);
        auditService.log("UPLOAD_EMPLOYEE_PHOTO", "EMPLOYEE", id.toString(), "Uploaded profile photo");
        return enrichSingle(saved);
    }

    @Transactional(readOnly = true)
    public Resource loadPhoto(UUID id) {
        Employee emp = employeeRepository.findById(id)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        if (!SecurityUtils.isSuperAdmin() && !SecurityUtils.isManager()
                && !SecurityUtils.currentUserId().equals(emp.getUserId())) {
            throw new AccessDeniedException("Employees can only access their own profile photo");
        }
        if (emp.getProfilePhotoUrl() == null || emp.getProfilePhotoUrl().isBlank()) {
            throw new ResourceNotFoundException("Profile photo not found");
        }
        return fileStorageService.loadAsResource(emp.getProfilePhotoUrl());
    }

    @Transactional
    public EmployeeDocument uploadDocument(UUID employeeId, String title, MultipartFile file) {
        Employee emp = employeeRepository.findById(employeeId)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        if (!SecurityUtils.isSuperAdmin() && !SecurityUtils.currentUserId().equals(emp.getUserId())) {
            throw new AccessDeniedException("Cannot upload document for another employee");
        }
        var stored = fileStorageService.store(file, "employee-docs/" + employeeId);
        EmployeeDocument doc = new EmployeeDocument();
        doc.setEmployeeId(employeeId);
        doc.setTitle(title != null && !title.isBlank() ? title.trim() : stored.originalFileName());
        doc.setFileName(stored.originalFileName());
        doc.setStoragePath(stored.storagePath());
        doc.setContentType(stored.contentType());
        doc.setFileSize(stored.fileSize());
        doc.setUploadedAt(Instant.now());
        EmployeeDocument saved = employeeDocumentRepository.save(doc);
        auditService.log("UPLOAD_EMPLOYEE_DOCUMENT", "EMPLOYEE_DOCUMENT", saved.getId().toString(),
                "Uploaded " + saved.getFileName() + " for employee " + employeeId);
        return saved;
    }

    @Transactional(readOnly = true)
    public List<EmployeeDocument> listDocuments(UUID employeeId) {
        Employee emp = employeeRepository.findById(employeeId)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        authorizeDocAccess(emp);
        return employeeDocumentRepository.findAllByEmployeeIdOrderByUploadedAtDesc(employeeId);
    }

    @Transactional(readOnly = true)
    public EmployeeDocumentDownload loadDocument(UUID employeeId, UUID docId) {
        Employee emp = employeeRepository.findById(employeeId)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        authorizeDocAccess(emp);
        EmployeeDocument doc = employeeDocumentRepository.findById(docId)
                .filter(d -> d.getEmployeeId().equals(employeeId))
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        return new EmployeeDocumentDownload(doc, fileStorageService.loadAsResource(doc.getStoragePath()));
    }

    private void authorizeDocAccess(Employee emp) {
        if (SecurityUtils.isSuperAdmin() || SecurityUtils.currentUserId().equals(emp.getUserId())) {
            return;
        }
        if (SecurityUtils.isManager()) {
            Employee currentEmp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
            if (currentEmp != null && currentEmp.getId().equals(emp.getReportingManagerId())) {
                return;
            }
        }
        throw new AccessDeniedException("You do not have permission to access this employee's documents");
    }

    private String generateNextEmployeeCode() {
        long count = employeeRepository.count() + 1;
        String candidate = String.format("KYG-%03d", count);
        while (employeeRepository.existsByEmployeeCodeIgnoreCase(candidate)) {
            count++;
            candidate = String.format("KYG-%03d", count);
        }
        return candidate;
    }

    private EmployeeDto enrichSingle(Employee e) {
        String deptName = e.getDepartmentId() != null
                ? departmentRepository.findById(e.getDepartmentId()).map(Department::getName).orElse(null)
                : null;
        String desigTitle = e.getDesignationId() != null
                ? designationRepository.findById(e.getDesignationId()).map(Designation::getTitle).orElse(null)
                : null;
        String managerName = e.getReportingManagerId() != null
                ? employeeRepository.findById(e.getReportingManagerId()).map(Employee::getFullName).orElse(null)
                : null;
        boolean includeSalary = SecurityUtils.isSuperAdmin() || SecurityUtils.currentUserId().equals(e.getUserId());

        return EmployeeDto.builder()
                .id(e.getId())
                .employeeCode(e.getEmployeeCode())
                .userId(e.getUserId())
                .departmentId(e.getDepartmentId())
                .departmentName(deptName)
                .designationId(e.getDesignationId())
                .designationTitle(desigTitle)
                .reportingManagerId(e.getReportingManagerId())
                .reportingManagerName(managerName)
                .firstName(e.getFirstName())
                .lastName(e.getLastName())
                .fullName(e.getFullName())
                .email(e.getEmail())
                .phone(e.getPhone())
                .profilePhotoUrl(e.getProfilePhotoUrl())
                .joiningDate(e.getJoiningDate())
                .employmentStatus(e.getEmploymentStatus())
                .employmentType(e.getEmploymentType())
                .salary(includeSalary ? e.getSalary() : null)
                .address(e.getAddress())
                .emergencyContactName(e.getEmergencyContactName())
                .emergencyContactPhone(e.getEmergencyContactPhone())
                .workHistory(e.getWorkHistory())
                .leaveBalance(e.getLeaveBalance())
                .createdAt(e.getCreatedAt())
                .build();
    }

    private EmployeeDto toDto(Employee e, Map<UUID, String> deptMap, Map<UUID, String> desigMap,
                              Map<UUID, String> empNames, boolean includeSalary) {
        return EmployeeDto.builder()
                .id(e.getId())
                .employeeCode(e.getEmployeeCode())
                .userId(e.getUserId())
                .departmentId(e.getDepartmentId())
                .departmentName(e.getDepartmentId() != null ? deptMap.get(e.getDepartmentId()) : null)
                .designationId(e.getDesignationId())
                .designationTitle(e.getDesignationId() != null ? desigMap.get(e.getDesignationId()) : null)
                .reportingManagerId(e.getReportingManagerId())
                .reportingManagerName(e.getReportingManagerId() != null ? empNames.get(e.getReportingManagerId()) : null)
                .firstName(e.getFirstName())
                .lastName(e.getLastName())
                .fullName(e.getFullName())
                .email(e.getEmail())
                .phone(e.getPhone())
                .profilePhotoUrl(e.getProfilePhotoUrl())
                .joiningDate(e.getJoiningDate())
                .employmentStatus(e.getEmploymentStatus())
                .employmentType(e.getEmploymentType())
                .salary(includeSalary ? e.getSalary() : null)
                .address(e.getAddress())
                .emergencyContactName(e.getEmergencyContactName())
                .emergencyContactPhone(e.getEmergencyContactPhone())
                .workHistory(e.getWorkHistory())
                .leaveBalance(e.getLeaveBalance())
                .createdAt(e.getCreatedAt())
                .build();
    }

    public record EmployeeDocumentDownload(EmployeeDocument document, Resource resource) {
    }

    @Data
    public static class EmployeeRequest {
        private String employeeCode;
        private UUID userId;
        private UUID departmentId;
        private UUID designationId;
        private UUID reportingManagerId;
        @NotBlank
        private String firstName;
        @NotBlank
        private String lastName;
        @NotBlank @Email
        private String email;
        private String phone;
        @NotNull
        private LocalDate joiningDate;
        private String employmentStatus = "ACTIVE";
        private String employmentType = "FULL_TIME";
        private BigDecimal salary;
        private String address;
        private String emergencyContactName;
        private String emergencyContactPhone;
        private String workHistory;
        private Integer leaveBalance;
        private Boolean createUserAccount = true;
        private String role = "EMPLOYEE";
        private String initialPassword;
    }

    @Data
    @Builder
    public static class EmployeeDto {
        private UUID id;
        private String employeeCode;
        private UUID userId;
        private UUID departmentId;
        private String departmentName;
        private UUID designationId;
        private String designationTitle;
        private UUID reportingManagerId;
        private String reportingManagerName;
        private String firstName;
        private String lastName;
        private String fullName;
        private String email;
        private String phone;
        private String profilePhotoUrl;
        private LocalDate joiningDate;
        private String employmentStatus;
        private String employmentType;
        private BigDecimal salary;
        private String address;
        private String emergencyContactName;
        private String emergencyContactPhone;
        private String workHistory;
        private int leaveBalance;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class EmployeeSummaryDto {
        private UUID id;
        private UUID userId;
        private String employeeCode;
        private String fullName;
        private String email;
        private UUID departmentId;
        private String departmentName;
    }
}

