package com.kygon.hr;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface LeaveRequestRepository extends JpaRepository<LeaveRequest, UUID> {
    List<LeaveRequest> findAllByOrderByCreatedAtDesc();
    List<LeaveRequest> findAllByEmployeeIdOrderByCreatedAtDesc(UUID employeeId);
    long countByStatus(String status);
}

