package com.kygon.report;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface DailyWorkReportRepository extends JpaRepository<DailyWorkReport, UUID> {
    List<DailyWorkReport> findAllByOrderByReportDateDescCreatedAtDesc();
    List<DailyWorkReport> findAllByEmployeeIdOrderByReportDateDescCreatedAtDesc(UUID employeeId);
    List<DailyWorkReport> findAllByReportDateBetweenOrderByReportDateDesc(LocalDate start, LocalDate end);
}

