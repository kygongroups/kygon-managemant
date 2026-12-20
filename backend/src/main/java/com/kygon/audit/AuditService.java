package com.kygon.audit;

import com.kygon.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    @Transactional
    public void log(String action, String entityType, String entityId, String details) {
        UUID userId = null;
        String email = "SYSTEM";
        try {
            var user = SecurityUtils.currentUser();
            userId = user.getId();
            email = user.getEmail();
        } catch (Exception ignored) {
        }
        log(userId, email, action, entityType, entityId, details);
    }

    @Transactional
    public void log(UUID actorUserId, String actorEmail, String action, String entityType, String entityId, String details) {
        AuditLog log = new AuditLog();
        log.setActorUserId(actorUserId);
        log.setActorEmail(actorEmail);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setDetails(details);
        log.setCreatedAt(Instant.now());
        auditLogRepository.save(log);
    }
}

