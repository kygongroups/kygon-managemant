package com.kygon.notification;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.common.PageResponse;
import com.kygon.security.SecurityUtils;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationRepository notificationRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @GetMapping
    public ApiResponse<PageResponse<Notification>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        UUID userId = SecurityUtils.currentUserId();
        var result = notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(userId, PageRequest.of(page, size));
        return ApiResponse.ok(PageResponse.from(result));
    }

    @GetMapping("/unread-count")
    public ApiResponse<Map<String, Long>> unreadCount() {
        long count = notificationRepository.countByRecipientUserIdAndReadFalse(SecurityUtils.currentUserId());
        return ApiResponse.ok(Map.of("count", count));
    }

    @PatchMapping("/{id}/read")
    public ApiResponse<Notification> markRead(@PathVariable UUID id) {
        return ApiResponse.ok(notificationService.markRead(id, SecurityUtils.currentUserId()));
    }

    @PatchMapping("/read-all")
    @Transactional
    public ApiResponse<Map<String, Integer>> markAllRead() {
        int updated = notificationRepository.markAllAsRead(SecurityUtils.currentUserId());
        return ApiResponse.ok(Map.of("updated", updated));
    }

    @PostMapping("/announcements")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<Map<String, Integer>> sendAnnouncement(@Valid @RequestBody AnnouncementRequest request) {
        int sent = notificationService.broadcastAnnouncement(
                request.getTitle().trim(),
                request.getMessage().trim(),
                request.getTargetRole(),
                request.getLink()
        );
        auditService.log("SEND_ANNOUNCEMENT", "NOTIFICATION", "BROADCAST",
                "Sent announcement '" + request.getTitle() + "' to " + sent + " users");
        return ApiResponse.ok("Announcement sent", Map.of("sentCount", sent));
    }

    @Data
    public static class AnnouncementRequest {
        @NotBlank
        private String title;
        @NotBlank
        private String message;
        private String targetRole;
        private String link;
    }
}

