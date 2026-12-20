package com.kygon.report;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface WorkReportCommentRepository extends JpaRepository<WorkReportComment, UUID> {
    List<WorkReportComment> findAllByReportIdOrderByCreatedAtAsc(UUID reportId);
}

