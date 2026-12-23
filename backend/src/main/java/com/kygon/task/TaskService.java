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
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.math.RoundingMode;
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

    private static final Set<String> VALID_STATUSES = Set.of(
            "TODO", "ASSIGNED", "IN_PROGRESS", "UNDER_REVIEW", "REVISION_REQUIRED", "COMPLETED", "BLOCKED"
    );
    private static final Set<String> VALID_PRIORITIES = Set.of("LOW", "MEDIUM", "HIGH", "URGENT");
    private static final Set<String> LOCKED_SUBMISSION_PAYMENT_STATES = Set.of("APPROVED", "PAYMENT_PENDING", "PAID");

    private final TaskRepository taskRepository;
    private final TaskAssigneeRepository taskAssigneeRepository;
    private final TaskCommentRepository taskCommentRepository;
    private final TaskAttachmentRepository taskAttachmentRepository;
    private final TaskHistoryRepository taskHistoryRepository;
    private final EmployeeTaskPaymentRepository employeeTaskPaymentRepository;
    private final ProjectRepository projectRepository;
    private final ProjectService projectService;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<TaskDto> list(UUID projectId, String status, String priority, String paymentStatus,
                              UUID assigneeId, Boolean overdueOnly, String search) {
        if (SecurityUtils.isClient()) {
            throw new AccessDeniedException("Clients cannot access internal task boards");
        }

        boolean isAdmin = SecurityUtils.isSuperAdmin();
        boolean isManager = SecurityUtils.isManager();
        boolean isEmployeeOnly = !isAdmin && !isManager;

        List<Task> tasks = projectId != null
                ? taskRepository.findAllByProjectIdOrderByCreatedAtDesc(projectId)
                : taskRepository.findAllByOrderByCreatedAtDesc();

        Map<UUID, Project> projectMap = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, Long> attachmentCounts = buildAttachmentCountMap();

        Employee currentEmp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);

        if (isEmployeeOnly) {
            if (currentEmp == null) {
                return List.of();
            }
            tasks = tasks.stream()
                    .filter(t -> taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), currentEmp.getId()))
                    .filter(t -> {
                        if (t.getProjectId() == null) {
                            return true;
                        }
                        Project proj = projectMap.get(t.getProjectId());
                        return proj == null || proj.getDeletedAt() == null;
                    })
                    .toList();
        } else if (!isAdmin) {
            tasks = tasks.stream().filter(t -> {
                boolean isAssignedToSelf = currentEmp != null
                        && taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), currentEmp.getId());
                if (t.getProjectId() == null) {
                    return isAssignedToSelf;
                }
                Project proj = projectMap.get(t.getProjectId());
                return proj != null && proj.getDeletedAt() == null
                        && (projectService.canAccessProject(proj) || isAssignedToSelf);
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
        if (paymentStatus != null && !paymentStatus.isBlank()) {
            String ps = paymentStatus.trim().toUpperCase();
            tasks = tasks.stream().filter(t -> ps.equals(t.getPaymentStatus())).toList();
        }
        if (assigneeId != null && !isEmployeeOnly) {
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
                            || (t.getDescription() != null && t.getDescription().toLowerCase().contains(q))
                            || (t.getRequirements() != null && t.getRequirements().toLowerCase().contains(q)))
                    .toList();
        }

        UUID selfEmpId = currentEmp != null ? currentEmp.getId() : null;
        return tasks.stream()
                .map(t -> toDto(t, projectMap, empMap, attachmentCounts, isEmployeeOnly, selfEmpId))
                .toList();
    }

    @Transactional(readOnly = true)
    public TaskDetailDto getById(UUID id) {
        if (SecurityUtils.isClient()) {
            throw new AccessDeniedException("Forbidden");
        }
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        enforceTaskReadAccess(task);

        boolean isEmployeeOnly = !SecurityUtils.isSuperAdmin() && !SecurityUtils.isManager();
        Employee currentEmp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);

        Map<UUID, Project> projectMap = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));

        List<TaskAttachment> attachments = taskAttachmentRepository.findAllByTaskIdOrderByUploadedAtDesc(id);
        Map<UUID, Long> attachmentCounts = Map.of(id, (long) attachments.size());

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
                .task(toDto(task, projectMap, empMap, attachmentCounts, isEmployeeOnly,
                        currentEmp != null ? currentEmp.getId() : null))
                .comments(comments)
                .attachments(attachments)
                .history(history)
                .build();
    }

    @Transactional
    public TaskDto create(@Valid TaskRequest request) {
        boolean isOwner = SecurityUtils.isSuperAdmin();
        if (request.getProjectId() == null) {
            if (!isOwner) {
                throw new AccessDeniedException("Only the company Owner can create standalone employee tasks");
            }
        } else {
            Project project = projectRepository.findById(request.getProjectId())
                    .filter(p -> p.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
            projectService.enforceReadAccess(project);
        }

        BigDecimal taskAmount = request.getTaskAmount() != null
                ? request.getTaskAmount().setScale(4, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        if (taskAmount.compareTo(BigDecimal.ZERO) > 0 && !isOwner) {
            throw new AccessDeniedException("Only the company Owner can set task payment amounts");
        }
        if (taskAmount.compareTo(BigDecimal.ZERO) > 0) {
            if (request.getAssigneeIds() == null || request.getAssigneeIds().size() != 1) {
                throw new BusinessException("Payable tasks must be assigned to a single employee");
            }
        }

        String defaultStatus = request.getProjectId() == null ? "ASSIGNED" : "TODO";
        String status = validateStatus(request.getStatus() != null && !request.getStatus().isBlank() ? request.getStatus() : defaultStatus);
        String priority = validatePriority(request.getPriority() != null && !request.getPriority().isBlank() ? request.getPriority() : "MEDIUM");

        Task task = new Task();
        task.setProjectId(request.getProjectId());
        task.setTitle(request.getTitle().trim());
        task.setDescription(request.getDescription());
        task.setRequirements(request.getRequirements());
        task.setStatus(status);
        task.setPriority(priority);
        task.setDueDate(request.getDueDate());
        task.setEstimatedHours(request.getEstimatedHours());
        task.setTaskAmount(taskAmount);
        task.setPaymentStatus("NOT_SUBMITTED");
        task.setCreatedById(SecurityUtils.currentUserId());
        Task saved = taskRepository.save(task);

        recordHistory(saved.getId(), "status", null, status);
        if (taskAmount.compareTo(BigDecimal.ZERO) > 0) {
            recordHistory(saved.getId(), "taskAmount", null, taskAmount.setScale(2, RoundingMode.HALF_UP).toPlainString());
        }
        if (request.getAssigneeIds() != null) {
            for (UUID empId : request.getAssigneeIds()) {
                assignEmployee(saved, empId);
            }
        }

        auditService.log("CREATE_TASK", "TASK", saved.getId().toString(),
                "Created task '" + saved.getTitle() + "' amount=" + taskAmount.setScale(2, RoundingMode.HALF_UP));
        return toSingleDto(saved);
    }

    @Transactional
    public TaskDto update(UUID id, @Valid TaskRequest request) {
        boolean isOwner = SecurityUtils.isSuperAdmin();
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));

        if (task.getProjectId() != null) {
            Project project = projectRepository.findById(task.getProjectId())
                    .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
            projectService.enforceReadAccess(project);
        } else if (!isOwner) {
            throw new AccessDeniedException("Only the company Owner can modify standalone employee tasks");
        }

        BigDecimal newAmount = request.getTaskAmount() != null
                ? request.getTaskAmount().setScale(4, RoundingMode.HALF_UP)
                : task.getTaskAmount();
        boolean amountChanged = newAmount.setScale(2, RoundingMode.HALF_UP)
                .compareTo(task.getTaskAmount().setScale(2, RoundingMode.HALF_UP)) != 0;
        if (amountChanged) {
            if (!isOwner) {
                throw new AccessDeniedException("Only the company Owner can modify task payment amounts");
            }
            if ("PAID".equals(task.getPaymentStatus())) {
                throw new BusinessException("Cannot change payment amount after payment has been marked Paid");
            }
            recordHistory(id, "taskAmount",
                    task.getTaskAmount().setScale(2, RoundingMode.HALF_UP).toPlainString(),
                    newAmount.setScale(2, RoundingMode.HALF_UP).toPlainString());
        }

        if (newAmount.compareTo(BigDecimal.ZERO) > 0 && request.getAssigneeIds() != null && request.getAssigneeIds().size() != 1) {
            throw new BusinessException("Payable tasks must be assigned to a single employee");
        }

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

        task.setProjectId(request.getProjectId());
        task.setTitle(request.getTitle().trim());
        task.setDescription(request.getDescription());
        task.setRequirements(request.getRequirements());
        task.setStatus(newStatus);
        task.setPriority(newPriority);
        task.setDueDate(request.getDueDate());
        task.setEstimatedHours(request.getEstimatedHours());
        task.setTaskAmount(newAmount);
        Task saved = taskRepository.save(task);

        if (request.getAssigneeIds() != null) {
            taskAssigneeRepository.deleteAllByTaskId(id);
            for (UUID empId : request.getAssigneeIds()) {
                assignEmployee(saved, empId);
            }
        }

        if (amountChanged && LOCKED_SUBMISSION_PAYMENT_STATES.contains(saved.getPaymentStatus())) {
            employeeTaskPaymentRepository.findAllByTaskId(id).forEach(p -> {
                p.setAmount(newAmount);
                employeeTaskPaymentRepository.save(p);
            });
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
        if (!SecurityUtils.isSuperAdmin() && "REVISION_REQUIRED".equals(normalized)) {
            throw new AccessDeniedException("Only the company Owner can request task revisions");
        }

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
    public TaskDto submitWork(UUID id, SubmitTaskRequest request) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        enforceTaskWriteStatusAccess(task);

        if (LOCKED_SUBMISSION_PAYMENT_STATES.contains(task.getPaymentStatus())) {
            throw new BusinessException("This task is already approved/paid and cannot be modified");
        }

        String oldStatus = task.getStatus();
        String oldPayStatus = task.getPaymentStatus();

        task.setStatus("UNDER_REVIEW");
        task.setPaymentStatus("SUBMITTED");
        task.setSubmissionNotes(request != null && request.getSubmissionNotes() != null ? request.getSubmissionNotes().trim() : null);
        task.setSubmittedAt(Instant.now());
        task.setSubmittedById(SecurityUtils.currentUserId());
        Task saved = taskRepository.save(task);

        recordHistory(id, "status", oldStatus, "UNDER_REVIEW");
        recordHistory(id, "paymentStatus", oldPayStatus, "SUBMITTED");

        auditService.log("SUBMIT_TASK", "TASK", id.toString(),
                "Employee submitted completed work for task '" + task.getTitle() + "'");

        notificationService.send(task.getCreatedById(), "TASK_SUBMITTED",
                "Task Submitted for Review",
                "Work for '" + task.getTitle() + "' has been submitted for your review.",
                "/task-payments");

        return toSingleDto(saved);
    }

    @Transactional
    public TaskDto reviewSubmission(UUID id, @Valid ReviewTaskRequest request) {
        if (!SecurityUtils.isSuperAdmin()) {
            throw new AccessDeniedException("Only the company Owner can review and approve task submissions");
        }

        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));

        if ("PAID".equals(task.getPaymentStatus())) {
            throw new BusinessException("Cannot change review status after task payment is Paid");
        }

        String rawAction = request.getAction().trim().toUpperCase();
        String action = "REJECT".equals(rawAction) ? "REVISION_REQUIRED" : rawAction;
        Instant now = Instant.now();
        String comment = request.getReviewComment() != null ? request.getReviewComment().trim() : null;

        String oldStatus = task.getStatus();
        String oldPayStatus = task.getPaymentStatus();

        switch (action) {
            case "UNDER_REVIEW" -> {
                if (task.getSubmittedAt() == null && !Set.of("SUBMITTED", "UNDER_REVIEW", "REVISION_REQUIRED").contains(task.getPaymentStatus())) {
                    throw new BusinessException("Employee has not submitted work for review yet");
                }
                task.setStatus("UNDER_REVIEW");
                task.setPaymentStatus("UNDER_REVIEW");
                task.setReviewedById(SecurityUtils.currentUserId());
                task.setReviewedAt(now);
                task.setReviewComment(comment);
            }
            case "REVISION_REQUIRED" -> {
                task.setStatus("REVISION_REQUIRED");
                task.setPaymentStatus("REVISION_REQUIRED");
                task.setReviewedById(SecurityUtils.currentUserId());
                task.setReviewedAt(now);
                task.setReviewComment(comment != null && !comment.isBlank() ? comment : "Revision requested by owner");
            }
            case "APPROVE" -> {
                boolean wasSubmittedOrDone = task.getSubmittedAt() != null
                        || Set.of("SUBMITTED", "UNDER_REVIEW").contains(task.getPaymentStatus())
                        || "COMPLETED".equals(task.getStatus());
                if (!wasSubmittedOrDone) {
                    throw new BusinessException("Employee must submit completed work before Owner approval");
                }
                task.setStatus("COMPLETED");
                task.setPaymentStatus("APPROVED");
                task.setReviewedById(SecurityUtils.currentUserId());
                task.setReviewedAt(now);
                task.setApprovedPaymentAt(now);
                task.setReviewComment(comment);

                if (task.getTaskAmount().compareTo(BigDecimal.ZERO) > 0) {
                    List<TaskAssignee> assignees = taskAssigneeRepository.findAllByTaskId(id);
                    if (assignees.isEmpty()) {
                        throw new BusinessException("Task must have an assigned employee before approving payable work");
                    }
                    for (TaskAssignee ta : assignees) {
                        EmployeeTaskPayment payment = employeeTaskPaymentRepository
                                .findByTaskIdAndEmployeeId(id, ta.getEmployeeId())
                                .orElseGet(EmployeeTaskPayment::new);
                        payment.setTaskId(id);
                        payment.setEmployeeId(ta.getEmployeeId());
                        payment.setAmount(task.getTaskAmount());
                        payment.setStatus("APPROVED");
                        payment.setApprovedById(SecurityUtils.currentUserId());
                        payment.setApprovedAt(now);
                        payment.setNotes(comment);
                        employeeTaskPaymentRepository.save(payment);
                    }
                }
            }
            default -> throw new BusinessException("Unsupported review action: " + request.getAction());
        }

        Task saved = taskRepository.save(task);
        if (!Objects.equals(oldStatus, saved.getStatus())) {
            recordHistory(id, "status", oldStatus, saved.getStatus());
        }
        if (!Objects.equals(oldPayStatus, saved.getPaymentStatus())) {
            recordHistory(id, "paymentStatus", oldPayStatus, saved.getPaymentStatus());
        }

        List<TaskAssignee> assignees = taskAssigneeRepository.findAllByTaskId(id);
        for (TaskAssignee ta : assignees) {
            employeeRepository.findById(ta.getEmployeeId()).ifPresent(emp -> {
                if (emp.getUserId() != null) {
                    if ("REVISION_REQUIRED".equals(saved.getPaymentStatus())) {
                        notificationService.send(emp.getUserId(), "TASK_REVISION",
                                "Revision Requested",
                                "Owner requested changes on '" + saved.getTitle() + "'.",
                                "/dashboard");
                    } else if ("APPROVED".equals(saved.getPaymentStatus())) {
                        notificationService.send(emp.getUserId(), "TASK_APPROVED",
                                "Task Approved & Payable",
                                "Your task '" + saved.getTitle() + "' (" + saved.getTaskAmount().setScale(2, RoundingMode.HALF_UP) + ") was approved.",
                                "/dashboard");
                    }
                }
            });
        }

        auditService.log("REVIEW_TASK_" + action, "TASK", id.toString(),
                "Owner set task '" + saved.getTitle() + "' paymentStatus=" + saved.getPaymentStatus());
        return toSingleDto(saved);
    }

    @Transactional
    public TaskDto updatePaymentStatus(UUID id, @Valid PaymentStatusRequest request) {
        if (!SecurityUtils.isSuperAdmin()) {
            throw new AccessDeniedException("Only the company Owner can authorize or mark task payments");
        }

        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));

        if (task.getTaskAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("This task has no payment amount configured");
        }

        String currentPayStatus = task.getPaymentStatus();
        if ("PAID".equals(currentPayStatus)) {
            throw new BusinessException("Task payment is already marked Paid");
        }
        if (!Set.of("APPROVED", "PAYMENT_PENDING").contains(currentPayStatus)) {
            throw new BusinessException("Task must be approved before payment can be processed");
        }

        String targetStatus = request.getStatus().trim().toUpperCase();
        if (!Set.of("PAYMENT_PENDING", "PAID").contains(targetStatus)) {
            throw new BusinessException("Invalid payment transition target: " + request.getStatus());
        }

        Instant now = Instant.now();
        task.setPaymentStatus(targetStatus);
        if ("PAID".equals(targetStatus)) {
            task.setPaidAt(now);
            task.setPaymentReference(request.getPaymentReference() != null ? request.getPaymentReference().trim() : null);
        }
        Task saved = taskRepository.save(task);

        List<EmployeeTaskPayment> paymentRows = employeeTaskPaymentRepository.findAllByTaskId(id);
        for (EmployeeTaskPayment row : paymentRows) {
            row.setStatus(targetStatus);
            if ("PAID".equals(targetStatus)) {
                row.setPaidById(SecurityUtils.currentUserId());
                row.setPaidAt(now);
                row.setPaymentMethod(request.getPaymentMethod() != null ? request.getPaymentMethod().trim().toUpperCase() : "BANK_TRANSFER");
                row.setPaymentReference(request.getPaymentReference() != null ? request.getPaymentReference().trim() : null);
            }
            if (request.getNotes() != null && !request.getNotes().isBlank()) {
                row.setNotes(request.getNotes().trim());
            }
            employeeTaskPaymentRepository.save(row);

            if ("PAID".equals(targetStatus)) {
                employeeRepository.findById(row.getEmployeeId()).ifPresent(emp -> {
                    if (emp.getUserId() != null) {
                        notificationService.send(emp.getUserId(), "TASK_PAYMENT_PAID",
                                "Task Payment Completed",
                                "Payment of " + row.getAmount().setScale(2, RoundingMode.HALF_UP) + " for '" + saved.getTitle() + "' has been paid.",
                                "/dashboard");
                    }
                });
            }
        }

        recordHistory(id, "paymentStatus", currentPayStatus, targetStatus);
        auditService.log("TASK_PAYMENT_" + targetStatus, "TASK", id.toString(),
                "Owner marked payment for task '" + saved.getTitle() + "' as " + targetStatus);
        return toSingleDto(saved);
    }

    @Transactional(readOnly = true)
    public OwnerTaskPaymentsOverviewDto getOwnerPaymentsOverview() {
        if (!SecurityUtils.isSuperAdmin()) {
            throw new AccessDeniedException("Only the company Owner can view organization-wide task payments");
        }

        List<Task> allTasks = taskRepository.findAllByOrderByCreatedAtDesc();
        List<Employee> employees = employeeRepository.findAll().stream()
                .filter(e -> e.getDeletedAt() == null)
                .toList();
        Map<UUID, Project> projectMap = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, Employee> empMap = employees.stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, Long> attachmentCounts = buildAttachmentCountMap();
        Map<UUID, Task> taskMap = allTasks.stream().collect(Collectors.toMap(Task::getId, t -> t));

        List<TaskDto> taskDtos = allTasks.stream()
                .map(t -> toDto(t, projectMap, empMap, attachmentCounts, false, null))
                .toList();

        List<EmployeeTaskPayment> rawPayments = employeeTaskPaymentRepository.findAllByOrderByApprovedAtDescCreatedAtDesc();
        List<EmployeeTaskPaymentDto> paymentDtos = rawPayments.stream()
                .map(p -> toPaymentDto(p, taskMap, empMap))
                .toList();

        BigDecimal totalAssignedValue = allTasks.stream()
                .map(Task::getTaskAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        long payableTasksCount = allTasks.stream()
                .filter(t -> t.getTaskAmount().compareTo(BigDecimal.ZERO) > 0)
                .count();

        List<Task> pendingReviewTasks = allTasks.stream()
                .filter(t -> Set.of("SUBMITTED", "UNDER_REVIEW").contains(t.getPaymentStatus()))
                .toList();

        BigDecimal pendingReviewValue = pendingReviewTasks.stream()
                .map(Task::getTaskAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal approvedPayableValue = rawPayments.stream()
                .filter(p -> Set.of("APPROVED", "PAYMENT_PENDING").contains(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalPaidValue = rawPayments.stream()
                .filter(p -> "PAID".equals(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        List<EmployeeTaskSummaryDto> employeeSummaries = employees.stream().map(emp -> {
            List<TaskDto> empTasks = taskDtos.stream()
                    .filter(t -> t.getAssignees().stream().anyMatch(a -> emp.getId().equals(a.getEmployeeId())))
                    .toList();
            List<EmployeeTaskPaymentDto> empPayments = paymentDtos.stream()
                    .filter(p -> emp.getId().equals(p.getEmployeeId()))
                    .toList();
            long pendingRev = empTasks.stream()
                    .filter(t -> Set.of("SUBMITTED", "UNDER_REVIEW").contains(t.getPaymentStatus()))
                    .count();
            long completed = empTasks.stream()
                    .filter(t -> "COMPLETED".equals(t.getStatus()) || LOCKED_SUBMISSION_PAYMENT_STATES.contains(t.getPaymentStatus()))
                    .count();
            BigDecimal payable = empPayments.stream()
                    .filter(p -> Set.of("APPROVED", "PAYMENT_PENDING").contains(p.getStatus()))
                    .map(EmployeeTaskPaymentDto::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
            BigDecimal paid = empPayments.stream()
                    .filter(p -> "PAID".equals(p.getStatus()))
                    .map(EmployeeTaskPaymentDto::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);

            return EmployeeTaskSummaryDto.builder()
                    .employeeId(emp.getId())
                    .employeeCode(emp.getEmployeeCode())
                    .fullName(emp.getFullName())
                    .email(emp.getEmail())
                    .employmentStatus(emp.getEmploymentStatus())
                    .assignedTaskCount(empTasks.size())
                    .pendingReviewCount(pendingRev)
                    .completedTaskCount(completed)
                    .approvedPendingAmount(payable)
                    .paidAmount(paid)
                    .tasks(empTasks)
                    .payments(empPayments)
                    .build();
        }).toList();

        return OwnerTaskPaymentsOverviewDto.builder()
                .payableTasksCount(payableTasksCount)
                .totalAssignedValue(totalAssignedValue)
                .pendingReviewCount(pendingReviewTasks.size())
                .pendingReviewValue(pendingReviewValue)
                .approvedPayableValue(approvedPayableValue)
                .totalPaidValue(totalPaidValue)
                .tasks(taskDtos)
                .payments(paymentDtos)
                .employeeSummaries(employeeSummaries)
                .build();
    }

    @Transactional(readOnly = true)
    public EmployeeMyPaymentsDto getMyPayments() {
        if (SecurityUtils.isClient()) {
            throw new AccessDeniedException("Forbidden");
        }
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee profile not linked to your account"));

        List<UUID> assignedTaskIds = taskAssigneeRepository.findAllByEmployeeId(emp.getId()).stream()
                .map(TaskAssignee::getTaskId)
                .toList();
        List<Task> myTasks = assignedTaskIds.isEmpty() ? List.of() : taskRepository.findAllById(assignedTaskIds);
        Map<UUID, Task> taskMap = myTasks.stream().collect(Collectors.toMap(Task::getId, t -> t));

        List<EmployeeTaskPayment> rawPayments = employeeTaskPaymentRepository
                .findAllByEmployeeIdOrderByApprovedAtDescCreatedAtDesc(emp.getId());
        List<EmployeeTaskPaymentDto> paymentDtos = rawPayments.stream()
                .map(p -> toPaymentDto(p, taskMap, Map.of(emp.getId(), emp)))
                .toList();

        BigDecimal totalAssignedAmount = myTasks.stream()
                .map(Task::getTaskAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalApprovedPayable = rawPayments.stream()
                .filter(p -> Set.of("APPROVED", "PAYMENT_PENDING").contains(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalPaid = rawPayments.stream()
                .filter(p -> "PAID".equals(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        return EmployeeMyPaymentsDto.builder()
                .employeeId(emp.getId())
                .employeeCode(emp.getEmployeeCode())
                .fullName(emp.getFullName())
                .totalAssignedAmount(totalAssignedAmount)
                .totalApprovedPayable(totalApprovedPayable)
                .totalPaid(totalPaid)
                .payments(paymentDtos)
                .build();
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
                "/dashboard");
    }

    private void enforceTaskReadAccess(Task task) {
        if (SecurityUtils.isSuperAdmin()) {
            return;
        }
        if (SecurityUtils.isManager() && task.getProjectId() != null) {
            Project project = projectRepository.findById(task.getProjectId())
                    .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
            if (projectService.canAccessProject(project)) {
                return;
            }
        }
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
        if (emp != null && taskAssigneeRepository.existsByTaskIdAndEmployeeId(task.getId(), emp.getId())) {
            return;
        }
        throw new AccessDeniedException("You do not have access to this task");
    }

    private void enforceTaskWriteStatusAccess(Task task) {
        if (SecurityUtils.isSuperAdmin()) {
            return;
        }
        if (SecurityUtils.isManager() && task.getProjectId() != null) {
            Project project = projectRepository.findById(task.getProjectId())
                    .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
            if (projectService.canAccessProject(project)) {
                return;
            }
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

    private Map<UUID, Long> buildAttachmentCountMap() {
        return taskAttachmentRepository.findAll().stream()
                .collect(Collectors.groupingBy(TaskAttachment::getTaskId, Collectors.counting()));
    }

    private TaskDto toSingleDto(Task t) {
        boolean isEmployeeOnly = !SecurityUtils.isSuperAdmin() && !SecurityUtils.isManager();
        Employee currentEmp = !SecurityUtils.isSuperAdmin()
                ? employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null)
                : null;
        Map<UUID, Project> projectMap = projectRepository.findAll().stream().collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream().collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, Long> counts = buildAttachmentCountMap();
        return toDto(t, projectMap, empMap, counts, isEmployeeOnly, currentEmp != null ? currentEmp.getId() : null);
    }

    private TaskDto toDto(Task t, Map<UUID, Project> projectMap, Map<UUID, Employee> empMap,
                          Map<UUID, Long> attachmentCounts, boolean isEmployeeOnly, UUID selfEmpId) {
        Project project = t.getProjectId() != null ? projectMap.get(t.getProjectId()) : null;
        List<TaskAssignee> rawAssignees = taskAssigneeRepository.findAllByTaskId(t.getId());
        boolean isSelfAssignee = selfEmpId != null && rawAssignees.stream()
                .anyMatch(ta -> selfEmpId.equals(ta.getEmployeeId()));
        List<AssigneeDto> assignees = rawAssignees.stream()
                .filter(ta -> !isEmployeeOnly || (selfEmpId != null && selfEmpId.equals(ta.getEmployeeId())))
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

        boolean hideManagerAmounts = SecurityUtils.isManager() && !SecurityUtils.isSuperAdmin() && !isSelfAssignee;
        return TaskDto.builder()
                .id(t.getId())
                .projectId(isEmployeeOnly ? null : t.getProjectId())
                .projectCode(isEmployeeOnly || project == null ? null : project.getCode())
                .projectName(isEmployeeOnly || project == null ? null : project.getName())
                .title(t.getTitle())
                .description(t.getDescription())
                .requirements(t.getRequirements())
                .status(t.getStatus())
                .priority(t.getPriority())
                .dueDate(t.getDueDate())
                .overdue(overdue)
                .estimatedHours(t.getEstimatedHours())
                .taskAmount(hideManagerAmounts ? null : (t.getTaskAmount() != null ? t.getTaskAmount().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)))
                .paymentStatus(hideManagerAmounts ? null : t.getPaymentStatus())
                .submissionNotes(t.getSubmissionNotes())
                .submittedAt(t.getSubmittedAt())
                .reviewedAt(t.getReviewedAt())
                .reviewComment(t.getReviewComment())
                .approvedPaymentAt(t.getApprovedPaymentAt())
                .paidAt(t.getPaidAt())
                .paymentReference(t.getPaymentReference())
                .attachmentCount(attachmentCounts.getOrDefault(t.getId(), 0L))
                .assignees(assignees)
                .createdAt(t.getCreatedAt())
                .updatedAt(t.getUpdatedAt())
                .build();
    }

    private EmployeeTaskPaymentDto toPaymentDto(EmployeeTaskPayment p, Map<UUID, Task> taskMap, Map<UUID, Employee> empMap) {
        Task task = p.getTaskId() != null ? taskMap.get(p.getTaskId()) : null;
        String payoutTitle = task != null ? task.getTitle() : (p.getTitle() != null && !p.getTitle().isBlank() ? p.getTitle() : "Direct Payout");
        Employee emp = empMap.get(p.getEmployeeId());
        return EmployeeTaskPaymentDto.builder()
                .id(p.getId())
                .taskId(p.getTaskId())
                .taskTitle(payoutTitle)
                .taskDueDate(task != null ? task.getDueDate() : null)
                .employeeId(p.getEmployeeId())
                .employeeCode(emp != null ? emp.getEmployeeCode() : null)
                .employeeName(emp != null ? emp.getFullName() : "Employee")
                .amount(p.getAmount().setScale(2, RoundingMode.HALF_UP))
                .status(p.getStatus())
                .approvedAt(p.getApprovedAt())
                .paidAt(p.getPaidAt())
                .paymentMethod(p.getPaymentMethod())
                .paymentReference(p.getPaymentReference())
                .notes(p.getNotes())
                .createdAt(p.getCreatedAt())
                .build();
    }

    public record TaskAttachmentDownload(TaskAttachment attachment, Resource resource) {
    }

    @Data
    public static class TaskRequest {
        private UUID projectId;
        @NotBlank
        private String title;
        private String description;
        private String requirements;
        private String status;
        private String priority = "MEDIUM";
        private LocalDate dueDate;
        private BigDecimal estimatedHours;
        @DecimalMin(value = "0.00", message = "Task amount must be zero or positive")
        private BigDecimal taskAmount;
        private List<UUID> assigneeIds;
    }

    @Data
    public static class SubmitTaskRequest {
        private String submissionNotes;
    }

    @Data
    public static class ReviewTaskRequest {
        @NotBlank
        private String action;
        private String reviewComment;
    }

    @Data
    public static class PaymentStatusRequest {
        @NotBlank
        private String status;
        private String paymentMethod;
        private String paymentReference;
        private String notes;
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
        private String requirements;
        private String status;
        private String priority;
        private LocalDate dueDate;
        private boolean overdue;
        private BigDecimal estimatedHours;
        private BigDecimal taskAmount;
        private String paymentStatus;
        private String submissionNotes;
        private Instant submittedAt;
        private Instant reviewedAt;
        private String reviewComment;
        private Instant approvedPaymentAt;
        private Instant paidAt;
        private String paymentReference;
        private long attachmentCount;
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

    @Data
    @Builder
    public static class EmployeeTaskPaymentDto {
        private UUID id;
        private UUID taskId;
        private String taskTitle;
        private LocalDate taskDueDate;
        private UUID employeeId;
        private String employeeCode;
        private String employeeName;
        private BigDecimal amount;
        private String status;
        private Instant approvedAt;
        private Instant paidAt;
        private String paymentMethod;
        private String paymentReference;
        private String notes;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class EmployeeTaskSummaryDto {
        private UUID employeeId;
        private String employeeCode;
        private String fullName;
        private String email;
        private String employmentStatus;
        private long assignedTaskCount;
        private long pendingReviewCount;
        private long completedTaskCount;
        private BigDecimal approvedPendingAmount;
        private BigDecimal paidAmount;
        private List<TaskDto> tasks;
        private List<EmployeeTaskPaymentDto> payments;
    }

    @Data
    @Builder
    public static class OwnerTaskPaymentsOverviewDto {
        private long payableTasksCount;
        private BigDecimal totalAssignedValue;
        private long pendingReviewCount;
        private BigDecimal pendingReviewValue;
        private BigDecimal approvedPayableValue;
        private BigDecimal totalPaidValue;
        private List<TaskDto> tasks;
        private List<EmployeeTaskPaymentDto> payments;
        private List<EmployeeTaskSummaryDto> employeeSummaries;
    }

    @Data
    @Builder
    public static class EmployeeMyPaymentsDto {
        private UUID employeeId;
        private String employeeCode;
        private String fullName;
        private BigDecimal totalAssignedAmount;
        private BigDecimal totalApprovedPayable;
        private BigDecimal totalPaid;
        private List<EmployeeTaskPaymentDto> payments;
    }
}
