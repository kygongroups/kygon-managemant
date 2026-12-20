package com.kygon.notification;

import com.kygon.exception.ResourceNotFoundException;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    @Transactional
    public void send(UUID recipientUserId, String type, String title, String message, String link) {
        if (recipientUserId == null) {
            return;
        }
        Notification n = new Notification();
        n.setRecipientUserId(recipientUserId);
        n.setType(type);
        n.setTitle(title);
        n.setMessage(message);
        n.setLink(link);
        n.setRead(false);
        n.setCreatedAt(Instant.now());
        notificationRepository.save(n);
    }

    @Transactional
    public int broadcastAnnouncement(String title, String message, String targetRole, String link) {
        List<User> users = userRepository.findAllByDeletedAtIsNull(PageRequest.of(0, 1000)).getContent();
        int count = 0;
        for (User u : users) {
            if (!u.isActive()) {
                continue;
            }
            if (targetRole != null && !targetRole.isBlank() && !"ALL".equalsIgnoreCase(targetRole)) {
                boolean matches = u.getRoles().stream().anyMatch(r -> r.getName().equalsIgnoreCase(targetRole));
                if (!matches) {
                    continue;
                }
            }
            send(u.getId(), "ANNOUNCEMENT", title, message, link != null ? link : "/notifications");
            count++;
        }
        return count;
    }

    @Transactional
    public Notification markRead(UUID id, UUID userId) {
        Notification n = notificationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        if (!n.getRecipientUserId().equals(userId)) {
            throw new org.springframework.security.access.AccessDeniedException("Forbidden");
        }
        n.setRead(true);
        return notificationRepository.save(n);
    }
}

