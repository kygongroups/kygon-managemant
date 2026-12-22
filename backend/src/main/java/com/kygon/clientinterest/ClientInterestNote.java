package com.kygon.clientinterest;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "client_interest_notes")
public class ClientInterestNote {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "client_interest_id", nullable = false)
    private UUID clientInterestId;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String note;

    @Column(name = "follow_up_date")
    private LocalDate followUpDate;

    @Column(name = "logged_by_id")
    private UUID loggedById;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
