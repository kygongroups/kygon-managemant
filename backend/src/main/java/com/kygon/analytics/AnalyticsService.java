package com.kygon.analytics;

import com.kygon.attendance.Attendance;
import com.kygon.attendance.AttendanceRepository;
import com.kygon.audit.AuditLog;
import com.kygon.audit.AuditLogRepository;
import com.kygon.client.Client;
import com.kygon.client.ClientRepository;
import com.kygon.common.CsvExportHelper;
import com.kygon.crm.Lead;
import com.kygon.crm.LeadRepository;
import com.kygon.department.Department;
import com.kygon.department.DepartmentRepository;
import com.kygon.document.Document;
import com.kygon.document.DocumentRepository;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.finance.Expense;
import com.kygon.finance.ExpenseRepository;
import com.kygon.finance.FinanceService;
import com.kygon.finance.Invoice;
import com.kygon.finance.InvoiceRepository;
import com.kygon.finance.Payment;
import com.kygon.finance.PaymentRepository;
import com.kygon.hr.LeaveRequest;
import com.kygon.hr.LeaveRequestRepository;
import com.kygon.notification.NotificationRepository;
import com.kygon.project.Milestone;
import com.kygon.project.MilestoneRepository;
import com.kygon.project.Project;
import com.kygon.project.ProjectMember;
import com.kygon.project.ProjectMemberRepository;
import com.kygon.project.ProjectRepository;
import com.kygon.project.ProjectService;
import com.kygon.report.DailyWorkReport;
import com.kygon.report.DailyWorkReportRepository;
import com.kygon.security.SecurityUtils;
import com.kygon.task.EmployeeTaskPayment;
import com.kygon.task.EmployeeTaskPaymentRepository;
import com.kygon.task.Task;
import com.kygon.task.TaskAssigneeRepository;
import com.kygon.task.TaskRepository;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AnalyticsService {

    private final EmployeeRepository employeeRepository;
    private final DepartmentRepository departmentRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final MilestoneRepository milestoneRepository;
    private final ProjectService projectService;
    private final TaskRepository taskRepository;
    private final TaskAssigneeRepository taskAssigneeRepository;
    private final EmployeeTaskPaymentRepository employeeTaskPaymentRepository;
    private final ClientRepository clientRepository;
    private final FinanceService financeService;
    private final LeadRepository leadRepository;
    private final InvoiceRepository invoiceRepository;
    private final PaymentRepository paymentRepository;
    private final ExpenseRepository expenseRepository;
    private final AttendanceRepository attendanceRepository;
    private final LeaveRequestRepository leaveRequestRepository;
    private final DailyWorkReportRepository workReportRepository;
    private final DocumentRepository documentRepository;
    private final NotificationRepository notificationRepository;
    private final AuditLogRepository auditLogRepository;

    @Transactional(readOnly = true)
    public Map<String, Object> getDashboard() {
        if (SecurityUtils.isSuperAdmin()) {
            return buildAdminDashboard();
        }
        if (SecurityUtils.isManager()) {
            return buildManagerDashboard();
        }
        if (SecurityUtils.isEmployee()) {
            return buildEmployeeDashboard();
        }
        if (SecurityUtils.isClient()) {
            return buildClientDashboard();
        }
        throw new AccessDeniedException("Unknown role");
    }

    private Map<String, Object> buildAdminDashboard() {
        LocalDate today = LocalDate.now();
        YearMonth currentMonth = YearMonth.from(today);

        List<Employee> employees = employeeRepository.findAll().stream().filter(e -> e.getDeletedAt() == null).toList();
        List<Department> departments = departmentRepository.findAllByDeletedAtIsNullOrderByNameAsc();
        List<Project> projects = projectRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        List<Task> tasks = taskRepository.findAll();
        List<Client> clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        List<Invoice> invoices = invoiceRepository.findAll();
        List<Payment> payments = paymentRepository.findAll();
        List<Expense> expenses = expenseRepository.findAll();
        List<Attendance> todayAttendance = attendanceRepository.findAllByWorkDate(today);

        long activeEmployees = employees.stream().filter(e -> "ACTIVE".equalsIgnoreCase(e.getEmploymentStatus())).count();
        long activeProjects = projects.stream().filter(p -> "IN_PROGRESS".equals(p.getStatus()) || "UNDER_REVIEW".equals(p.getStatus())).count();
        long completedProjects = projects.stream().filter(p -> "COMPLETED".equals(p.getStatus())).count();
        long pendingProjects = projects.stream().filter(p -> "PLANNING".equals(p.getStatus()) || "ON_HOLD".equals(p.getStatus())).count();

        BigDecimal monthlyRevenue = payments.stream()
                .filter(p -> YearMonth.from(p.getPaymentDate()).equals(currentMonth))
                .map(Payment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal monthlyExpenses = expenses.stream()
                .filter(e -> YearMonth.from(e.getExpenseDate()).equals(currentMonth))
                .map(Expense::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalClientPay = payments.stream()
                .map(Payment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalProjectBudget = projects.stream()
                .map(p -> p.getBudget() != null ? p.getBudget() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalExpenses = expenses.stream()
                .map(Expense::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalRevenue = totalClientPay
                .subtract(totalProjectBudget)
                .subtract(totalExpenses)
                .setScale(2, RoundingMode.HALF_UP);

        long revenueMonthCount = 0;
        BigDecimal monthlyRevenueAvg = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        List<YearMonth> paymentMonths = payments.stream()
                .filter(p -> p.getPaymentDate() != null)
                .map(p -> YearMonth.from(p.getPaymentDate()))
                .toList();
        if (!paymentMonths.isEmpty()) {
            YearMonth earliestMonth = paymentMonths.stream().min(YearMonth::compareTo).orElse(currentMonth);
            YearMonth latestMonth = paymentMonths.stream().max(YearMonth::compareTo).orElse(currentMonth);
            YearMonth endMonth = latestMonth.isAfter(currentMonth) ? latestMonth : currentMonth;
            revenueMonthCount = Math.max(1L, ChronoUnit.MONTHS.between(earliestMonth, endMonth) + 1);
            monthlyRevenueAvg = totalClientPay.divide(BigDecimal.valueOf(revenueMonthCount), 2, RoundingMode.HALF_UP);
        }

        BigDecimal outstandingInvoices = invoices.stream()
                .map(Invoice::getOutstandingAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        Map<UUID, FinanceService.ClientFinancialMetrics> clientMetricsMap = financeService.computeMetricsForAllClients();
        Set<UUID> activeClientIds = clients.stream().map(Client::getId).collect(Collectors.toSet());

        Map<UUID, BigDecimal> unpaidInvoicesByClient = new HashMap<>();
        BigDecimal orphanInvoicePending = BigDecimal.ZERO;
        for (Invoice inv : invoices) {
            BigDecimal out = inv.getOutstandingAmount() != null ? inv.getOutstandingAmount() : BigDecimal.ZERO;
            if (out.compareTo(BigDecimal.ZERO) > 0) {
                if (inv.getClientId() != null && activeClientIds.contains(inv.getClientId())) {
                    unpaidInvoicesByClient.merge(inv.getClientId(), out, BigDecimal::add);
                } else {
                    orphanInvoicePending = orphanInvoicePending.add(out);
                }
            }
        }

        Set<UUID> completedProjectClientIds = projects.stream()
                .filter(p -> "COMPLETED".equalsIgnoreCase(p.getStatus()) && p.getClientId() != null)
                .map(Project::getClientId)
                .collect(Collectors.toSet());

        BigDecimal clientPendingPayments = BigDecimal.ZERO;
        long clientPendingCount = 0;
        BigDecimal completedProjectPendingPayments = BigDecimal.ZERO;
        long completedProjectPendingClientCount = 0;
        Set<UUID> completedPendingClientIds = new HashSet<>();
        BigDecimal totalOutstandingClientAmount = orphanInvoicePending;
        long totalOutstandingClientCount = 0;

        for (Client c : clients) {
            FinanceService.ClientFinancialMetrics cm = clientMetricsMap.get(c.getId());
            BigDecimal agreementPending = cm != null && cm.getRemainingBalance() != null
                    ? cm.getRemainingBalance().max(BigDecimal.ZERO)
                    : BigDecimal.ZERO;
            BigDecimal invoicePending = unpaidInvoicesByClient.getOrDefault(c.getId(), BigDecimal.ZERO);
            BigDecimal combinedPending = agreementPending.max(invoicePending);

            clientPendingPayments = clientPendingPayments.add(agreementPending);
            if (agreementPending.compareTo(BigDecimal.ZERO) > 0) {
                clientPendingCount++;
            }

            if (completedProjectClientIds.contains(c.getId())) {
                completedProjectPendingPayments = completedProjectPendingPayments.add(combinedPending);
                if (combinedPending.compareTo(BigDecimal.ZERO) > 0) {
                    completedProjectPendingClientCount++;
                    completedPendingClientIds.add(c.getId());
                }
            }

            totalOutstandingClientAmount = totalOutstandingClientAmount.add(combinedPending);
            if (combinedPending.compareTo(BigDecimal.ZERO) > 0) {
                totalOutstandingClientCount++;
            }
        }

        long completedProjectPendingCount = projects.stream()
                .filter(p -> "COMPLETED".equalsIgnoreCase(p.getStatus())
                        && p.getClientId() != null
                        && completedPendingClientIds.contains(p.getClientId()))
                .count();

        clientPendingPayments = clientPendingPayments.setScale(2, RoundingMode.HALF_UP);
        completedProjectPendingPayments = completedProjectPendingPayments.setScale(2, RoundingMode.HALF_UP);
        totalOutstandingClientAmount = totalOutstandingClientAmount.setScale(2, RoundingMode.HALF_UP);

        long completedTasks = tasks.stream().filter(t -> "COMPLETED".equals(t.getStatus())).count();
        int taskCompletionRate = tasks.isEmpty() ? 0 : (int) Math.round((completedTasks * 100.0) / tasks.size());

        List<MonthlyFinancePoint> financeSeries = buildMonthlyFinanceSeries(payments, expenses, 6);
        List<LabelCount> projectStatusChart = countByKey(projects.stream().map(Project::getStatus).toList());
        List<LabelCount> taskStatusChart = countByKey(tasks.stream().map(Task::getStatus).toList());

        List<DepartmentPerfPoint> deptPerformance = departments.stream().map(d -> {
            List<Project> deptProjects = projects.stream().filter(p -> d.getId().equals(p.getDepartmentId())).toList();
            int avgProgress = deptProjects.isEmpty() ? 0
                    : (int) Math.round(deptProjects.stream().mapToInt(Project::getProgressPercent).average().orElse(0));
            long memberCount = employees.stream().filter(e -> d.getId().equals(e.getDepartmentId())).count();
            return DepartmentPerfPoint.builder()
                    .name(d.getName())
                    .code(d.getCode())
                    .members(memberCount)
                    .projects(deptProjects.size())
                    .avgProgress(avgProgress)
                    .build();
        }).toList();

        List<DailyWorkReport> recentReports = workReportRepository.findAllByReportDateBetweenOrderByReportDateDesc(
                today.minusDays(6), today);
        List<LabelCount> employeeActivityChart = buildEmployeeActivitySeries(today, recentReports);

        List<DeadlineItem> upcomingDeadlines = buildUpcomingDeadlines(projects, tasks, today);
        List<AuditLog> recentActivities = auditLogRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, 8)).getContent();

        Map<String, Object> result = new HashMap<>();
        result.put("role", "SUPER_ADMIN");
        result.put("metrics", Map.ofEntries(
                Map.entry("totalEmployees", employees.size()),
                Map.entry("activeEmployees", activeEmployees),
                Map.entry("totalDepartments", departments.size()),
                Map.entry("totalProjects", projects.size()),
                Map.entry("activeProjects", activeProjects),
                Map.entry("completedProjects", completedProjects),
                Map.entry("pendingProjects", pendingProjects),
                Map.entry("totalClients", clients.size()),
                Map.entry("monthlyRevenue", monthlyRevenue),
                Map.entry("monthlyRevenueAvg", monthlyRevenueAvg),
                Map.entry("revenueMonthCount", revenueMonthCount),
                Map.entry("monthlyExpenses", monthlyExpenses),
                Map.entry("totalClientPay", totalClientPay),
                Map.entry("totalProjectBudget", totalProjectBudget),
                Map.entry("totalExpenses", totalExpenses),
                Map.entry("totalRevenue", totalRevenue),
                Map.entry("outstandingInvoices", outstandingInvoices),
                Map.entry("clientPendingPayments", clientPendingPayments),
                Map.entry("clientPendingCount", clientPendingCount),
                Map.entry("completedProjectPendingPayments", completedProjectPendingPayments),
                Map.entry("completedProjectPendingClientCount", completedProjectPendingClientCount),
                Map.entry("completedProjectPendingCount", completedProjectPendingCount),
                Map.entry("totalOutstandingClientAmount", totalOutstandingClientAmount),
                Map.entry("totalOutstandingClientCount", totalOutstandingClientCount),
                Map.entry("taskCompletionRate", taskCompletionRate),
                Map.entry("presentToday", todayAttendance.size()),
                Map.entry("pendingLeaveApprovals", leaveRequestRepository.countByStatus("PENDING"))
        ));
        result.put("charts", Map.of(
                "monthlyFinance", financeSeries,
                "projectStatus", projectStatusChart,
                "taskStatus", taskStatusChart,
                "departmentPerformance", deptPerformance,
                "employeeActivity", employeeActivityChart
        ));
        result.put("upcomingDeadlines", upcomingDeadlines);
        result.put("recentActivities", recentActivities);
        return result;
    }

    private Map<String, Object> buildManagerDashboard() {
        LocalDate today = LocalDate.now();
        Employee mgr = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
        UUID mgrId = mgr != null ? mgr.getId() : null;

        List<Project> assignedProjects = projectRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                .filter(projectService::canAccessProject)
                .toList();
        Set<UUID> projectIds = assignedProjects.stream().map(Project::getId).collect(Collectors.toSet());

        List<Employee> teamMembers = employeeRepository.findAll().stream()
                .filter(e -> e.getDeletedAt() == null)
                .filter(e -> mgr != null && (mgr.getId().equals(e.getReportingManagerId())
                        || (mgr.getDepartmentId() != null && mgr.getDepartmentId().equals(e.getDepartmentId()))))
                .toList();
        Set<UUID> teamIds = teamMembers.stream().map(Employee::getId).collect(Collectors.toSet());

        List<Task> tasks = taskRepository.findAll().stream()
                .filter(t -> t.getProjectId() != null && projectIds.contains(t.getProjectId()))
                .toList();

        List<Task> myTasks = mgrId == null ? List.of() : taskRepository.findAll().stream()
                .filter(t -> taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), mgrId))
                .toList();

        Map<UUID, Task> distinctTasks = new HashMap<>();
        for (Task t : tasks) {
            distinctTasks.put(t.getId(), t);
        }
        for (Task t : myTasks) {
            distinctTasks.put(t.getId(), t);
        }

        long pendingTasks = tasks.stream().filter(t -> !"COMPLETED".equals(t.getStatus())).count();
        long completedTasks = tasks.stream().filter(t -> "COMPLETED".equals(t.getStatus())).count();
        long myCompletedTasks = myTasks.stream()
                .filter(t -> "COMPLETED".equals(t.getStatus())
                        || Set.of("APPROVED", "PAYMENT_PENDING", "PAID").contains(t.getPaymentStatus()))
                .count();
        long totalTasksCompleted = distinctTasks.values().stream()
                .filter(t -> "COMPLETED".equals(t.getStatus())
                        || Set.of("APPROVED", "PAYMENT_PENDING", "PAID").contains(t.getPaymentStatus()))
                .count();
        long overdueTasks = tasks.stream()
                .filter(t -> t.getDueDate() != null && t.getDueDate().isBefore(today) && !"COMPLETED".equals(t.getStatus()))
                .count();

        List<EmployeeTaskPayment> myPayments = mgrId == null
                ? List.of()
                : employeeTaskPaymentRepository.findAllByEmployeeIdOrderByApprovedAtDescCreatedAtDesc(mgrId);

        BigDecimal approvedPayableAmount = myPayments.stream()
                .filter(p -> Set.of("APPROVED", "PAYMENT_PENDING").contains(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal paidAmount = myPayments.stream()
                .filter(p -> "PAID".equals(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalEarned = paidAmount.add(approvedPayableAmount).setScale(2, RoundingMode.HALF_UP);

        long teamPresentToday = attendanceRepository.findAllByWorkDate(today).stream()
                .filter(a -> teamIds.contains(a.getEmployeeId()))
                .count();

        long pendingLeaves = leaveRequestRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(lr -> "PENDING".equals(lr.getStatus()) && teamIds.contains(lr.getEmployeeId()))
                .count();

        long pendingReports = workReportRepository.findAllByOrderByReportDateDescCreatedAtDesc().stream()
                .filter(r -> "SUBMITTED".equals(r.getStatus()) && teamIds.contains(r.getEmployeeId()))
                .count();

        List<Map<String, Object>> projectProgress = assignedProjects.stream()
                .map(p -> Map.<String, Object>of(
                        "id", p.getId(),
                        "code", p.getCode(),
                        "name", p.getName(),
                        "status", p.getStatus(),
                        "progress", p.getProgressPercent(),
                        "deadline", p.getDeadline() != null ? p.getDeadline().toString() : ""
                ))
                .toList();

        Map<String, Object> result = new HashMap<>();
        result.put("role", "MANAGER");
        result.put("metrics", Map.ofEntries(
                Map.entry("assignedProjects", assignedProjects.size()),
                Map.entry("teamMembers", teamMembers.size()),
                Map.entry("pendingTasks", pendingTasks),
                Map.entry("completedTasks", completedTasks),
                Map.entry("totalTasksCompleted", totalTasksCompleted),
                Map.entry("myAssignedTasks", myTasks.size()),
                Map.entry("myCompletedTasks", myCompletedTasks),
                Map.entry("overdueTasks", overdueTasks),
                Map.entry("teamPresentToday", teamPresentToday),
                Map.entry("pendingLeaveApprovals", pendingLeaves),
                Map.entry("pendingWorkReports", pendingReports),
                Map.entry("totalEarned", totalEarned),
                Map.entry("paidAmount", paidAmount),
                Map.entry("approvedPayableAmount", approvedPayableAmount),
                Map.entry("myPaymentCount", myPayments.size())
        ));
        result.put("charts", Map.of(
                "projectProgress", projectProgress,
                "taskStatus", countByKey(tasks.stream().map(Task::getStatus).toList())
        ));
        result.put("upcomingDeadlines", buildUpcomingDeadlines(assignedProjects, tasks, today));
        result.put("recentActivities", auditLogRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, 6)).getContent());
        return result;
    }

    private Map<String, Object> buildEmployeeDashboard() {
        LocalDate today = LocalDate.now();
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
        UUID empId = emp != null ? emp.getId() : null;

        List<Task> myTasks = empId == null ? List.of() : taskRepository.findAll().stream()
                .filter(t -> taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), empId))
                .sorted((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()))
                .toList();

        long todaysTasks = myTasks.stream()
                .filter(t -> today.equals(t.getDueDate()) && !"COMPLETED".equals(t.getStatus()))
                .count();
        long completedTasks = myTasks.stream()
                .filter(t -> "COMPLETED".equals(t.getStatus()) || Set.of("APPROVED", "PAYMENT_PENDING", "PAID").contains(t.getPaymentStatus()))
                .count();
        long assignedActiveTasks = myTasks.size() - completedTasks;
        long submittedTasks = myTasks.stream()
                .filter(t -> Set.of("SUBMITTED", "UNDER_REVIEW").contains(t.getPaymentStatus()))
                .count();
        long overdueTasks = myTasks.stream()
                .filter(t -> t.getDueDate() != null && t.getDueDate().isBefore(today) && !"COMPLETED".equals(t.getStatus()))
                .count();

        List<EmployeeTaskPayment> myPayments = empId == null
                ? List.of()
                : employeeTaskPaymentRepository.findAllByEmployeeIdOrderByApprovedAtDescCreatedAtDesc(empId);

        BigDecimal totalTaskAmount = myTasks.stream()
                .map(t -> t.getTaskAmount() != null ? t.getTaskAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal approvedPayableAmount = myPayments.stream()
                .filter(p -> Set.of("APPROVED", "PAYMENT_PENDING").contains(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal paidAmount = myPayments.stream()
                .filter(p -> "PAID".equals(p.getStatus()))
                .map(EmployeeTaskPayment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal approvedTotalAmount = approvedPayableAmount.add(paidAmount).setScale(2, RoundingMode.HALF_UP);
        long unreadNotifications = notificationRepository.countByRecipientUserIdAndReadFalse(SecurityUtils.currentUserId());

        Map<UUID, Task> taskMap = myTasks.stream().collect(Collectors.toMap(Task::getId, t -> t));
        List<Map<String, Object>> taskItems = myTasks.stream().map(t -> {
            Map<String, Object> item = new HashMap<>();
            item.put("id", t.getId());
            item.put("title", t.getTitle());
            item.put("description", t.getDescription());
            item.put("requirements", t.getRequirements());
            item.put("dueDate", t.getDueDate());
            item.put("status", t.getStatus());
            item.put("priority", t.getPriority());
            item.put("taskAmount", (t.getTaskAmount() != null ? t.getTaskAmount() : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP));
            item.put("paymentStatus", t.getPaymentStatus());
            item.put("submissionNotes", t.getSubmissionNotes());
            item.put("submittedAt", t.getSubmittedAt());
            item.put("reviewComment", t.getReviewComment());
            item.put("paidAt", t.getPaidAt());
            item.put("overdue", t.getDueDate() != null && t.getDueDate().isBefore(today) && !"COMPLETED".equals(t.getStatus()));
            return item;
        }).toList();

        List<Map<String, Object>> paymentItems = myPayments.stream().map(p -> {
            Task t = p.getTaskId() != null ? taskMap.get(p.getTaskId()) : null;
            String payoutTitle = t != null ? t.getTitle() : (p.getTitle() != null && !p.getTitle().isBlank() ? p.getTitle() : "Direct Payout");
            Map<String, Object> item = new HashMap<>();
            item.put("id", p.getId());
            item.put("taskId", p.getTaskId());
            item.put("taskTitle", payoutTitle);
            item.put("amount", p.getAmount().setScale(2, RoundingMode.HALF_UP));
            item.put("status", p.getStatus());
            item.put("approvedAt", p.getApprovedAt());
            item.put("paidAt", p.getPaidAt());
            item.put("paymentMethod", p.getPaymentMethod());
            item.put("paymentReference", p.getPaymentReference());
            item.put("notes", p.getNotes());
            return item;
        }).toList();

        Map<String, Object> result = new HashMap<>();
        result.put("role", "EMPLOYEE");
        result.put("metrics", Map.ofEntries(
                Map.entry("myTasks", myTasks.size()),
                Map.entry("assignedActiveTasks", assignedActiveTasks),
                Map.entry("todaysTasks", todaysTasks),
                Map.entry("submittedTasks", submittedTasks),
                Map.entry("completedTasks", completedTasks),
                Map.entry("overdueTasks", overdueTasks),
                Map.entry("totalTaskAmount", totalTaskAmount),
                Map.entry("approvedPayableAmount", approvedPayableAmount),
                Map.entry("paidAmount", paidAmount),
                Map.entry("approvedTotalAmount", approvedTotalAmount),
                Map.entry("unreadNotifications", unreadNotifications)
        ));
        result.put("assignedTasks", taskItems);
        result.put("approvedPayments", paymentItems);
        result.put("charts", Map.of(
                "taskStatus", countByKey(myTasks.stream().map(Task::getStatus).toList())
        ));
        result.put("upcomingDeadlines", buildUpcomingDeadlines(List.of(), myTasks, today));
        return result;
    }

    private Map<String, Object> buildClientDashboard() {
        Client client = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElseThrow(() -> new AccessDeniedException("Client profile not linked"));

        List<Project> projects = projectRepository.findAllByClientIdAndDeletedAtIsNullOrderByCreatedAtDesc(client.getId());
        Set<UUID> projectIds = projects.stream().map(Project::getId).collect(Collectors.toSet());

        List<Milestone> milestones = projects.stream()
                .flatMap(p -> milestoneRepository.findAllByProjectIdOrderByDueDateAscCreatedAtAsc(p.getId()).stream())
                .toList();

        List<Invoice> invoices = invoiceRepository.findAllByClientIdOrderByInvoiceDateDescCreatedAtDesc(client.getId());
        Set<UUID> invoiceIds = invoices.stream().map(Invoice::getId).collect(Collectors.toSet());
        List<Payment> payments = paymentRepository.findAllByOrderByPaymentDateDescCreatedAtDesc().stream()
                .filter(p -> invoiceIds.contains(p.getInvoiceId()))
                .toList();

        long sharedDocs = documentRepository.findAllByOrderByUpdatedAtDesc().stream()
                .filter(d -> !d.isArchived() && "CLIENT_SHARED".equals(d.getAccessScope()))
                .filter(d -> ("CLIENT".equals(d.getEntityType()) && client.getId().equals(d.getEntityId()))
                        || ("PROJECT".equals(d.getEntityType()) && projectIds.contains(d.getEntityId())))
                .count();

        int avgProgress = projects.isEmpty() ? 0
                : (int) Math.round(projects.stream().mapToInt(Project::getProgressPercent).average().orElse(0));

        BigDecimal outstandingAmount = invoices.stream()
                .map(Invoice::getOutstandingAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal paidAmount = invoices.stream()
                .map(Invoice::getPaidAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        long activeProjects = projects.stream().filter(p -> !"COMPLETED".equals(p.getStatus()) && !"CANCELLED".equals(p.getStatus())).count();
        long upcomingMilestones = milestones.stream().filter(m -> !"COMPLETED".equals(m.getStatus())).count();

        Map<String, Object> result = new HashMap<>();
        result.put("role", "CLIENT");
        result.put("clientName", client.getCompanyName());
        result.put("metrics", Map.of(
                "activeProjects", activeProjects,
                "totalProjects", projects.size(),
                "avgProgress", avgProgress,
                "upcomingMilestones", upcomingMilestones,
                "outstandingAmount", outstandingAmount,
                "totalPaid", paidAmount,
                "sharedDocuments", sharedDocs,
                "invoiceCount", invoices.size()
        ));
        result.put("projects", projects);
        result.put("milestones", milestones);
        result.put("recentInvoices", invoices.stream().limit(5).toList());
        result.put("recentPayments", payments.stream().limit(5).toList());
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getReports(LocalDate fromDate, LocalDate toDate, UUID departmentId, UUID projectId) {
        if (!SecurityUtils.isSuperAdmin() && !SecurityUtils.isManager()) {
            throw new AccessDeniedException("Only managers and administrators can access analytical reports");
        }
        LocalDate end = toDate != null ? toDate : LocalDate.now();
        LocalDate start = fromDate != null ? fromDate : end.minusMonths(5).withDayOfMonth(1);

        List<Employee> employees = employeeRepository.findAll().stream()
                .filter(e -> e.getDeletedAt() == null)
                .filter(e -> departmentId == null || departmentId.equals(e.getDepartmentId()))
                .toList();
        List<Department> departments = departmentRepository.findAllByDeletedAtIsNullOrderByNameAsc();
        List<Project> projects = projectRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                .filter(p -> departmentId == null || departmentId.equals(p.getDepartmentId()))
                .filter(p -> projectId == null || projectId.equals(p.getId()))
                .toList();
        Set<UUID> projectIds = projects.stream().map(Project::getId).collect(Collectors.toSet());
        List<Task> tasks = taskRepository.findAll().stream()
                .filter(t -> t.getProjectId() != null && projectIds.contains(t.getProjectId()))
                .toList();

        List<Payment> payments = paymentRepository.findAll().stream()
                .filter(p -> !p.getPaymentDate().isBefore(start) && !p.getPaymentDate().isAfter(end))
                .toList();
        List<Expense> expenses = expenseRepository.findAll().stream()
                .filter(e -> !e.getExpenseDate().isBefore(start) && !e.getExpenseDate().isAfter(end))
                .filter(e -> departmentId == null || departmentId.equals(e.getDepartmentId()))
                .filter(e -> projectId == null || projectId.equals(e.getProjectId()))
                .toList();

        List<Attendance> attendance = attendanceRepository.findAllByWorkDateBetweenOrderByWorkDateDesc(start, end);
        List<LeaveRequest> leaves = leaveRequestRepository.findAllByOrderByCreatedAtDesc();
        List<DailyWorkReport> reports = workReportRepository.findAllByReportDateBetweenOrderByReportDateDesc(start, end);
        List<Lead> leads = leadRepository.findAll();

        List<Map<String, Object>> employeePerformance = employees.stream().map(emp -> {
            long assignedCount = tasks.stream().filter(t -> taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), emp.getId())).count();
            long doneCount = tasks.stream()
                    .filter(t -> "COMPLETED".equals(t.getStatus()) && taskAssigneeRepository.existsByTaskIdAndEmployeeId(t.getId(), emp.getId()))
                    .count();
            double hoursLogged = reports.stream()
                    .filter(r -> emp.getId().equals(r.getEmployeeId()))
                    .mapToDouble(r -> r.getTimeSpentHours().doubleValue())
                    .sum();
            long presentDays = attendance.stream().filter(a -> emp.getId().equals(a.getEmployeeId())).count();
            return Map.<String, Object>of(
                    "employeeCode", emp.getEmployeeCode(),
                    "name", emp.getFullName(),
                    "assignedTasks", assignedCount,
                    "completedTasks", doneCount,
                    "hoursLogged", Math.round(hoursLogged * 100.0) / 100.0,
                    "attendanceDays", presentDays
            );
        }).toList();

        List<Map<String, Object>> projectPerformance = projects.stream().map(p -> {
            List<Task> pTasks = tasks.stream().filter(t -> p.getId().equals(t.getProjectId())).toList();
            long done = pTasks.stream().filter(t -> "COMPLETED".equals(t.getStatus())).count();
            BigDecimal projectExpense = expenses.stream()
                    .filter(e -> p.getId().equals(e.getProjectId()))
                    .map(Expense::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
            return Map.<String, Object>of(
                    "code", p.getCode(),
                    "name", p.getName(),
                    "status", p.getStatus(),
                    "progress", p.getProgressPercent(),
                    "budget", p.getBudget().setScale(2, RoundingMode.HALF_UP),
                    "expenses", projectExpense,
                    "tasksTotal", pTasks.size(),
                    "tasksCompleted", done
            );
        }).toList();

        Map<String, Object> result = new HashMap<>();
        result.put("range", Map.of("fromDate", start, "toDate", end));
        result.put("employeePerformance", employeePerformance);
        result.put("projectPerformance", projectPerformance);
        result.put("departmentCount", departments.size());
        result.put("leadPipeline", countByKey(leads.stream().map(Lead::getStage).toList()));
        result.put("leaveSummary", countByKey(leaves.stream().map(LeaveRequest::getStatus).toList()));
        result.put("financeTimeline", buildMonthlyFinanceSeries(payments, expenses, 6));
        result.put("totals", Map.of(
                "revenue", payments.stream().map(Payment::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP),
                "expenses", expenses.stream().map(Expense::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP),
                "attendanceRecords", attendance.size(),
                "workReportsSubmitted", reports.size()
        ));
        return result;
    }

    @Transactional(readOnly = true)
    public String exportCsv(String type) {
        if (!SecurityUtils.isSuperAdmin() && !SecurityUtils.isManager()) {
            throw new AccessDeniedException("Forbidden");
        }
        String normalized = type.trim().toLowerCase();
        return switch (normalized) {
            case "employees" -> {
                List<String> headers = List.of("Code", "Name", "Email", "Status", "Type", "Joining Date", "Leave Balance");
                List<List<String>> rows = employeeRepository.findAll().stream()
                        .filter(e -> e.getDeletedAt() == null)
                        .map(e -> List.of(
                                e.getEmployeeCode(), e.getFullName(), e.getEmail(),
                                e.getEmploymentStatus(), e.getEmploymentType(),
                                e.getJoiningDate().toString(), String.valueOf(e.getLeaveBalance())
                        )).toList();
                yield CsvExportHelper.toCsv(headers, rows);
            }
            case "projects" -> {
                List<String> headers = List.of("Code", "Name", "Status", "Progress %", "Budget", "Start Date", "Deadline");
                List<List<String>> rows = projectRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                        .map(p -> List.of(
                                p.getCode(), p.getName(), p.getStatus(),
                                String.valueOf(p.getProgressPercent()), p.getBudget().setScale(2, RoundingMode.HALF_UP).toString(),
                                p.getStartDate() != null ? p.getStartDate().toString() : "",
                                p.getDeadline() != null ? p.getDeadline().toString() : ""
                        )).toList();
                yield CsvExportHelper.toCsv(headers, rows);
            }
            case "invoices" -> {
                if (!SecurityUtils.isSuperAdmin()) {
                    throw new AccessDeniedException("Financial exports require Super Admin");
                }
                List<String> headers = List.of("Invoice Number", "Invoice Date", "Due Date", "Total", "Paid", "Outstanding", "Status");
                List<List<String>> rows = invoiceRepository.findAllByOrderByInvoiceDateDescCreatedAtDesc().stream()
                        .map(i -> List.of(
                                i.getInvoiceNumber(), i.getInvoiceDate().toString(), i.getDueDate().toString(),
                                i.getTotalAmount().setScale(2, RoundingMode.HALF_UP).toString(),
                                i.getPaidAmount().setScale(2, RoundingMode.HALF_UP).toString(),
                                i.getOutstandingAmount().setScale(2, RoundingMode.HALF_UP).toString(),
                                i.getPaymentStatus()
                        )).toList();
                yield CsvExportHelper.toCsv(headers, rows);
            }
            case "expenses" -> {
                if (!SecurityUtils.isSuperAdmin()) {
                    throw new AccessDeniedException("Financial exports require Super Admin");
                }
                List<String> headers = List.of("Title", "Category", "Amount", "Date", "Vendor");
                List<List<String>> rows = expenseRepository.findAllByOrderByExpenseDateDescCreatedAtDesc().stream()
                        .map(e -> List.of(
                                e.getTitle(), e.getCategory(),
                                e.getAmount().setScale(2, RoundingMode.HALF_UP).toString(),
                                e.getExpenseDate().toString(), e.getVendor() != null ? e.getVendor() : ""
                        )).toList();
                yield CsvExportHelper.toCsv(headers, rows);
            }
            case "attendance" -> {
                List<String> headers = List.of("Employee ID", "Work Date", "Check In", "Check Out", "Status");
                List<List<String>> rows = attendanceRepository.findAll().stream()
                        .map(a -> List.of(
                                a.getEmployeeId().toString(), a.getWorkDate().toString(),
                                a.getCheckInAt() != null ? a.getCheckInAt().toString() : "",
                                a.getCheckOutAt() != null ? a.getCheckOutAt().toString() : "",
                                a.getStatus()
                        )).toList();
                yield CsvExportHelper.toCsv(headers, rows);
            }
            case "work-reports" -> {
                List<String> headers = List.of("Employee ID", "Report Date", "Hours", "Status", "Completed Work");
                List<List<String>> rows = workReportRepository.findAllByOrderByReportDateDescCreatedAtDesc().stream()
                        .map(r -> List.of(
                                r.getEmployeeId().toString(), r.getReportDate().toString(),
                                r.getTimeSpentHours().toString(), r.getStatus(), r.getCompletedWork()
                        )).toList();
                yield CsvExportHelper.toCsv(headers, rows);
            }
            default -> throw new BusinessException("Unsupported export type: " + type);
        };
    }

    private List<MonthlyFinancePoint> buildMonthlyFinanceSeries(List<Payment> payments, List<Expense> expenses, int months) {
        YearMonth current = YearMonth.now();
        List<MonthlyFinancePoint> list = new ArrayList<>();
        for (int i = months - 1; i >= 0; i--) {
            YearMonth ym = current.minusMonths(i);
            BigDecimal rev = payments.stream()
                    .filter(p -> YearMonth.from(p.getPaymentDate()).equals(ym))
                    .map(Payment::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
            BigDecimal exp = expenses.stream()
                    .filter(e -> YearMonth.from(e.getExpenseDate()).equals(ym))
                    .map(Expense::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
            String label = ym.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH) + " " + ym.getYear();
            list.add(MonthlyFinancePoint.builder().month(label).revenue(rev).expenses(exp).build());
        }
        return list;
    }

    private List<LabelCount> buildEmployeeActivitySeries(LocalDate today, List<DailyWorkReport> reports) {
        List<LabelCount> points = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate day = today.minusDays(i);
            long count = reports.stream().filter(r -> day.equals(r.getReportDate())).count();
            points.add(LabelCount.builder().label(day.toString()).count(count).build());
        }
        return points;
    }

    private List<LabelCount> countByKey(List<String> keys) {
        Map<String, Long> counts = new HashMap<>();
        for (String k : keys) {
            counts.merge(k != null ? k : "UNKNOWN", 1L, Long::sum);
        }
        return counts.entrySet().stream()
                .map(e -> LabelCount.builder().label(e.getKey()).count(e.getValue()).build())
                .toList();
    }

    private List<DeadlineItem> buildUpcomingDeadlines(List<Project> projects, List<Task> tasks, LocalDate today) {
        List<DeadlineItem> items = new ArrayList<>();
        for (Project p : projects) {
            if (p.getDeadline() != null && !"COMPLETED".equals(p.getStatus()) && !"CANCELLED".equals(p.getStatus())) {
                items.add(DeadlineItem.builder()
                        .id(p.getId())
                        .type("PROJECT")
                        .title(p.getCode() + " - " + p.getName())
                        .dueDate(p.getDeadline())
                        .status(p.getStatus())
                        .overdue(p.getDeadline().isBefore(today))
                        .build());
            }
        }
        for (Task t : tasks) {
            if (t.getDueDate() != null && !"COMPLETED".equals(t.getStatus())) {
                items.add(DeadlineItem.builder()
                        .id(t.getId())
                        .type("TASK")
                        .title(t.getTitle())
                        .dueDate(t.getDueDate())
                        .status(t.getStatus())
                        .overdue(t.getDueDate().isBefore(today))
                        .build());
            }
        }
        return items.stream()
                .sorted((a, b) -> a.getDueDate().compareTo(b.getDueDate()))
                .limit(8)
                .toList();
    }

    @Data
    @Builder
    public static class MonthlyFinancePoint {
        private String month;
        private BigDecimal revenue;
        private BigDecimal expenses;
    }

    @Data
    @Builder
    public static class LabelCount {
        private String label;
        private long count;
    }

    @Data
    @Builder
    public static class DepartmentPerfPoint {
        private String name;
        private String code;
        private long members;
        private long projects;
        private int avgProgress;
    }

    @Data
    @Builder
    public static class DeadlineItem {
        private UUID id;
        private String type;
        private String title;
        private LocalDate dueDate;
        private String status;
        private boolean overdue;
    }
}

