package com.kygon.crm;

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
@Table(name = "leads")
public class Lead extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "company_name", nullable = false, length = 200)
    private String companyName;

    @Column(name = "contact_name", nullable = false, length = 150)
    private String contactName;

    @Column(name = "contact_email")
    private String contactEmail;

    @Column(name = "contact_phone", length = 50)
    private String contactPhone;

    @Column(nullable = false, length = 40)
    private String stage = "NEW";

    @Column(name = "estimated_value", precision = 19, scale = 4)
    private BigDecimal estimatedValue;

    @Column(length = 100)
    private String source;

    @Column(name = "assigned_to_id")
    private UUID assignedToId;

    @Column(name = "converted_client_id")
    private UUID convertedClientId;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "next_follow_up")
    private LocalDate nextFollowUp;
}

