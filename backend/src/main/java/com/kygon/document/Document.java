package com.kygon.document;

import com.kygon.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "documents")
public class Document extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 60)
    private String category;

    @Column(name = "entity_type", length = 60)
    private String entityType;

    @Column(name = "entity_id")
    private UUID entityId;

    @Column(name = "access_scope", nullable = false, length = 40)
    private String accessScope = "INTERNAL";

    @Column(nullable = false)
    private boolean archived = false;

    @Column(name = "current_version", nullable = false)
    private int currentVersion = 1;

    @Column(name = "uploaded_by_id", nullable = false)
    private UUID uploadedById;
}

