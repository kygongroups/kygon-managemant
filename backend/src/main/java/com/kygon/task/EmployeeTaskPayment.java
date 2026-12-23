package com.kygon.task;

import com.kygon.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "employee_task_payments")
public class EmployeeTaskPayment extends BaseEntity {

    @Column(name = "task_id")
    private UUID taskId;

    @Column(length = 200)
    private String title;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal amount;

    @Column(nullable = false, length = 40)
    private String status = "APPROVED";

    @Column(name = "approved_by_id")
    private UUID approvedById;

    @Column(name = "approved_at", nullable = false)
    private Instant approvedAt;

    @Column(name = "paid_by_id")
    private UUID paidById;

    @Column(name = "paid_at")
    private Instant paidAt;

    @Column(name = "payment_method", length = 50)
    private String paymentMethod;

    @Column(name = "payment_reference", length = 120)
    private String paymentReference;

    @Column(columnDefinition = "TEXT")
    private String notes;
}

