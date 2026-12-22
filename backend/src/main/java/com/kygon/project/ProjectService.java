package com.kygon.project;

import com.kygon.audit.AuditService;
import com.kygon.client.Client;
import com.kygon.client.ClientRepository;
import com.kygon.department.Department;
import com.kygon.department.DepartmentRepository;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.notification.NotificationService;
import com.kygon.security.SecurityUtils;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProjectService {

    private static final Set<String> VALID_STATUSES = Set.of(
            "PLANNING", "IN_PROGRESS", "ON_HOLD", "UNDER_REVIEW", "COMPLETED", "CANCELLED"
    );

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final MilestoneRepository milestoneRepository;
    private final ProjectCommentRepository projectCommentRepository;
    private final ClientRepository clientRepository;
    private final DepartmentRepository departmentRepository;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<ProjectDto> list(String search, String status, Boolean archived) {
        List<Project> all = visibleProjects();

        if (archived != null) {
            all = all.stream().filter(p -> p.isArchived() == archived).toList();
        }
        if (status != null && !status.isBlank()) {
            String s = status.trim().toUpperCase();
            all = all.stream().filter(p -> s.equals(p.getStatus())).toList();
        }
        if (search != null && !search.isBlank()) {
            String q = search.trim().toLowerCase();
            all = all.stream()
                    .filter(p -> p.getName().toLowerCase().contains(q)
                            || p.getCode().toLowerCase().contains(q)
                            || (p.getDescription() != null && p.getDescription().toLowerCase().contains(q)))
                    .toList();
        }

        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));
        Map<UUID, String> deptNames = departmentRepository.findAll().stream()
                .collect(Collectors.toMap(Department::getId, Department::getName));
        Map<UUID, String> empNames = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, Employee::getFullName));

        return all.stream().map(p -> toDto(p, clientNames, deptNames, empNames)).toList();
    }

    @Transactional(readOnly = true)
    public ProjectDetailDto getById(UUID id) {
        Project project = findActiveProject(id);
        enforceReadAccess(project);

        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));
        Map<UUID, String> deptNames = departmentRepository.findAll().stream()
                .collect(Collectors.toMap(Department::getId, Department::getName));
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));

        boolean includeMemberEmails = SecurityUtils.isSuperAdmin() || SecurityUtils.isManager();
        List<ProjectMemberDto> members = projectMemberRepository.findAllByProjectId(id).stream()
                .map(pm -> {
                    Employee e = empMap.get(pm.getEmployeeId());
                    return ProjectMemberDto.builder()
                            .employeeId(pm.getEmployeeId())
                            .employeeCode(e != null ? e.getEmployeeCode() : null)
                            .fullName(e != null ? e.getFullName() : "Unknown")
                            .email(includeMemberEmails && e != null ? e.getEmail() : null)
                            .projectRole(pm.getProjectRole())
                            .assignedAt(pm.getAssignedAt())
                            .build();
                })
                .toList();

        List<Milestone> milestones = milestoneRepository.findAllByProjectIdOrderByDueDateAscCreatedAtAsc(id);
        List<ProjectCommentDto> comments = projectCommentRepository.findAllByProjectIdOrderByCreatedAtDesc(id).stream()
                .map(c -> ProjectCommentDto.builder()
                        .id(c.getId())
                        .projectId(c.getProjectId())
                        .authorId(c.getAuthorId())
                        .authorName(userNames.getOrDefault(c.getAuthorId(), "User"))
                        .content(c.getContent())
                        .createdAt(c.getCreatedAt())
                        .build())
                .toList();

        Map<UUID, String> empNames = empMap.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, en -> en.getValue().getFullName()));

        return ProjectDetailDto.builder()
                .project(toDto(project, clientNames, deptNames, empNames))
                .members(members)
                .milestones(milestones)
                .comments(comments)
                .build();
    }

    @Transactional
    public ProjectDto create(@Valid ProjectRequest request) {
        String code = (request.getCode() != null && !request.getCode().isBlank())
                ? request.getCode().trim().toUpperCase()
                : generateNextCode();
        if (projectRepository.existsByCodeIgnoreCase(code)) {
            throw new BusinessException("Project code already exists: " + code);
        }

        String status = validateStatus(request.getStatus() != null ? request.getStatus() : "PLANNING");
        if (!SecurityUtils.isSuperAdmin() && request.getClientId() != null) {
            Client c = clientRepository.findById(request.getClientId())
                    .filter(cl -> cl.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
            if (!c.isVisibleToManager()) {
                throw new AccessDeniedException("This client is not shared with managers");
            }
        }

        Project project = new Project();
        project.setCode(code);
        project.setName(request.getName().trim());
        project.setDescription(request.getDescription());
        project.setClientId(request.getClientId());
        project.setDepartmentId(request.getDepartmentId());
        project.setProjectManagerId(request.getProjectManagerId());
        project.setStatus(status);
        project.setBudget(SecurityUtils.isSuperAdmin() && request.getBudget() != null ? request.getBudget() : BigDecimal.ZERO);
        project.setProgressPercent(request.getProgressPercent() != null ? request.getProgressPercent() : 0);
        project.setStartDate(request.getStartDate());
        project.setDeadline(request.getDeadline());
        project.setArchived(false);

        Project saved = projectRepository.save(project);

        if (saved.getProjectManagerId() != null) {
            assignMemberInternal(saved.getId(), saved.getProjectManagerId(), "PROJECT_MANAGER");
            employeeRepository.findById(saved.getProjectManagerId()).ifPresent(pm ->
                    notificationService.send(pm.getUserId(), "PROJECT_ASSIGNMENT",
                            "Assigned as Project Manager",
                            "You are assigned as Project Manager for " + saved.getName() + " (" + saved.getCode() + ").",
                            "/projects/" + saved.getId()));
        }

        if (request.getMemberIds() != null) {
            for (UUID memberId : request.getMemberIds()) {
                if (!memberId.equals(saved.getProjectManagerId())) {
                    assignMemberInternal(saved.getId(), memberId, "MEMBER");
                }
            }
        }

        auditService.log("CREATE_PROJECT", "PROJECT", saved.getId().toString(),
                "Created project " + saved.getName() + " (" + saved.getCode() + ")");
        return toSingleDto(saved);
    }

    @Transactional
    public ProjectDto update(UUID id, @Valid ProjectRequest request) {
        Project project = findActiveProject(id);
        enforceManageAccess(project);

        String status = validateStatus(request.getStatus() != null ? request.getStatus() : project.getStatus());
        project.setName(request.getName().trim());
        project.setDescription(request.getDescription());
        project.setClientId(request.getClientId());
        project.setDepartmentId(request.getDepartmentId());
        project.setProjectManagerId(request.getProjectManagerId());
        project.setStatus(status);
        if (SecurityUtils.isSuperAdmin() && request.getBudget() != null) {
            project.setBudget(request.getBudget());
        }
        if (request.getProgressPercent() != null) {
            project.setProgressPercent(request.getProgressPercent());
        }
        project.setStartDate(request.getStartDate());
        project.setDeadline(request.getDeadline());

        Project saved = projectRepository.save(project);
        auditService.log("UPDATE_PROJECT", "PROJECT", id.toString(), "Updated project " + saved.getName());
        return toSingleDto(saved);
    }

    @Transactional
    public ProjectDto setArchived(UUID id, boolean archived) {
        Project project = findActiveProject(id);
        enforceManageAccess(project);
        project.setArchived(archived);
        Project saved = projectRepository.save(project);
        auditService.log(archived ? "ARCHIVE_PROJECT" : "UNARCHIVE_PROJECT", "PROJECT", id.toString(),
                (archived ? "Archived " : "Restored ") + saved.getName());
        return toSingleDto(saved);
    }

    @Transactional
    public void delete(UUID id) {
        Project project = findActiveProject(id);
        enforceManageAccess(project);
        project.setDeletedAt(Instant.now());
        project.setArchived(true);
        projectRepository.save(project);
        auditService.log("DELETE_PROJECT", "PROJECT", id.toString(),
                "Deleted project " + project.getName() + " (" + project.getCode() + ")");
    }

    @Transactional
    public void addMember(UUID projectId, UUID employeeId, String role) {
        Project project = findActiveProject(projectId);
        enforceManageAccess(project);
        Employee emp = employeeRepository.findById(employeeId)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        assignMemberInternal(projectId, employeeId, role != null && !role.isBlank() ? role.trim().toUpperCase() : "MEMBER");
        notificationService.send(emp.getUserId(), "PROJECT_ASSIGNMENT",
                "Added to Project",
                "You were added to project " + project.getName() + ".",
                "/projects/" + projectId);
        auditService.log("ADD_PROJECT_MEMBER", "PROJECT", projectId.toString(),
                "Added " + emp.getFullName() + " to project");
    }

    @Transactional
    public void removeMember(UUID projectId, UUID employeeId) {
        Project project = findActiveProject(projectId);
        enforceManageAccess(project);
        projectMemberRepository.deleteByProjectIdAndEmployeeId(projectId, employeeId);
        auditService.log("REMOVE_PROJECT_MEMBER", "PROJECT", projectId.toString(),
                "Removed employee " + employeeId + " from project");
    }

    @Transactional
    public Milestone createMilestone(UUID projectId, @Valid MilestoneRequest request) {
        Project project = findActiveProject(projectId);
        enforceManageAccess(project);
        Milestone m = new Milestone();
        m.setProjectId(projectId);
        m.setTitle(request.getTitle().trim());
        m.setDescription(request.getDescription());
        m.setDueDate(request.getDueDate());
        m.setStatus(request.getStatus() != null ? request.getStatus().toUpperCase() : "PENDING");
        if ("COMPLETED".equals(m.getStatus())) {
            m.setCompletedAt(Instant.now());
        }
        Milestone saved = milestoneRepository.save(m);
        recalculateProgressFromMilestonesIfApplicable(project);
        auditService.log("CREATE_MILESTONE", "MILESTONE", saved.getId().toString(),
                "Added milestone " + saved.getTitle() + " to project " + project.getCode());
        return saved;
    }

    @Transactional
    public Milestone updateMilestoneStatus(UUID projectId, UUID milestoneId, String status) {
        Project project = findActiveProject(projectId);
        enforceManageAccess(project);
        Milestone m = milestoneRepository.findById(milestoneId)
                .filter(ms -> ms.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResourceNotFoundException("Milestone not found"));
        String normalized = status.trim().toUpperCase();
        m.setStatus(normalized);
        if ("COMPLETED".equals(normalized)) {
            m.setCompletedAt(Instant.now());
            if (project.getClientId() != null) {
                clientRepository.findById(project.getClientId()).ifPresent(c ->
                        notificationService.send(c.getUserId(), "MILESTONE_COMPLETED",
                                "Milestone Completed",
                                "Milestone '" + m.getTitle() + "' on " + project.getName() + " has been completed.",
                                "/projects/" + projectId));
            }
        }
        Milestone saved = milestoneRepository.save(m);
        recalculateProgressFromMilestonesIfApplicable(project);
        return saved;
    }

    @Transactional
    public ProjectCommentDto addComment(UUID projectId, String content) {
        Project project = findActiveProject(projectId);
        enforceReadAccess(project);

        ProjectComment comment = new ProjectComment();
        comment.setProjectId(projectId);
        comment.setAuthorId(SecurityUtils.currentUserId());
        comment.setContent(content.trim());
        comment.setCreatedAt(Instant.now());
        ProjectComment saved = projectCommentRepository.save(comment);

        if (SecurityUtils.isClient() && project.getProjectManagerId() != null) {
            employeeRepository.findById(project.getProjectManagerId()).ifPresent(pm ->
                    notificationService.send(pm.getUserId(), "CLIENT_FEEDBACK",
                            "New Client Feedback on " + project.getName(),
                            content.trim(),
                            "/projects/" + projectId));
        }

        String authorName = userRepository.findById(saved.getAuthorId()).map(User::getFullName).orElse("User");
        return ProjectCommentDto.builder()
                .id(saved.getId())
                .projectId(saved.getProjectId())
                .authorId(saved.getAuthorId())
                .authorName(authorName)
                .content(saved.getContent())
                .createdAt(saved.getCreatedAt())
                .build();
    }

    public boolean canAccessProject(Project project) {
        if (SecurityUtils.isSuperAdmin()) {
            return true;
        }
        if (SecurityUtils.isClient()) {
            Client client = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
            return client != null && client.getId().equals(project.getClientId());
        }
        if (SecurityUtils.isManager()) {
            if (project.getClientId() != null) {
                Client client = clientRepository.findById(project.getClientId())
                        .filter(c -> c.getDeletedAt() == null)
                        .orElse(null);
                return client != null && client.isVisibleToManager();
            }
            Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
            if (emp == null) {
                return false;
            }
            return emp.getId().equals(project.getProjectManagerId())
                    || projectMemberRepository.existsByProjectIdAndEmployeeId(project.getId(), emp.getId())
                    || (emp.getDepartmentId() != null && emp.getDepartmentId().equals(project.getDepartmentId()));
        }
        if (project.getClientId() == null) {
            return false;
        }
        Client client = clientRepository.findById(project.getClientId())
                .filter(c -> c.getDeletedAt() == null)
                .orElse(null);
        return client != null && client.isVisibleToEmployee();
    }

    public void enforceReadAccess(Project project) {
        if (!canAccessProject(project)) {
            throw new AccessDeniedException("You do not have access to this project");
        }
    }

    private void enforceManageAccess(Project project) {
        if (SecurityUtils.isSuperAdmin()) {
            return;
        }
        if (SecurityUtils.isManager() && canAccessProject(project)) {
            return;
        }
        throw new AccessDeniedException("You do not have permission to manage this project");
    }

    private List<Project> visibleProjects() {
        List<Project> all = projectRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        if (SecurityUtils.isSuperAdmin()) {
            return all;
        }
        return all.stream().filter(this::canAccessProject).toList();
    }

    private void assignMemberInternal(UUID projectId, UUID employeeId, String role) {
        if (projectMemberRepository.existsByProjectIdAndEmployeeId(projectId, employeeId)) {
            return;
        }
        ProjectMember pm = new ProjectMember();
        pm.setProjectId(projectId);
        pm.setEmployeeId(employeeId);
        pm.setProjectRole(role);
        pm.setAssignedAt(Instant.now());
        projectMemberRepository.save(pm);
    }

    private void recalculateProgressFromMilestonesIfApplicable(Project project) {
        List<Milestone> milestones = milestoneRepository.findAllByProjectIdOrderByDueDateAscCreatedAtAsc(project.getId());
        if (!milestones.isEmpty()) {
            long completed = milestones.stream().filter(m -> "COMPLETED".equals(m.getStatus())).count();
            int pct = (int) Math.round((completed * 100.0) / milestones.size());
            project.setProgressPercent(pct);
            projectRepository.save(project);
        }
    }

    private Project findActiveProject(UUID id) {
        return projectRepository.findById(id)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
    }

    private String validateStatus(String status) {
        String normalized = status.trim().toUpperCase();
        if (!VALID_STATUSES.contains(normalized)) {
            throw new BusinessException("Invalid project status: " + status);
        }
        return normalized;
    }

    private String generateNextCode() {
        long count = projectRepository.count() + 101;
        String candidate = "PRJ-" + count;
        while (projectRepository.existsByCodeIgnoreCase(candidate)) {
            count++;
            candidate = "PRJ-" + count;
        }
        return candidate;
    }

    private ProjectDto toSingleDto(Project p) {
        String clientName = p.getClientId() != null ? clientRepository.findById(p.getClientId()).map(Client::getCompanyName).orElse(null) : null;
        String deptName = p.getDepartmentId() != null ? departmentRepository.findById(p.getDepartmentId()).map(Department::getName).orElse(null) : null;
        String pmName = p.getProjectManagerId() != null ? employeeRepository.findById(p.getProjectManagerId()).map(Employee::getFullName).orElse(null) : null;
        boolean includeBudget = SecurityUtils.isSuperAdmin();
        return ProjectDto.builder()
                .id(p.getId())
                .code(p.getCode())
                .name(p.getName())
                .description(p.getDescription())
                .clientId(p.getClientId())
                .clientName(clientName)
                .departmentId(p.getDepartmentId())
                .departmentName(deptName)
                .projectManagerId(p.getProjectManagerId())
                .projectManagerName(pmName)
                .status(p.getStatus())
                .budget(includeBudget ? p.getBudget() : null)
                .progressPercent(p.getProgressPercent())
                .startDate(p.getStartDate())
                .deadline(p.getDeadline())
                .archived(p.isArchived())
                .memberCount(projectMemberRepository.findAllByProjectId(p.getId()).size())
                .createdAt(p.getCreatedAt())
                .build();
    }

    private ProjectDto toDto(Project p, Map<UUID, String> clientNames, Map<UUID, String> deptNames, Map<UUID, String> empNames) {
        boolean includeBudget = SecurityUtils.isSuperAdmin();
        return ProjectDto.builder()
                .id(p.getId())
                .code(p.getCode())
                .name(p.getName())
                .description(p.getDescription())
                .clientId(p.getClientId())
                .clientName(p.getClientId() != null ? clientNames.get(p.getClientId()) : null)
                .departmentId(p.getDepartmentId())
                .departmentName(p.getDepartmentId() != null ? deptNames.get(p.getDepartmentId()) : null)
                .projectManagerId(p.getProjectManagerId())
                .projectManagerName(p.getProjectManagerId() != null ? empNames.get(p.getProjectManagerId()) : null)
                .status(p.getStatus())
                .budget(includeBudget ? p.getBudget() : null)
                .progressPercent(p.getProgressPercent())
                .startDate(p.getStartDate())
                .deadline(p.getDeadline())
                .archived(p.isArchived())
                .memberCount(projectMemberRepository.findAllByProjectId(p.getId()).size())
                .createdAt(p.getCreatedAt())
                .build();
    }

    @Data
    public static class ProjectRequest {
        private String code;
        @NotBlank
        private String name;
        private String description;
        private UUID clientId;
        private UUID departmentId;
        private UUID projectManagerId;
        private String status = "PLANNING";
        private BigDecimal budget = BigDecimal.ZERO;
        @Min(0) @Max(100)
        private Integer progressPercent = 0;
        private LocalDate startDate;
        private LocalDate deadline;
        private List<UUID> memberIds;
    }

    @Data
    public static class MilestoneRequest {
        @NotBlank
        private String title;
        private String description;
        private LocalDate dueDate;
        private String status = "PENDING";
    }

    @Data
    @Builder
    public static class ProjectDto {
        private UUID id;
        private String code;
        private String name;
        private String description;
        private UUID clientId;
        private String clientName;
        private UUID departmentId;
        private String departmentName;
        private UUID projectManagerId;
        private String projectManagerName;
        private String status;
        private BigDecimal budget;
        private int progressPercent;
        private LocalDate startDate;
        private LocalDate deadline;
        private boolean archived;
        private long memberCount;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class ProjectMemberDto {
        private UUID employeeId;
        private String employeeCode;
        private String fullName;
        private String email;
        private String projectRole;
        private Instant assignedAt;
    }

    @Data
    @Builder
    public static class ProjectCommentDto {
        private UUID id;
        private UUID projectId;
        private UUID authorId;
        private String authorName;
        private String content;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class ProjectDetailDto {
        private ProjectDto project;
        private List<ProjectMemberDto> members;
        private List<Milestone> milestones;
        private List<ProjectCommentDto> comments;
    }
}

