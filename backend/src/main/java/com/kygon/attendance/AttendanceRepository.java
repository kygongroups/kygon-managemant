package com.kygon.attendance;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AttendanceRepository extends JpaRepository<Attendance, UUID> {
    Optional<Attendance> findByEmployeeIdAndWorkDate(UUID employeeId, LocalDate workDate);
    List<Attendance> findAllByEmployeeIdAndWorkDateBetweenOrderByWorkDateDesc(UUID employeeId, LocalDate start, LocalDate end);
    List<Attendance> findAllByWorkDateBetweenOrderByWorkDateDesc(LocalDate start, LocalDate end);
    List<Attendance> findAllByWorkDate(LocalDate workDate);
}

