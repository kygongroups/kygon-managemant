package com.kygon.project;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectMemberRepository extends JpaRepository<ProjectMember, ProjectMember.ProjectMemberId> {
    List<ProjectMember> findAllByProjectId(UUID projectId);
    List<ProjectMember> findAllByEmployeeId(UUID employeeId);
    boolean existsByProjectIdAndEmployeeId(UUID projectId, UUID employeeId);
    void deleteByProjectIdAndEmployeeId(UUID projectId, UUID employeeId);
}

