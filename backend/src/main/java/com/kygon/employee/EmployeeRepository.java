package com.kygon.employee;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EmployeeRepository extends JpaRepository<Employee, UUID>, JpaSpecificationExecutor<Employee> {
    Optional<Employee> findByUserIdAndDeletedAtIsNull(UUID userId);
    Optional<Employee> findByEmailIgnoreCaseAndDeletedAtIsNull(String email);
    List<Employee> findAllByDepartmentIdAndDeletedAtIsNull(UUID departmentId);
    List<Employee> findAllByReportingManagerIdAndDeletedAtIsNull(UUID managerId);
    long countByDeletedAtIsNull();
    long countByEmploymentStatusAndDeletedAtIsNull(String status);
    boolean existsByEmployeeCodeIgnoreCase(String code);
    boolean existsByEmailIgnoreCase(String email);
}

