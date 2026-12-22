package com.kygon.client;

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
@Table(name = "clients")
public class Client extends BaseEntity {

    @Column(name = "user_id", unique = true)
    private UUID userId;

    @Column(name = "company_name", nullable = false, length = 200)
    private String companyName;

    @Column(name = "client_name", length = 150)
    private String clientName;

    @Column(name = "client_work", length = 200)
    private String clientWork;

    @Column(name = "service_type", length = 100)
    private String serviceType;

    @Column(name = "agreed_amount", precision = 19, scale = 4)
    private BigDecimal agreedAmount;

    @Column(name = "billing_type", nullable = false, length = 30)
    private String billingType = "ONE_TIME";

    @Column(name = "monthly_amount", precision = 19, scale = 4)
    private BigDecimal monthlyAmount;

    @Column(length = 100)
    private String industry;

    @Column(nullable = false)
    private String email;

    @Column(length = 50)
    private String phone;

    private String website;

    @Column(columnDefinition = "TEXT")
    private String address;

    @Column(name = "account_manager_id")
    private UUID accountManagerId;

    @Column(columnDefinition = "TEXT")
    private String requirements;

    @Column(nullable = false, length = 40)
    private String status = "ACTIVE";

    @Column(name = "visible_to_manager", nullable = false)
    private boolean visibleToManager = false;

    @Column(name = "visible_to_employee", nullable = false)
    private boolean visibleToEmployee = false;

    @Column(name = "deleted_at")
    private Instant deletedAt;
}

