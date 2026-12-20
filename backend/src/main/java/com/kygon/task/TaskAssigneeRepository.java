package com.kygon.task;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TaskAssigneeRepository extends JpaRepository<TaskAssignee, TaskAssignee.TaskAssigneeId> {
    List<TaskAssignee> findAllByTaskId(UUID taskId);
    List<TaskAssignee> findAllByEmployeeId(UUID employeeId);
    boolean existsByTaskIdAndEmployeeId(UUID taskId, UUID employeeId);
    void deleteAllByTaskId(UUID taskId);
}

