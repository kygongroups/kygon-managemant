package com.kygon.employee;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EmployeeRepository extends JpaRepository<Employee, UUID> {
    Optional<Employee> findByUserIdAndDeletedAtIsNull(UUID userId);
    Optional<Employee> findByEmailIgnoreCaseAndDeletedAtIsNull(String email);
    List<Employee> findAllByDepartmentIdAndDeletedAtIsNull(UUID departmentId);
    List<Employee> findAllByReportingManagerIdAndDeletedAtIsNull(UUID managerId);
    long countByDeletedAtIsNull();
    long countByEmploymentStatusAndDeletedAtIsNull(String status);
    boolean existsByEmployeeCodeIgnoreCase(String code);
    boolean existsByEmailIgnoreCase(String email);

    @Query("""
        SELECT e FROM Employee e
        WHERE e.deletedAt IS NULL
          AND (:search IS NULL OR LOWER(e.firstName) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(e.lastName) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(e.email) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(e.employeeCode) LIKE LOWER(CONCAT('%', :search, '%')))
          AND (:departmentId IS NULL OR e.departmentId = :departmentId)
          AND (:status IS NULL OR e.employmentStatus = :status)
        """)
    Page<Employee> search(@Param("search") String search,
                          @Param("departmentId") UUID departmentId,
                          @Param("status") String status,
                          Pageable pageable);
}

