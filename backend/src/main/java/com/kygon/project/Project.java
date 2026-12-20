package com.kygon.project;

import com.kygon.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "projects")
public class Project extends BaseEntity {

    @Column(nullable = false, unique = true, length = 50)
    private String code;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "client_id")
    private UUID clientId;

    @Column(name = "department_id")
    private UUID departmentId;

    @Column(name = "project_manager_id")
    private UUID projectManagerId;

    @Column(nullable = false, length = 40)
    private String status = "PLANNING";

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal budget = BigDecimal.ZERO;

    @Column(name = "progress_percent", nullable = false)
    private int progressPercent = 0;

    @Column(name = "start_date")
    private LocalDate startDate;

    private LocalDate deadline;

    @Column(nullable = false)
    private boolean archived = false;

    @Column(name = "deleted_at")
    private Instant deletedAt;
}

