package com.kygon.hr;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.notification.NotificationService;
import com.kygon.security.SecurityUtils;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/hr")
@RequiredArgsConstructor
public class HrController {

    private final LeaveRequestRepository leaveRequestRepository;
    private final HolidayRepository holidayRepository;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @GetMapping("/leaves")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional(readOnly = true)
    public ApiResponse<List<LeaveDto>> listLeaves(@RequestParam(required = false) String status) {
        Employee currentEmp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElse(null);

        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));

        List<LeaveRequest> requests;
        if (SecurityUtils.isSuperAdmin()) {
            requests = leaveRequestRepository.findAllByOrderByCreatedAtDesc();
        } else if (SecurityUtils.isManager() && currentEmp != null) {
            requests = leaveRequestRepository.findAllByOrderByCreatedAtDesc().stream()
                    .filter(lr -> {
                        Employee e = empMap.get(lr.getEmployeeId());
                        return e != null && (e.getId().equals(currentEmp.getId())
                                || currentEmp.getId().equals(e.getReportingManagerId())
                                || (currentEmp.getDepartmentId() != null && currentEmp.getDepartmentId().equals(e.getDepartmentId())));
                    })
                    .toList();
        } else if (currentEmp != null) {
            requests = leaveRequestRepository.findAllByEmployeeIdOrderByCreatedAtDesc(currentEmp.getId());
        } else {
            requests = List.of();
        }

        if (status != null && !status.isBlank()) {
            String normalized = status.trim().toUpperCase();
            requests = requests.stream().filter(r -> normalized.equals(r.getStatus())).toList();
        }

        return ApiResponse.ok(requests.stream().map(lr -> toDto(lr, empMap, userNames)).toList());
    }

    @PostMapping("/leaves")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional
    public ApiResponse<LeaveDto> applyLeave(@Valid @RequestBody LeaveCreateRequest request) {
        Employee emp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee profile not linked to current user"));

        if (request.getEndDate().isBefore(request.getStartDate())) {
            throw new BusinessException("End date must be on or after start date");
        }
        int days = (int) ChronoUnit.DAYS.between(request.getStartDate(), request.getEndDate()) + 1;
        String type = request.getLeaveType().trim().toUpperCase();
        if ("ANNUAL".equals(type) && emp.getLeaveBalance() < days) {
            throw new BusinessException("Insufficient leave balance (" + emp.getLeaveBalance() + " days available)");
        }

        LeaveRequest lr = new LeaveRequest();
        lr.setEmployeeId(emp.getId());
        lr.setLeaveType(type);
        lr.setStartDate(request.getStartDate());
        lr.setEndDate(request.getEndDate());
        lr.setDaysCount(days);
        lr.setReason(request.getReason().trim());
        lr.setStatus("PENDING");
        lr.setCreatedAt(Instant.now());
        LeaveRequest saved = leaveRequestRepository.save(lr);

        auditService.log("APPLY_LEAVE", "LEAVE_REQUEST", saved.getId().toString(),
                emp.getFullName() + " requested " + days + " day(s) of " + type + " leave");

        if (emp.getReportingManagerId() != null) {
            employeeRepository.findById(emp.getReportingManagerId()).ifPresent(mgr ->
                    notificationService.send(mgr.getUserId(), "LEAVE_REQUEST",
                            "New Leave Request",
                            emp.getFullName() + " applied for " + days + " day(s) of " + type + " leave.",
                            "/hr"));
        }

        return ApiResponse.ok("Leave request submitted", toDto(saved, Map.of(emp.getId(), emp), Map.of()));
    }

    @PatchMapping("/leaves/{id}/approve")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<LeaveDto> approve(@PathVariable UUID id, @RequestBody(required = false) LeaveReviewRequest review) {
        return reviewLeave(id, "APPROVED", review != null ? review.getComment() : null);
    }

    @PatchMapping("/leaves/{id}/reject")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<LeaveDto> reject(@PathVariable UUID id, @RequestBody(required = false) LeaveReviewRequest review) {
        return reviewLeave(id, "REJECTED", review != null ? review.getComment() : null);
    }

    private ApiResponse<LeaveDto> reviewLeave(UUID id, String newStatus, String comment) {
        LeaveRequest lr = leaveRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Leave request not found"));
        if (!"PENDING".equals(lr.getStatus())) {
            throw new BusinessException("Only pending leave requests can be reviewed");
        }
        Employee emp = employeeRepository.findById(lr.getEmployeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));

        if (!SecurityUtils.isSuperAdmin()) {
            Employee reviewerEmp = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                    .orElseThrow(() -> new AccessDeniedException("Forbidden"));
            boolean manages = reviewerEmp.getId().equals(emp.getReportingManagerId())
                    || (reviewerEmp.getDepartmentId() != null && reviewerEmp.getDepartmentId().equals(emp.getDepartmentId()));
            if (!manages || emp.getId().equals(reviewerEmp.getId())) {
                throw new AccessDeniedException("You cannot approve or reject this leave request");
            }
        }

        lr.setStatus(newStatus);
        lr.setReviewedById(SecurityUtils.currentUserId());
        lr.setReviewComment(comment);
        lr.setReviewedAt(Instant.now());
        LeaveRequest saved = leaveRequestRepository.save(lr);

        if ("APPROVED".equals(newStatus)) {
            emp.setLeaveBalance(Math.max(0, emp.getLeaveBalance() - lr.getDaysCount()));
            employeeRepository.save(emp);
        }

        auditService.log("REVIEW_LEAVE_" + newStatus, "LEAVE_REQUEST", id.toString(),
                newStatus + " leave for " + emp.getFullName());
        notificationService.send(emp.getUserId(),
                "APPROVED".equals(newStatus) ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
                "Leave Request " + ("APPROVED".equals(newStatus) ? "Approved" : "Rejected"),
                "Your " + lr.getLeaveType() + " leave request (" + lr.getStartDate() + " to " + lr.getEndDate() + ") was " + newStatus.toLowerCase() + ".",
                "/hr");

        return ApiResponse.ok("Leave request " + newStatus.toLowerCase(), toDto(saved, Map.of(emp.getId(), emp), Map.of()));
    }

    @GetMapping("/holidays")
    public ApiResponse<List<Holiday>> listHolidays() {
        return ApiResponse.ok(holidayRepository.findAllByOrderByHolidayDateAsc());
    }

    @PostMapping("/holidays")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Holiday> createHoliday(@Valid @RequestBody HolidayRequest request) {
        if (holidayRepository.existsByHolidayDate(request.getHolidayDate())) {
            throw new BusinessException("A holiday is already configured for " + request.getHolidayDate());
        }
        Holiday h = new Holiday();
        h.setName(request.getName().trim());
        h.setHolidayDate(request.getHolidayDate());
        h.setDescription(request.getDescription());
        h.setCreatedAt(Instant.now());
        Holiday saved = holidayRepository.save(h);
        auditService.log("CREATE_HOLIDAY", "HOLIDAY", saved.getId().toString(), "Added holiday " + saved.getName());
        return ApiResponse.ok("Holiday added", saved);
    }

    @DeleteMapping("/holidays/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Void> deleteHoliday(@PathVariable UUID id) {
        Holiday h = holidayRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Holiday not found"));
        holidayRepository.delete(h);
        auditService.log("DELETE_HOLIDAY", "HOLIDAY", id.toString(), "Removed holiday " + h.getName());
        return ApiResponse.ok("Holiday deleted", null);
    }

    private LeaveDto toDto(LeaveRequest lr, Map<UUID, Employee> empMap, Map<UUID, String> userNames) {
        Employee emp = empMap.get(lr.getEmployeeId());
        return LeaveDto.builder()
                .id(lr.getId())
                .employeeId(lr.getEmployeeId())
                .employeeCode(emp != null ? emp.getEmployeeCode() : null)
                .employeeName(emp != null ? emp.getFullName() : "Unknown")
                .leaveBalance(emp != null ? emp.getLeaveBalance() : 0)
                .leaveType(lr.getLeaveType())
                .startDate(lr.getStartDate())
                .endDate(lr.getEndDate())
                .daysCount(lr.getDaysCount())
                .reason(lr.getReason())
                .status(lr.getStatus())
                .reviewedById(lr.getReviewedById())
                .reviewedByName(lr.getReviewedById() != null ? userNames.get(lr.getReviewedById()) : null)
                .reviewComment(lr.getReviewComment())
                .reviewedAt(lr.getReviewedAt())
                .createdAt(lr.getCreatedAt())
                .build();
    }

    @Data
    public static class LeaveCreateRequest {
        @NotBlank
        private String leaveType;
        @NotNull
        private LocalDate startDate;
        @NotNull
        private LocalDate endDate;
        @NotBlank
        private String reason;
    }

    @Data
    public static class LeaveReviewRequest {
        private String comment;
    }

    @Data
    public static class HolidayRequest {
        @NotBlank
        private String name;
        @NotNull
        private LocalDate holidayDate;
        private String description;
    }

    @Data
    @Builder
    public static class LeaveDto {
        private UUID id;
        private UUID employeeId;
        private String employeeCode;
        private String employeeName;
        private int leaveBalance;
        private String leaveType;
        private LocalDate startDate;
        private LocalDate endDate;
        private int daysCount;
        private String reason;
        private String status;
        private UUID reviewedById;
        private String reviewedByName;
        private String reviewComment;
        private Instant reviewedAt;
        private Instant createdAt;
    }
}

