package com.kygon.project;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectRepository extends JpaRepository<Project, UUID> {
    List<Project> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    List<Project> findAllByClientIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID clientId);
    List<Project> findAllByProjectManagerIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID managerId);
    boolean existsByCodeIgnoreCase(String code);
    long countByDeletedAtIsNull();
    long countByStatusAndDeletedAtIsNull(String status);
}

