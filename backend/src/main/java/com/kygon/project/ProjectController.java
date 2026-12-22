package com.kygon.project;

import com.kygon.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE','CLIENT')")
@RequiredArgsConstructor
public class ProjectController {

    private final ProjectService projectService;

    @GetMapping
    public ApiResponse<List<ProjectService.ProjectDto>> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean archived) {
        return ApiResponse.ok(projectService.list(search, status, archived));
    }

    @GetMapping("/{id}")
    public ApiResponse<ProjectService.ProjectDetailDto> getById(@PathVariable UUID id) {
        return ApiResponse.ok(projectService.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<ProjectService.ProjectDto> create(@Valid @RequestBody ProjectService.ProjectRequest request) {
        return ApiResponse.ok("Project created", projectService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<ProjectService.ProjectDto> update(@PathVariable UUID id,
                                                         @Valid @RequestBody ProjectService.ProjectRequest request) {
        return ApiResponse.ok("Project updated", projectService.update(id, request));
    }

    @PatchMapping("/{id}/archive")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<ProjectService.ProjectDto> archive(@PathVariable UUID id,
                                                          @RequestParam(defaultValue = "true") boolean archived) {
        return ApiResponse.ok(archived ? "Project archived" : "Project restored", projectService.setArchived(id, archived));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        projectService.delete(id);
        return ApiResponse.ok("Project deleted", null);
    }

    @PostMapping("/{id}/members")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<Void> addMember(@PathVariable UUID id, @RequestBody MemberAssignRequest request) {
        projectService.addMember(id, request.getEmployeeId(), request.getProjectRole());
        return ApiResponse.ok("Member assigned", null);
    }

    @DeleteMapping("/{id}/members/{employeeId}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<Void> removeMember(@PathVariable UUID id, @PathVariable UUID employeeId) {
        projectService.removeMember(id, employeeId);
        return ApiResponse.ok("Member removed", null);
    }

    @PostMapping("/{id}/milestones")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<Milestone> createMilestone(@PathVariable UUID id,
                                                    @Valid @RequestBody ProjectService.MilestoneRequest request) {
        return ApiResponse.ok("Milestone added", projectService.createMilestone(id, request));
    }

    @PatchMapping("/{id}/milestones/{milestoneId}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<Milestone> updateMilestoneStatus(@PathVariable UUID id,
                                                          @PathVariable UUID milestoneId,
                                                          @RequestParam String status) {
        return ApiResponse.ok("Milestone updated", projectService.updateMilestoneStatus(id, milestoneId, status));
    }

    @PostMapping("/{id}/comments")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    public ApiResponse<ProjectService.ProjectCommentDto> addComment(@PathVariable UUID id,
                                                                    @Valid @RequestBody CommentRequest request) {
        return ApiResponse.ok("Comment posted", projectService.addComment(id, request.getContent()));
    }

    @Data
    public static class MemberAssignRequest {
        private UUID employeeId;
        private String projectRole = "MEMBER";
    }

    @Data
    public static class CommentRequest {
        @NotBlank
        private String content;
    }
}

