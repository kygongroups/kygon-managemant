package com.kygon.task;

import com.kygon.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tasks")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
@RequiredArgsConstructor
public class TaskController {

    private final TaskService taskService;

    @GetMapping
    public ApiResponse<List<TaskService.TaskDto>> list(
            @RequestParam(required = false) UUID projectId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String paymentStatus,
            @RequestParam(required = false) UUID assigneeId,
            @RequestParam(required = false) Boolean overdueOnly,
            @RequestParam(required = false) String search) {
        return ApiResponse.ok(taskService.list(projectId, status, priority, paymentStatus, assigneeId, overdueOnly, search));
    }

    @GetMapping("/owner/payments")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<TaskService.OwnerTaskPaymentsOverviewDto> ownerPaymentsOverview() {
        return ApiResponse.ok(taskService.getOwnerPaymentsOverview());
    }

    @GetMapping("/my-payments")
    public ApiResponse<TaskService.EmployeeMyPaymentsDto> myPayments() {
        return ApiResponse.ok(taskService.getMyPayments());
    }

    @GetMapping("/{id}")
    public ApiResponse<TaskService.TaskDetailDto> getById(@PathVariable UUID id) {
        return ApiResponse.ok(taskService.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<TaskService.TaskDto> create(@Valid @RequestBody TaskService.TaskRequest request) {
        return ApiResponse.ok("Task created", taskService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<TaskService.TaskDto> update(@PathVariable UUID id,
                                                   @Valid @RequestBody TaskService.TaskRequest request) {
        return ApiResponse.ok("Task updated", taskService.update(id, request));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<TaskService.TaskDto> updateStatus(@PathVariable UUID id, @RequestParam String status) {
        return ApiResponse.ok("Task status updated", taskService.updateStatus(id, status));
    }

    @PostMapping("/{id}/submit")
    public ApiResponse<TaskService.TaskDto> submitWork(@PathVariable UUID id,
                                                       @RequestBody(required = false) TaskService.SubmitTaskRequest request) {
        return ApiResponse.ok("Task submitted for review", taskService.submitWork(id, request));
    }

    @PostMapping("/{id}/review")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<TaskService.TaskDto> reviewSubmission(@PathVariable UUID id,
                                                             @Valid @RequestBody TaskService.ReviewTaskRequest request) {
        return ApiResponse.ok("Task review saved", taskService.reviewSubmission(id, request));
    }

    @PatchMapping("/{id}/payment-status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<TaskService.TaskDto> updatePaymentStatus(@PathVariable UUID id,
                                                                @Valid @RequestBody TaskService.PaymentStatusRequest request) {
        return ApiResponse.ok("Payment status updated", taskService.updatePaymentStatus(id, request));
    }

    @PostMapping("/{id}/comments")
    public ApiResponse<TaskService.TaskCommentDto> addComment(@PathVariable UUID id,
                                                              @Valid @RequestBody CommentRequest request) {
        return ApiResponse.ok("Comment added", taskService.addComment(id, request.getContent()));
    }

    @PostMapping("/{id}/attachments")
    public ApiResponse<TaskAttachment> uploadAttachment(@PathVariable UUID id,
                                                        @RequestParam("file") MultipartFile file) {
        return ApiResponse.ok("Attachment uploaded", taskService.uploadAttachment(id, file));
    }

    @GetMapping("/{id}/attachments/{attachmentId}/download")
    public ResponseEntity<Resource> downloadAttachment(@PathVariable UUID id, @PathVariable UUID attachmentId) {
        var download = taskService.loadAttachment(id, attachmentId);
        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (download.attachment().getContentType() != null) {
            try {
                mediaType = MediaType.parseMediaType(download.attachment().getContentType());
            } catch (Exception ignored) {
            }
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + download.attachment().getFileName() + "\"")
                .body(download.resource());
    }

    @Data
    public static class CommentRequest {
        @NotBlank
        private String content;
    }
}
