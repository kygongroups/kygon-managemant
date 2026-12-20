package com.kygon.report;

import com.kygon.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "daily_work_reports")
public class DailyWorkReport extends BaseEntity {

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(name = "report_date", nullable = false)
    private LocalDate reportDate;

    @Column(name = "project_id")
    private UUID projectId;

    @Column(name = "task_id")
    private UUID taskId;

    @Column(name = "completed_work", nullable = false, columnDefinition = "TEXT")
    private String completedWork;

    @Column(name = "pending_work", columnDefinition = "TEXT")
    private String pendingWork;

    @Column(name = "work_description", nullable = false, columnDefinition = "TEXT")
    private String workDescription;

    @Column(name = "time_spent_hours", nullable = false, precision = 5, scale = 2)
    private BigDecimal timeSpentHours;

    @Column(columnDefinition = "TEXT")
    private String challenges;

    @Column(name = "next_working_plan", columnDefinition = "TEXT")
    private String nextWorkingPlan;

    @Column(nullable = false, length = 40)
    private String status = "SUBMITTED";

    @Column(name = "reviewed_by_id")
    private UUID reviewedById;
}

