package com.kygon.attendance;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.department.Company;
import com.kygon.department.CompanyRepository;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.security.SecurityUtils;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/attendance")
@RequiredArgsConstructor
public class AttendanceController {

    private final AttendanceRepository attendanceRepository;
    private final EmployeeRepository employeeRepository;
    private final CompanyRepository companyRepository;
    private final AuditService auditService;

    @PostMapping("/check-in")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional
    public ApiResponse<AttendanceDto> checkIn(@RequestBody(required = false) AttendanceActionRequest request) {
        Employee emp = currentEmployee();
        LocalDate today = companyToday();

        if (attendanceRepository.findByEmployeeIdAndWorkDate(emp.getId(), today).isPresent()) {
            throw new BusinessException("Already checked in for " + today);
        }

        Instant now = Instant.now();
        Attendance att = new Attendance();
        att.setEmployeeId(emp.getId());
        att.setWorkDate(today);
        att.setCheckInAt(now);
        att.setStatus("PRESENT");
        att.setNotes(request != null ? request.getNotes() : null);
        Attendance saved = attendanceRepository.save(att);

        auditService.log("ATTENDANCE_CHECK_IN", "ATTENDANCE", saved.getId().toString(),
                emp.getFullName() + " checked in at " + now);
        return ApiResponse.ok("Checked in successfully", toDto(saved, emp));
    }

    @PostMapping("/check-out")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional
    public ApiResponse<AttendanceDto> checkOut(@RequestBody(required = false) AttendanceActionRequest request) {
        Employee emp = currentEmployee();
        LocalDate today = companyToday();

        Attendance att = attendanceRepository.findByEmployeeIdAndWorkDate(emp.getId(), today)
                .orElseThrow(() -> new BusinessException("You have not checked in today"));
        if (att.getCheckOutAt() != null) {
            throw new BusinessException("Already checked out for " + today);
        }

        Instant now = Instant.now();
        att.setCheckOutAt(now);
        if (request != null && request.getNotes() != null && !request.getNotes().isBlank()) {
            att.setNotes(request.getNotes());
        }
        long hours = Duration.between(att.getCheckInAt(), now).toHours();
        if (hours < 4) {
            att.setStatus("HALF_DAY");
        }
        Attendance saved = attendanceRepository.save(att);

        auditService.log("ATTENDANCE_CHECK_OUT", "ATTENDANCE", saved.getId().toString(),
                emp.getFullName() + " checked out at " + now);
        return ApiResponse.ok("Checked out successfully", toDto(saved, emp));
    }

    @GetMapping("/today")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional(readOnly = true)
    public ApiResponse<TodayStatusDto> today() {
        Employee emp = currentEmployee();
        LocalDate today = companyToday();
        Attendance mine = attendanceRepository.findByEmployeeIdAndWorkDate(emp.getId(), today).orElse(null);

        long teamPresent = 0;
        long totalStaff = 0;
        if (SecurityUtils.isSuperAdmin() || SecurityUtils.isManager()) {
            List<Employee> scope = visibleEmployees(emp);
            totalStaff = scope.size();
            Set<UUID> visibleIds = scope.stream().map(Employee::getId).collect(Collectors.toSet());
            teamPresent = attendanceRepository.findAllByWorkDate(today).stream()
                    .filter(a -> visibleIds.contains(a.getEmployeeId()))
                    .count();
        }

        return ApiResponse.ok(TodayStatusDto.builder()
                .workDate(today)
                .myAttendance(mine != null ? toDto(mine, emp) : null)
                .teamPresentCount(teamPresent)
                .totalStaffCount(totalStaff)
                .build());
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional(readOnly = true)
    public ApiResponse<List<AttendanceDto>> list(
            @RequestParam(required = false) UUID employeeId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        LocalDate end = toDate != null ? toDate : companyToday();
        LocalDate start = fromDate != null ? fromDate : end.minusDays(30);

        Employee currentEmp = currentEmployee();
        List<Employee> allowed = visibleEmployees(currentEmp);
        Map<UUID, Employee> empMap = allowed.stream().collect(Collectors.toMap(Employee::getId, e -> e));

        List<Attendance> records;
        if (employeeId != null) {
            if (!empMap.containsKey(employeeId)) {
                throw new org.springframework.security.access.AccessDeniedException("Cannot view attendance for this employee");
            }
            records = attendanceRepository.findAllByEmployeeIdAndWorkDateBetweenOrderByWorkDateDesc(employeeId, start, end);
        } else {
            records = attendanceRepository.findAllByWorkDateBetweenOrderByWorkDateDesc(start, end).stream()
                    .filter(a -> empMap.containsKey(a.getEmployeeId()))
                    .toList();
        }

        List<AttendanceDto> dtos = records.stream()
                .map(a -> toDto(a, empMap.get(a.getEmployeeId())))
                .toList();
        return ApiResponse.ok(dtos);
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    @Transactional(readOnly = true)
    public ApiResponse<AttendanceSummaryDto> summary(
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) UUID employeeId) {
        LocalDate today = companyToday();
        int targetYear = year != null ? year : today.getYear();
        int targetMonth = month != null ? month : today.getMonthValue();
        LocalDate start = LocalDate.of(targetYear, targetMonth, 1);
        LocalDate end = start.withDayOfMonth(start.lengthOfMonth());

        Employee currentEmp = currentEmployee();
        List<Employee> allowed = visibleEmployees(currentEmp);
        Set<UUID> allowedIds = allowed.stream().map(Employee::getId).collect(Collectors.toSet());

        List<Attendance> records;
        if (employeeId != null) {
            if (!allowedIds.contains(employeeId)) {
                throw new org.springframework.security.access.AccessDeniedException("Forbidden");
            }
            records = attendanceRepository.findAllByEmployeeIdAndWorkDateBetweenOrderByWorkDateDesc(employeeId, start, end);
        } else if (!SecurityUtils.isSuperAdmin() && !SecurityUtils.isManager()) {
            records = attendanceRepository.findAllByEmployeeIdAndWorkDateBetweenOrderByWorkDateDesc(currentEmp.getId(), start, end);
        } else {
            records = attendanceRepository.findAllByWorkDateBetweenOrderByWorkDateDesc(start, end).stream()
                    .filter(a -> allowedIds.contains(a.getEmployeeId()))
                    .toList();
        }

        long present = records.stream().filter(r -> "PRESENT".equalsIgnoreCase(r.getStatus())).count();
        long halfDay = records.stream().filter(r -> "HALF_DAY".equalsIgnoreCase(r.getStatus())).count();
        long late = records.stream().filter(r -> "LATE".equalsIgnoreCase(r.getStatus())).count();
        double totalHours = records.stream()
                .filter(r -> r.getCheckInAt() != null && r.getCheckOutAt() != null)
                .mapToDouble(r -> Duration.between(r.getCheckInAt(), r.getCheckOutAt()).toMinutes() / 60.0)
                .sum();

        return ApiResponse.ok(AttendanceSummaryDto.builder()
                .year(targetYear)
                .month(targetMonth)
                .totalRecords(records.size())
                .presentDays(present)
                .halfDays(halfDay)
                .lateDays(late)
                .totalHoursWorked(Math.round(totalHours * 100.0) / 100.0)
                .build());
    }

    private Employee currentEmployee() {
        return employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee profile not linked to current user"));
    }

    private List<Employee> visibleEmployees(Employee currentEmp) {
        if (SecurityUtils.isSuperAdmin()) {
            return employeeRepository.findAll().stream().filter(e -> e.getDeletedAt() == null).toList();
        }
        if (SecurityUtils.isManager()) {
            return employeeRepository.findAll().stream()
                    .filter(e -> e.getDeletedAt() == null)
                    .filter(e -> e.getId().equals(currentEmp.getId())
                            || currentEmp.getId().equals(e.getReportingManagerId())
                            || (currentEmp.getDepartmentId() != null && currentEmp.getDepartmentId().equals(e.getDepartmentId())))
                    .toList();
        }
        return List.of(currentEmp);
    }

    private LocalDate companyToday() {
        String tz = companyRepository.findAll().stream().findFirst()
                .map(Company::getTimezone)
                .orElse("UTC");
        ZoneId zoneId;
        try {
            zoneId = ZoneId.of(tz);
        } catch (Exception ex) {
            zoneId = ZoneId.of("UTC");
        }
        return LocalDate.now(zoneId);
    }

    private AttendanceDto toDto(Attendance a, Employee emp) {
        Double hours = null;
        if (a.getCheckInAt() != null && a.getCheckOutAt() != null) {
            hours = Math.round((Duration.between(a.getCheckInAt(), a.getCheckOutAt()).toMinutes() / 60.0) * 100.0) / 100.0;
        }
        return AttendanceDto.builder()
                .id(a.getId())
                .employeeId(a.getEmployeeId())
                .employeeCode(emp != null ? emp.getEmployeeCode() : null)
                .employeeName(emp != null ? emp.getFullName() : "Unknown")
                .workDate(a.getWorkDate())
                .checkInAt(a.getCheckInAt())
                .checkOutAt(a.getCheckOutAt())
                .hoursWorked(hours)
                .status(a.getStatus())
                .notes(a.getNotes())
                .build();
    }

    @Data
    public static class AttendanceActionRequest {
        private String notes;
    }

    @Data
    @Builder
    public static class AttendanceDto {
        private UUID id;
        private UUID employeeId;
        private String employeeCode;
        private String employeeName;
        private LocalDate workDate;
        private Instant checkInAt;
        private Instant checkOutAt;
        private Double hoursWorked;
        private String status;
        private String notes;
    }

    @Data
    @Builder
    public static class TodayStatusDto {
        private LocalDate workDate;
        private AttendanceDto myAttendance;
        private long teamPresentCount;
        private long totalStaffCount;
    }

    @Data
    @Builder
    public static class AttendanceSummaryDto {
        private int year;
        private int month;
        private long totalRecords;
        private long presentDays;
        private long halfDays;
        private long lateDays;
        private double totalHoursWorked;
    }
}

