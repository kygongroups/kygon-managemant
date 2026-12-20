package com.kygon.task;

import com.kygon.audit.AuditService;
import com.kygon.common.FileStorageService;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.notification.NotificationService;
import com.kygon.project.Project;
import com.kygon.project.ProjectRepository;
import com.kygon.project.ProjectService;
import com.kygon.security.SecurityUtils;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TaskService {

    private static final Set<String> VALID_STATUSES = Set.of("TODO", "IN_PROGRESS", "UNDER_REVIEW", "COMPLETED", "BLOCKED");
    private static final Set<String> VALID_PRIORITIES = Set.of("LOW", "MEDIUM", "HIGH", "URGENT");

    private final TaskRepository taskRepository;
    private final TaskAssigneeRepository taskAssigneeRepository;
    private final TaskCommentRepository taskCommentRepository;
    private final TaskAttachmentRepository taskAttachmentRepository;
    private final TaskHistoryRepository taskHistoryRepository;
    private final ProjectRepository projectRepository;
    private final ProjectService projectService;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<TaskDto> list(UUID projectId, String status, String priority, UUID assigneeId,
                              Boolean overdueOnly, String search) {
        if (SecurityUtils.isClient()) {
            throw new AccessDeniedException("Clients cannot access internal task boards");
        }

        List<Task> tasks = projectId != null
                ? taskRepository.findAllByProjectIdOrderByCreatedAtDesc(projectId)
                : taskRepository.findAllByOrderByCreatedAtDesc();

        Map<UUID, Project> projectMap = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));

        Employee currentEmp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);

        if (!SecurityUtils.isSuperAdmin()) {
            tasks = tasks.stream().filter(t -> {
                Project proj = projectMap.get(t.getProjectId());
                if (proj == null || proj.getDeletedAt() != null) {
                    return false;
                }
                if (SecurityUtils.isManager() && projectService.canAccessProject(proj)) {
                    return true;
                }
                return currentEmp != null && (taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), currentEmp.getId())
                        || projectService.canAccessProject(proj));
            }).toList();
        }

        LocalDate today = LocalDate.now();
        if (status != null && !status.isBlank()) {
            String s = status.trim().toUpperCase();
            tasks = tasks.stream().filter(t -> s.equals(t.getStatus())).toList();
        }
        if (priority != null && !priority.isBlank()) {
            String p = priority.trim().toUpperCase();
            tasks = tasks.stream().filter(t -> p.equals(t.getPriority())).toList();
        }
        if (assigneeId != null) {
            tasks = tasks.stream()
                    .filter(t -> taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), assigneeId))
                    .toList();
        }
        if (Boolean.TRUE.equals(overdueOnly)) {
            tasks = tasks.stream()
                    .filter(t -> t.getDueDate() != null && t.getDueDate().isBefore(today) && !"COMPLETED".equals(t.getStatus()))
                    .toList();
        }
        if (search != null && !search.isBlank()) {
            String q = search.trim().toLowerCase();
            tasks = tasks.stream()
                    .filter(t -> t.getTitle().toLowerCase().contains(q)
                            || (t.getDescription() != null && t.getDescription().toLowerCase().contains(q)))
                    .toList();
        }

        return tasks.stream().map(t -> toDto(t, projectMap, empMap)).toList();
    }

    @Transactional(readOnly = true)
    public TaskDetailDto getById(UUID id) {
        if (SecurityUtils.isClient()) {
            throw new AccessDeniedException("Forbidden");
        }
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        enforceTaskReadAccess(task);

        Map<UUID, Project> projectMap = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));

        List<TaskCommentDto> comments = taskCommentRepository.findAllByTaskIdOrderByCreatedAtDesc(id).stream()
                .map(c -> TaskCommentDto.builder()
                        .id(c.getId())
                        .taskId(c.getTaskId())
                        .authorId(c.getAuthorId())
                        .authorName(userNames.getOrDefault(c.getAuthorId(), "User"))
                        .content(c.getContent())
                        .createdAt(c.getCreatedAt())
                        .build())
                .toList();

        List<TaskHistoryDto> history = taskHistoryRepository.findAllByTaskIdOrderByChangedAtDesc(id).stream()
                .map(h -> TaskHistoryDto.builder()
                        .id(h.getId())
                        .fieldName(h.getFieldName())
                        .oldValue(h.getOldValue())
                        .newValue(h.getNewValue())
                        .changedByName(h.getChangedById() != null ? userNames.getOrDefault(h.getChangedById(), "System") : "System")
                        .changedAt(h.getChangedAt())
                        .build())
                .toList();

        return TaskDetailDto.builder()
                .task(toDto(task, projectMap, empMap))
                .comments(comments)
                .attachments(taskAttachmentRepository.findAllByTaskIdOrderByUploadedAtDesc(id))
                .history(history)
                .build();
    }

    @Transactional
    public TaskDto create(@Valid TaskRequest request) {
        Project project = projectRepository.findById(request.getProjectId())
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        projectService.enforceReadAccess(project);

        String status = validateStatus(request.getStatus() != null ? request.getStatus() : "TODO");
        String priority = validatePriority(request.getPriority() != null ? request.getPriority() : "MEDIUM");

        Task task = new Task();
        task.setProjectId(project.getId());
        task.setTitle(request.getTitle().trim());
        task.setDescription(request.getDescription());
        task.setStatus(status);
        task.setPriority(priority);
        task.setDueDate(request.getDueDate());
        task.setEstimatedHours(request.getEstimatedHours());
        task.setCreatedById(SecurityUtils.currentUserId());
        Task saved = taskRepository.save(task);

        recordHistory(saved.getId(), "status", null, status);
        if (request.getAssigneeIds() != null) {
            for (UUID empId : request.getAssigneeIds()) {
                assignEmployee(saved, empId);
            }
        }

        auditService.log("CREATE_TASK", "TASK", saved.getId().toString(),
                "Created task '" + saved.getTitle() + "' in project " + project.getCode());
        return toSingleDto(saved);
    }

    @Transactional
    public TaskDto update(UUID id, @Valid TaskRequest request) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        Project project = projectRepository.findById(task.getProjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        projectService.enforceReadAccess(project);

        String newStatus = validateStatus(request.getStatus() != null ? request.getStatus() : task.getStatus());
        String newPriority = validatePriority(request.getPriority() != null ? request.getPriority() : task.getPriority());

        if (!Objects.equals(task.getStatus(), newStatus)) {
            recordHistory(id, "status", task.getStatus(), newStatus);
        }
        if (!Objects.equals(task.getPriority(), newPriority)) {
            recordHistory(id, "priority", task.getPriority(), newPriority);
        }
        if (!Objects.equals(task.getDueDate(), request.getDueDate())) {
            recordHistory(id, "dueDate",
                    task.getDueDate() != null ? task.getDueDate().toString() : null,
                    request.getDueDate() != null ? request.getDueDate().toString() : null);
        }

        task.setTitle(request.getTitle().trim());
        task.setDescription(request.getDescription());
        task.setStatus(newStatus);
        task.setPriority(newPriority);
        task.setDueDate(request.getDueDate());
        task.setEstimatedHours(request.getEstimatedHours());
        Task saved = taskRepository.save(task);

        if (request.getAssigneeIds() != null) {
            taskAssigneeRepository.deleteAllByTaskId(id);
            for (UUID empId : request.getAssigneeIds()) {
                assignEmployee(saved, empId);
            }
        }

        auditService.log("UPDATE_TASK", "TASK", id.toString(), "Updated task " + saved.getTitle());
        return toSingleDto(saved);
    }

    @Transactional
    public TaskDto updateStatus(UUID id, String status) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        enforceTaskWriteStatusAccess(task);

        String normalized = validateStatus(status);
        String old = task.getStatus();
        if (!old.equals(normalized)) {
            task.setStatus(normalized);
            taskRepository.save(task);
            recordHistory(id, "status", old, normalized);
            auditService.log("UPDATE_TASK_STATUS", "TASK", id.toString(),
                    "Task '" + task.getTitle() + "' moved from " + old + " to " + normalized);
            if ("COMPLETED".equals(normalized) || "UNDER_REVIEW".equals(normalized)) {
                notificationService.send(task.getCreatedById(), "TASK_STATUS",
                        "Task Status Updated",
                        "Task '" + task.getTitle() + "' is now " + normalized.replace('_', ' ') + ".",
                        "/tasks");
            }
        }
        return toSingleDto(task);
    }

    @Transactional
    public TaskCommentDto addComment(UUID id, String content) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        enforceTaskReadAccess(task);

        TaskComment comment = new TaskComment();
        comment.setTaskId(id);
        comment.setAuthorId(SecurityUtils.currentUserId());
        comment.setContent(content.trim());
        comment.setCreatedAt(Instant.now());
        TaskComment saved = taskCommentRepository.save(comment);

        String authorName = userRepository.findById(saved.getAuthorId()).map(User::getFullName).orElse("User");
        return TaskCommentDto.builder()
                .id(saved.getId())
                .taskId(saved.getTaskId())
                .authorId(saved.getAuthorId())
                .authorName(authorName)
                .content(saved.getContent())
                .createdAt(saved.getCreatedAt())
                .build();
    }

    @Transactional
    public TaskAttachment uploadAttachment(UUID taskId, MultipartFile file) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        enforceTaskReadAccess(task);
        var stored = fileStorageService.store(file, "task-attachments/" + taskId);

        TaskAttachment attachment = new TaskAttachment();
        attachment.setTaskId(taskId);
        attachment.setFileName(stored.originalFileName());
        attachment.setStoragePath(stored.storagePath());
        attachment.setContentType(stored.contentType());
        attachment.setFileSize(stored.fileSize());
        attachment.setUploadedById(SecurityUtils.currentUserId());
        attachment.setUploadedAt(Instant.now());
        return taskAttachmentRepository.save(attachment);
    }

    @Transactional(readOnly = true)
    public TaskAttachmentDownload loadAttachment(UUID taskId, UUID attachmentId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        enforceTaskReadAccess(task);
        TaskAttachment att = taskAttachmentRepository.findById(attachmentId)
                .filter(a -> a.getTaskId().equals(taskId))
                .orElseThrow(() -> new ResourceNotFoundException("Attachment not found"));
        return new TaskAttachmentDownload(att, fileStorageService.loadAsResource(att.getStoragePath()));
    }

    private void assignEmployee(Task task, UUID empId) {
        Employee emp = employeeRepository.findById(empId)
                .filter(e -> e.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Assignee employee not found"));
        TaskAssignee ta = new TaskAssignee();
        ta.setTaskId(task.getId());
        ta.setEmployeeId(empId);
        taskAssigneeRepository.save(ta);
        notificationService.send(emp.getUserId(), "TASK_ASSIGNMENT",
                "New Task Assigned",
                "You have been assigned to '" + task.getTitle() + "'.",
                "/tasks");
    }

    private void enforceTaskReadAccess(Task task) {
        if (SecurityUtils.isSuperAdmin()) {
            return;
        }
        Project project = projectRepository.findById(task.getProjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        if (SecurityUtils.isManager() && projectService.canAccessProject(project)) {
            return;
        }
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
        if (emp != null && (taskAssigneeRepository.existsByTaskIdAndEmployeeId(task.getId(), emp.getId())
                || projectService.canAccessProject(project))) {
            return;
        }
        throw new AccessDeniedException("You do not have access to this task");
    }

    private void enforceTaskWriteStatusAccess(Task task) {
        if (SecurityUtils.isSuperAdmin()) {
            return;
        }
        Project project = projectRepository.findById(task.getProjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        if (SecurityUtils.isManager() && projectService.canAccessProject(project)) {
            return;
        }
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
        if (emp != null && taskAssigneeRepository.existsByTaskIdAndEmployeeId(task.getId(), emp.getId())) {
            return;
        }
        throw new AccessDeniedException("Only task assignees or authorized managers can update this task");
    }

    private void recordHistory(UUID taskId, String field, String oldVal, String newVal) {
        TaskHistory history = new TaskHistory();
        history.setTaskId(taskId);
        history.setChangedById(SecurityUtils.currentUserId());
        history.setFieldName(field);
        history.setOldValue(oldVal);
        history.setNewValue(newVal);
        history.setChangedAt(Instant.now());
        taskHistoryRepository.save(history);
    }

    private String validateStatus(String status) {
        String normalized = status.trim().toUpperCase();
        if (!VALID_STATUSES.contains(normalized)) {
            throw new BusinessException("Invalid task status: " + status);
        }
        return normalized;
    }

    private String validatePriority(String priority) {
        String normalized = priority.trim().toUpperCase();
        if (!VALID_PRIORITIES.contains(normalized)) {
            throw new BusinessException("Invalid task priority: " + priority);
        }
        return normalized;
    }

    private TaskDto toSingleDto(Task t) {
        Map<UUID, Project> projectMap = projectRepository.findAll().stream().collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream().collect(Collectors.toMap(Employee::getId, e -> e));
        return toDto(t, projectMap, empMap);
    }

    private TaskDto toDto(Task t, Map<UUID, Project> projectMap, Map<UUID, Employee> empMap) {
        Project project = projectMap.get(t.getProjectId());
        List<AssigneeDto> assignees = taskAssigneeRepository.findAllByTaskId(t.getId()).stream()
                .map(ta -> {
                    Employee e = empMap.get(ta.getEmployeeId());
                    return AssigneeDto.builder()
                            .employeeId(ta.getEmployeeId())
                            .employeeCode(e != null ? e.getEmployeeCode() : null)
                            .fullName(e != null ? e.getFullName() : "Unknown")
                            .build();
                })
                .toList();
        boolean overdue = t.getDueDate() != null && t.getDueDate().isBefore(LocalDate.now()) && !"COMPLETED".equals(t.getStatus());

        return TaskDto.builder()
                .id(t.getId())
                .projectId(t.getProjectId())
                .projectCode(project != null ? project.getCode() : null)
                .projectName(project != null ? project.getName() : null)
                .title(t.getTitle())
                .description(t.getDescription())
                .status(t.getStatus())
                .priority(t.getPriority())
                .dueDate(t.getDueDate())
                .overdue(overdue)
                .estimatedHours(t.getEstimatedHours())
                .assignees(assignees)
                .createdAt(t.getCreatedAt())
                .updatedAt(t.getUpdatedAt())
                .build();
    }

    public record TaskAttachmentDownload(TaskAttachment attachment, Resource resource) {
    }

    @Data
    public static class TaskRequest {
        @NotNull
        private UUID projectId;
        @NotBlank
        private String title;
        private String description;
        private String status = "TODO";
        private String priority = "MEDIUM";
        private LocalDate dueDate;
        private BigDecimal estimatedHours;
        private List<UUID> assigneeIds;
    }

    @Data
    @Builder
    public static class AssigneeDto {
        private UUID employeeId;
        private String employeeCode;
        private String fullName;
    }

    @Data
    @Builder
    public static class TaskDto {
        private UUID id;
        private UUID projectId;
        private String projectCode;
        private String projectName;
        private String title;
        private String description;
        private String status;
        private String priority;
        private LocalDate dueDate;
        private boolean overdue;
        private BigDecimal estimatedHours;
        private List<AssigneeDto> assignees;
        private Instant createdAt;
        private Instant updatedAt;
    }

    @Data
    @Builder
    public static class TaskCommentDto {
        private UUID id;
        private UUID taskId;
        private UUID authorId;
        private String authorName;
        private String content;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class TaskHistoryDto {
        private UUID id;
        private String fieldName;
        private String oldValue;
        private String newValue;
        private String changedByName;
        private Instant changedAt;
    }

    @Data
    @Builder
    public static class TaskDetailDto {
        private TaskDto task;
        private List<TaskCommentDto> comments;
        private List<TaskAttachment> attachments;
        private List<TaskHistoryDto> history;
    }
}

