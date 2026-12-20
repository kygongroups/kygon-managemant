package com.kygon.auth;

import com.kygon.audit.AuditService;
import com.kygon.config.AppProperties;
import com.kygon.exception.BusinessException;
import com.kygon.security.JwtService;
import com.kygon.security.SecurityUtils;
import com.kygon.security.UserPrincipal;
import com.kygon.user.RefreshToken;
import com.kygon.user.RefreshTokenRepository;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtService jwtService;
    private final AppProperties appProperties;
    private final AuditService auditService;
    private final PasswordEncoder passwordEncoder;

    @Transactional
    public AuthResponse login(LoginRequest request) {
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword())
        );

        User user = userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(request.getEmail())
                .orElseThrow(() -> new BusinessException("Account not found", HttpStatus.UNAUTHORIZED));

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);

        UserPrincipal principal = new UserPrincipal(user);
        String accessToken = jwtService.generateAccessToken(principal);
        String refreshTokenValue = createRefreshToken(user);

        auditService.log(user.getId(), user.getEmail(), "LOGIN", "USER", user.getId().toString(), "User logged in");

        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshTokenValue)
                .user(toUserDto(user))
                .build();
    }

    @Transactional
    public AuthResponse refresh(RefreshTokenRequest request) {
        RefreshToken existing = refreshTokenRepository.findByTokenAndRevokedFalse(request.getRefreshToken())
                .orElseThrow(() -> new BusinessException("Invalid refresh token", HttpStatus.UNAUTHORIZED));

        if (existing.getExpiresAt().isBefore(Instant.now())) {
            existing.setRevoked(true);
            refreshTokenRepository.save(existing);
            throw new BusinessException("Refresh token expired", HttpStatus.UNAUTHORIZED);
        }

        // Rotate refresh token
        existing.setRevoked(true);
        refreshTokenRepository.save(existing);

        User user = existing.getUser();
        if (!user.isActive() || user.getDeletedAt() != null) {
            throw new BusinessException("User account is inactive", HttpStatus.UNAUTHORIZED);
        }

        UserPrincipal principal = new UserPrincipal(user);
        String newAccessToken = jwtService.generateAccessToken(principal);
        String newRefreshToken = createRefreshToken(user);

        return AuthResponse.builder()
                .accessToken(newAccessToken)
                .refreshToken(newRefreshToken)
                .user(toUserDto(user))
                .build();
    }

    @Transactional
    public void logout(String refreshToken) {
        if (refreshToken != null && !refreshToken.isBlank()) {
            refreshTokenRepository.findByTokenAndRevokedFalse(refreshToken).ifPresent(rt -> {
                rt.setRevoked(true);
                refreshTokenRepository.save(rt);
            });
        }
        try {
            var user = SecurityUtils.currentUser();
            auditService.log(user.getId(), user.getEmail(), "LOGOUT", "USER", user.getId().toString(), "User logged out");
        } catch (Exception ignored) {
        }
    }

    @Transactional(readOnly = true)
    public AuthResponse.UserDto me() {
        UUID userId = SecurityUtils.currentUserId();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException("User not found", HttpStatus.NOT_FOUND));
        return toUserDto(user);
    }

    @Transactional
    public void changePassword(String currentPassword, String newPassword) {
        UUID userId = SecurityUtils.currentUserId();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException("User not found", HttpStatus.NOT_FOUND));
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new BusinessException("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        auditService.log("PASSWORD_CHANGED", "USER", user.getId().toString(), "User changed password");
    }

    private String createRefreshToken(User user) {
        RefreshToken token = new RefreshToken();
        token.setUser(user);
        token.setToken(UUID.randomUUID() + "-" + UUID.randomUUID());
        token.setExpiresAt(Instant.now().plusMillis(appProperties.getJwt().getRefreshTokenExpirationMs()));
        token.setRevoked(false);
        refreshTokenRepository.save(token);
        return token.getToken();
    }

    public static AuthResponse.UserDto toUserDto(User user) {
        return AuthResponse.UserDto.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .phone(user.getPhone())
                .avatarUrl(user.getAvatarUrl())
                .roles(user.getRoles().stream().map(r -> r.getName()).collect(Collectors.toSet()))
                .permissions(user.getRoles().stream()
                        .flatMap(r -> r.getPermissions().stream())
                        .map(p -> p.getCode())
                        .collect(Collectors.toSet()))
                .build();
    }
}

