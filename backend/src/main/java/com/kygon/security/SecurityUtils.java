package com.kygon.security;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.UUID;

public final class SecurityUtils {

    private SecurityUtils() {
    }

    public static UserPrincipal currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof UserPrincipal principal)) {
            throw new AccessDeniedException("Unauthenticated");
        }
        return principal;
    }

    public static UUID currentUserId() {
        return currentUser().getId();
    }

    public static boolean hasRole(String roleName) {
        return currentUser().getRoleNames().contains(roleName);
    }

    public static boolean isSuperAdmin() {
        return hasRole("SUPER_ADMIN");
    }

    public static boolean isManager() {
        return hasRole("MANAGER");
    }

    public static boolean isEmployee() {
        return hasRole("EMPLOYEE");
    }

    public static boolean isClient() {
        return hasRole("CLIENT");
    }
}

