package com.kygon.task;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TaskRepository extends JpaRepository<Task, UUID> {
    List<Task> findAllByOrderByCreatedAtDesc();
    List<Task> findAllByProjectIdOrderByCreatedAtDesc(UUID projectId);
    long countByStatus(String status);
}

