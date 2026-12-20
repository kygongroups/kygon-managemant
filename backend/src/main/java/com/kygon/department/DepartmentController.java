package com.kygon.department;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/departments")
@RequiredArgsConstructor
public class DepartmentController {

    private final DepartmentRepository departmentRepository;
    private final EmployeeRepository employeeRepository;
    private final AuditService auditService;

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional(readOnly = true)
    public ApiResponse<List<DepartmentDto>> list() {
        List<Department> departments = departmentRepository.findAllByDeletedAtIsNullOrderByNameAsc();
        Map<UUID, Employee> employeeMap = employeeRepository.findAll().stream()
                .filter(e -> e.getDeletedAt() == null)
                .collect(Collectors.toMap(Employee::getId, e -> e));

        List<DepartmentDto> result = departments.stream()
                .map(dept -> toDto(dept, employeeMap))
                .toList();
        return ApiResponse.ok(result);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional(readOnly = true)
    public ApiResponse<DepartmentDetailDto> getById(@PathVariable UUID id) {
        Department dept = departmentRepository.findById(id)
                .filter(d -> d.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
        List<Employee> members = employeeRepository.findAllByDepartmentIdAndDeletedAtIsNull(id);
        String headName = null;
        if (dept.getHeadEmployeeId() != null) {
            headName = employeeRepository.findById(dept.getHeadEmployeeId())
                    .map(Employee::getFullName)
                    .orElse(null);
        }

        List<DepartmentMemberDto> memberDtos = members.stream()
                .map(m -> DepartmentMemberDto.builder()
                        .id(m.getId())
                        .employeeCode(m.getEmployeeCode())
                        .fullName(m.getFullName())
                        .email(m.getEmail())
                        .employmentStatus(m.getEmploymentStatus())
                        .build())
                .toList();

        return ApiResponse.ok(DepartmentDetailDto.builder()
                .id(dept.getId())
                .name(dept.getName())
                .code(dept.getCode())
                .description(dept.getDescription())
                .headEmployeeId(dept.getHeadEmployeeId())
                .headEmployeeName(headName)
                .active(dept.isActive())
                .memberCount(members.size())
                .createdAt(dept.getCreatedAt())
                .members(memberDtos)
                .build());
    }

    @PostMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<DepartmentDto> create(@Valid @RequestBody DepartmentRequest request) {
        String code = request.getCode().trim().toUpperCase();
        if (departmentRepository.existsByCodeIgnoreCaseAndDeletedAtIsNull(code)) {
            throw new BusinessException("Department code already exists");
        }
        Department dept = new Department();
        dept.setName(request.getName().trim());
        dept.setCode(code);
        dept.setDescription(request.getDescription());
        dept.setHeadEmployeeId(request.getHeadEmployeeId());
        dept.setActive(request.getActive() == null || request.getActive());
        Department saved = departmentRepository.save(dept);
        auditService.log("CREATE_DEPARTMENT", "DEPARTMENT", saved.getId().toString(), "Created department " + saved.getName());
        return ApiResponse.ok("Department created", toDto(saved, Map.of()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<DepartmentDto> update(@PathVariable UUID id, @Valid @RequestBody DepartmentRequest request) {
        Department dept = departmentRepository.findById(id)
                .filter(d -> d.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
        dept.setName(request.getName().trim());
        dept.setCode(request.getCode().trim().toUpperCase());
        dept.setDescription(request.getDescription());
        dept.setHeadEmployeeId(request.getHeadEmployeeId());
        if (request.getActive() != null) {
            dept.setActive(request.getActive());
        }
        Department saved = departmentRepository.save(dept);
        auditService.log("UPDATE_DEPARTMENT", "DEPARTMENT", id.toString(), "Updated department " + saved.getName());
        return ApiResponse.ok("Department updated", toDto(saved, Map.of()));
    }

    @PostMapping("/{id}/members/{employeeId}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<Void> assignMember(@PathVariable UUID id, @PathVariable UUID employeeId) {
        Department dept = departmentRepository.findById(id)
                .filter(d -> d.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
        Employee emp = employeeRepository.findById(employeeId)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        emp.setDepartmentId(dept.getId());
        employeeRepository.save(emp);
        auditService.log("ASSIGN_DEPARTMENT_MEMBER", "DEPARTMENT", id.toString(),
                "Assigned " + emp.getFullName() + " to " + dept.getName());
        return ApiResponse.ok("Employee assigned to department", null);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        Department dept = departmentRepository.findById(id)
                .filter(d -> d.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
        dept.setActive(false);
        dept.setDeletedAt(Instant.now());
        departmentRepository.save(dept);
        auditService.log("DELETE_DEPARTMENT", "DEPARTMENT", id.toString(), "Archived department " + dept.getName());
        return ApiResponse.ok("Department archived", null);
    }

    private DepartmentDto toDto(Department dept, Map<UUID, Employee> employeeMap) {
        String headName = null;
        if (dept.getHeadEmployeeId() != null) {
            Employee head = employeeMap.get(dept.getHeadEmployeeId());
            if (head == null) {
                head = employeeRepository.findById(dept.getHeadEmployeeId()).orElse(null);
            }
            if (head != null) {
                headName = head.getFullName();
            }
        }
        long count = employeeRepository.findAllByDepartmentIdAndDeletedAtIsNull(dept.getId()).size();
        return DepartmentDto.builder()
                .id(dept.getId())
                .name(dept.getName())
                .code(dept.getCode())
                .description(dept.getDescription())
                .headEmployeeId(dept.getHeadEmployeeId())
                .headEmployeeName(headName)
                .active(dept.isActive())
                .memberCount(count)
                .createdAt(dept.getCreatedAt())
                .build();
    }

    @Data
    public static class DepartmentRequest {
        @NotBlank
        private String name;
        @NotBlank
        private String code;
        private String description;
        private UUID headEmployeeId;
        private Boolean active = true;
    }

    @Data
    @Builder
    public static class DepartmentDto {
        private UUID id;
        private String name;
        private String code;
        private String description;
        private UUID headEmployeeId;
        private String headEmployeeName;
        private boolean active;
        private long memberCount;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class DepartmentDetailDto {
        private UUID id;
        private String name;
        private String code;
        private String description;
        private UUID headEmployeeId;
        private String headEmployeeName;
        private boolean active;
        private long memberCount;
        private Instant createdAt;
        private List<DepartmentMemberDto> members;
    }

    @Data
    @Builder
    public static class DepartmentMemberDto {
        private UUID id;
        private String employeeCode;
        private String fullName;
        private String email;
        private String employmentStatus;
    }
}

