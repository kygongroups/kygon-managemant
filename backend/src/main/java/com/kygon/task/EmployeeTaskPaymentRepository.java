package com.kygon.task;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EmployeeTaskPaymentRepository extends JpaRepository<EmployeeTaskPayment, UUID> {
    List<EmployeeTaskPayment> findAllByOrderByApprovedAtDescCreatedAtDesc();
    List<EmployeeTaskPayment> findAllByEmployeeIdOrderByApprovedAtDescCreatedAtDesc(UUID employeeId);
    List<EmployeeTaskPayment> findAllByTaskId(UUID taskId);
    Optional<EmployeeTaskPayment> findByTaskIdAndEmployeeId(UUID taskId, UUID employeeId);
}

