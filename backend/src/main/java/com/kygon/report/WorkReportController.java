package com.kygon.report;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.notification.NotificationService;
import com.kygon.project.Project;
import com.kygon.project.ProjectRepository;
import com.kygon.security.SecurityUtils;
import com.kygon.task.Task;
import com.kygon.task.TaskRepository;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/work-reports")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
@RequiredArgsConstructor
public class WorkReportController {

    private static final Set<String> REVIEW_STATUSES = Set.of("APPROVED", "MODIFICATIONS_REQUESTED");

    private final DailyWorkReportRepository reportRepository;
    private final WorkReportCommentRepository commentRepository;
    private final EmployeeRepository employeeRepository;
    private final ProjectRepository projectRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @GetMapping
    @Transactional(readOnly = true)
    public ApiResponse<List<WorkReportDto>> list(
            @RequestParam(required = false) UUID employeeId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {

        Employee currentEmp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream().collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, String> projectNames = projectRepository.findAll().stream().collect(Collectors.toMap(Project::getId, Project::getName));
        Map<UUID, String> taskTitles = taskRepository.findAll().stream().collect(Collectors.toMap(Task::getId, Task::getTitle));
        Map<UUID, String> userNames = userRepository.findAll().stream().collect(Collectors.toMap(User::getId, User::getFullName));

        List<DailyWorkReport> reports;
        if (SecurityUtils.isSuperAdmin()) {
            reports = reportRepository.findAllByOrderByReportDateDescCreatedAtDesc();
        } else if (SecurityUtils.isManager() && currentEmp != null) {
            reports = reportRepository.findAllByOrderByReportDateDescCreatedAtDesc().stream()
                    .filter(r -> {
                        Employee e = empMap.get(r.getEmployeeId());
                        return e != null && (e.getId().equals(currentEmp.getId())
                                || currentEmp.getId().equals(e.getReportingManagerId())
                                || (currentEmp.getDepartmentId() != null && currentEmp.getDepartmentId().equals(e.getDepartmentId())));
                    })
                    .toList();
        } else if (currentEmp != null) {
            reports = reportRepository.findAllByEmployeeIdOrderByReportDateDescCreatedAtDesc(currentEmp.getId());
        } else {
            reports = List.of();
        }

        if (employeeId != null) {
            reports = reports.stream().filter(r -> employeeId.equals(r.getEmployeeId())).toList();
        }
        if (status != null && !status.isBlank()) {
            String s = status.trim().toUpperCase();
            reports = reports.stream().filter(r -> s.equals(r.getStatus())).toList();
        }
        if (fromDate != null) {
            reports = reports.stream().filter(r -> !r.getReportDate().isBefore(fromDate)).toList();
        }
        if (toDate != null) {
            reports = reports.stream().filter(r -> !r.getReportDate().isAfter(toDate)).toList();
        }

        return ApiResponse.ok(reports.stream().map(r -> toDto(r, empMap, projectNames, taskTitles, userNames)).toList());
    }

    @PostMapping
    @Transactional
    public ApiResponse<WorkReportDto> submit(@Valid @RequestBody WorkReportRequest request) {
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee profile not linked"));

        DailyWorkReport report = new DailyWorkReport();
        report.setEmployeeId(emp.getId());
        report.setReportDate(request.getReportDate() != null ? request.getReportDate() : LocalDate.now());
        report.setProjectId(request.getProjectId());
        report.setTaskId(request.getTaskId());
        report.setCompletedWork(request.getCompletedWork().trim());
        report.setPendingWork(request.getPendingWork());
        report.setWorkDescription(request.getWorkDescription().trim());
        report.setTimeSpentHours(request.getTimeSpentHours());
        report.setChallenges(request.getChallenges());
        report.setNextWorkingPlan(request.getNextWorkingPlan());
        report.setStatus("SUBMITTED");
        DailyWorkReport saved = reportRepository.save(report);

        if (emp.getReportingManagerId() != null) {
            employeeRepository.findById(emp.getReportingManagerId()).ifPresent(mgr ->
                    notificationService.send(mgr.getUserId(), "WORK_REPORT",
                            "Daily Work Report Submitted",
                            emp.getFullName() + " submitted daily report for " + saved.getReportDate(),
                            "/work-reports"));
        }

        auditService.log("SUBMIT_WORK_REPORT", "DAILY_WORK_REPORT", saved.getId().toString(),
                emp.getFullName() + " submitted report for " + saved.getReportDate());
        return ApiResponse.ok("Daily work report submitted",
                toDto(saved, Map.of(emp.getId(), emp), Map.of(), Map.of(), Map.of()));
    }

    @PatchMapping("/{id}/review")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<WorkReportDto> review(@PathVariable UUID id, @Valid @RequestBody ReviewRequest request) {
        DailyWorkReport report = reportRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Work report not found"));
        String status = request.getStatus().trim().toUpperCase();
        if (!REVIEW_STATUSES.contains(status)) {
            throw new BusinessException("Review status must be APPROVED or MODIFICATIONS_REQUESTED");
        }

        Employee emp = employeeRepository.findById(report.getEmployeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));

        if (!SecurityUtils.isSuperAdmin()) {
            Employee reviewer = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                    .orElseThrow(() -> new AccessDeniedException("Forbidden"));
            boolean manages = reviewer.getId().equals(emp.getReportingManagerId())
                    || (reviewer.getDepartmentId() != null && reviewer.getDepartmentId().equals(emp.getDepartmentId()));
            if (!manages || emp.getId().equals(reviewer.getId())) {
                throw new AccessDeniedException("You cannot review this work report");
            }
        }

        report.setStatus(status);
        report.setReviewedById(SecurityUtils.currentUserId());
        DailyWorkReport saved = reportRepository.save(report);

        if (request.getComment() != null && !request.getComment().isBlank()) {
            WorkReportComment c = new WorkReportComment();
            c.setReportId(id);
            c.setAuthorId(SecurityUtils.currentUserId());
            c.setContent(request.getComment().trim());
            c.setCreatedAt(Instant.now());
            commentRepository.save(c);
        }

        notificationService.send(emp.getUserId(), "WORK_REPORT_REVIEWED",
                "Work Report " + ("APPROVED".equals(status) ? "Approved" : "Modifications Requested"),
                "Your work report for " + report.getReportDate() + " was reviewed.",
                "/work-reports");
        auditService.log("REVIEW_WORK_REPORT", "DAILY_WORK_REPORT", id.toString(),
                "Reviewed work report status=" + status);
        return ApiResponse.ok("Work report reviewed",
                toDto(saved, Map.of(emp.getId(), emp), Map.of(), Map.of(), Map.of()));
    }

    @PostMapping("/{id}/comments")
    @Transactional
    public ApiResponse<WorkReportCommentDto> addComment(@PathVariable UUID id, @Valid @RequestBody CommentRequest request) {
        reportRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Work report not found"));
        WorkReportComment c = new WorkReportComment();
        c.setReportId(id);
        c.setAuthorId(SecurityUtils.currentUserId());
        c.setContent(request.getContent().trim());
        c.setCreatedAt(Instant.now());
        WorkReportComment saved = commentRepository.save(c);

        String authorName = userRepository.findById(saved.getAuthorId()).map(User::getFullName).orElse("User");
        return ApiResponse.ok("Comment added", WorkReportCommentDto.builder()
                .id(saved.getId())
                .reportId(saved.getReportId())
                .authorId(saved.getAuthorId())
                .authorName(authorName)
                .content(saved.getContent())
                .createdAt(saved.getCreatedAt())
                .build());
    }

    private WorkReportDto toDto(DailyWorkReport r, Map<UUID, Employee> empMap, Map<UUID, String> projectNames,
                                Map<UUID, String> taskTitles, Map<UUID, String> userNames) {
        Employee emp = empMap.get(r.getEmployeeId());
        List<WorkReportCommentDto> comments = commentRepository.findAllByReportIdOrderByCreatedAtAsc(r.getId()).stream()
                .map(c -> WorkReportCommentDto.builder()
                        .id(c.getId())
                        .reportId(c.getReportId())
                        .authorId(c.getAuthorId())
                        .authorName(userNames.getOrDefault(c.getAuthorId(), "User"))
                        .content(c.getContent())
                        .createdAt(c.getCreatedAt())
                        .build())
                .toList();

        return WorkReportDto.builder()
                .id(r.getId())
                .employeeId(r.getEmployeeId())
                .employeeCode(emp != null ? emp.getEmployeeCode() : null)
                .employeeName(emp != null ? emp.getFullName() : "Unknown")
                .reportDate(r.getReportDate())
                .projectId(r.getProjectId())
                .projectName(r.getProjectId() != null ? projectNames.get(r.getProjectId()) : null)
                .taskId(r.getTaskId())
                .taskTitle(r.getTaskId() != null ? taskTitles.get(r.getTaskId()) : null)
                .completedWork(r.getCompletedWork())
                .pendingWork(r.getPendingWork())
                .workDescription(r.getWorkDescription())
                .timeSpentHours(r.getTimeSpentHours())
                .challenges(r.getChallenges())
                .nextWorkingPlan(r.getNextWorkingPlan())
                .status(r.getStatus())
                .reviewedById(r.getReviewedById())
                .reviewedByName(r.getReviewedById() != null ? userNames.get(r.getReviewedById()) : null)
                .comments(comments)
                .createdAt(r.getCreatedAt())
                .build();
    }

    @Data
    public static class WorkReportRequest {
        private LocalDate reportDate;
        private UUID projectId;
        private UUID taskId;
        @NotBlank
        private String completedWork;
        private String pendingWork;
        @NotBlank
        private String workDescription;
        @NotNull @DecimalMin("0.25")
        private BigDecimal timeSpentHours;
        private String challenges;
        private String nextWorkingPlan;
    }

    @Data
    public static class ReviewRequest {
        @NotBlank
        private String status;
        private String comment;
    }

    @Data
    public static class CommentRequest {
        @NotBlank
        private String content;
    }

    @Data
    @Builder
    public static class WorkReportCommentDto {
        private UUID id;
        private UUID reportId;
        private UUID authorId;
        private String authorName;
        private String content;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class WorkReportDto {
        private UUID id;
        private UUID employeeId;
        private String employeeCode;
        private String employeeName;
        private LocalDate reportDate;
        private UUID projectId;
        private String projectName;
        private UUID taskId;
        private String taskTitle;
        private String completedWork;
        private String pendingWork;
        private String workDescription;
        private BigDecimal timeSpentHours;
        private String challenges;
        private String nextWorkingPlan;
        private String status;
        private UUID reviewedById;
        private String reviewedByName;
        private List<WorkReportCommentDto> comments;
        private Instant createdAt;
    }
}

