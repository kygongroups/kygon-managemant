package com.kygon.clientinterest;

import com.kygon.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "client_interests")
public class ClientInterest extends BaseEntity {

    @Column(name = "client_name", nullable = false, length = 200)
    private String clientName;

    @Column(name = "work_required", nullable = false, length = 255)
    private String workRequired;

    @Column(columnDefinition = "TEXT")
    private String address;

    @Column(name = "contact_number", nullable = false, length = 50)
    private String contactNumber;

    @Column(name = "service_category", length = 100)
    private String serviceCategory;

    @Column(name = "date_added", nullable = false)
    private LocalDate dateAdded = LocalDate.now();

    @Column(name = "follow_up_date")
    private LocalDate followUpDate;

    @Column(nullable = false, length = 40)
    private String status = "NEW";

    @Column(columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "assigned_manager_id")
    private UUID assignedManagerId;
}
