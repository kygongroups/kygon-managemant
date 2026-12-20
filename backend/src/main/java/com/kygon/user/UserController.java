package com.kygon.user;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.common.PageResponse;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    @GetMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<PageResponse<UserResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        var result = userRepository.findAllByDeletedAtIsNull(
                PageRequest.of(page, size, Sort.by("createdAt").descending())
        ).map(this::toResponse);
        return ApiResponse.ok(PageResponse.from(result));
    }

    @PostMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<UserResponse> create(@Valid @RequestBody CreateUserRequest request) {
        if (userRepository.existsByEmailIgnoreCase(request.getEmail())) {
            throw new BusinessException("Email is already registered");
        }
        User user = new User();
        user.setEmail(request.getEmail().trim().toLowerCase());
        user.setFullName(request.getFullName().trim());
        user.setPhone(request.getPhone());
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        user.setActive(true);
        user.setRoles(resolveRoles(request.getRoles()));
        User saved = userRepository.save(user);
        auditService.log("CREATE_USER", "USER", saved.getId().toString(), "Created user " + saved.getEmail());
        return ApiResponse.ok("User created", toResponse(saved));
    }

    @PutMapping("/{id}/roles")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<UserResponse> updateRoles(@PathVariable UUID id, @Valid @RequestBody UpdateRolesRequest request) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        user.setRoles(resolveRoles(request.getRoles()));
        User saved = userRepository.save(user);
        auditService.log("UPDATE_USER_ROLES", "USER", id.toString(), "Updated roles to " + request.getRoles());
        return ApiResponse.ok("User roles updated", toResponse(saved));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<UserResponse> toggleStatus(@PathVariable UUID id, @RequestParam boolean active) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        user.setActive(active);
        User saved = userRepository.save(user);
        auditService.log("TOGGLE_USER_STATUS", "USER", id.toString(), "Active=" + active);
        return ApiResponse.ok("User status updated", toResponse(saved));
    }

    @GetMapping("/roles")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<List<RoleDto>> listRoles() {
        List<RoleDto> roles = roleRepository.findAll().stream()
                .map(r -> RoleDto.builder()
                        .id(r.getId())
                        .name(r.getName())
                        .description(r.getDescription())
                        .permissions(r.getPermissions().stream().map(Permission::getCode).collect(Collectors.toSet()))
                        .build())
                .toList();
        return ApiResponse.ok(roles);
    }

    @GetMapping("/permissions")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<List<Permission>> listPermissions() {
        return ApiResponse.ok(permissionRepository.findAll());
    }

    @PutMapping("/roles/{roleId}/permissions")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<RoleDto> updateRolePermissions(@PathVariable UUID roleId, @RequestBody UpdatePermissionsRequest request) {
        Role role = roleRepository.findById(roleId)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found"));
        Set<Permission> perms = new HashSet<>();
        if (request.getPermissions() != null) {
            for (String code : request.getPermissions()) {
                Permission p = permissionRepository.findByCode(code)
                        .orElseThrow(() -> new BusinessException("Permission not found: " + code));
                perms.add(p);
            }
        }
        role.setPermissions(perms);
        Role saved = roleRepository.save(role);
        auditService.log("UPDATE_ROLE_PERMISSIONS", "ROLE", roleId.toString(), "Updated permissions for " + role.getName());
        return ApiResponse.ok("Role permissions updated", RoleDto.builder()
                .id(saved.getId())
                .name(saved.getName())
                .description(saved.getDescription())
                .permissions(saved.getPermissions().stream().map(Permission::getCode).collect(Collectors.toSet()))
                .build());
    }

    @Data
    public static class UpdatePermissionsRequest {
        private Set<String> permissions;
    }

    private Set<Role> resolveRoles(Set<String> names) {
        Set<Role> roles = new HashSet<>();
        for (String name : names) {
            Role role = roleRepository.findByName(name.toUpperCase())
                    .orElseThrow(() -> new BusinessException("Role not found: " + name));
            roles.add(role);
        }
        return roles;
    }

    private UserResponse toResponse(User user) {
        return UserResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .phone(user.getPhone())
                .active(user.isActive())
                .lastLoginAt(user.getLastLoginAt())
                .createdAt(user.getCreatedAt())
                .roles(user.getRoles().stream().map(Role::getName).collect(Collectors.toSet()))
                .build();
    }

    @Data
    public static class CreateUserRequest {
        @NotBlank @Email
        private String email;
        @NotBlank
        private String fullName;
        private String phone;
        @NotBlank
        private String password;
        @NotEmpty
        private Set<String> roles;
    }

    @Data
    public static class UpdateRolesRequest {
        @NotEmpty
        private Set<String> roles;
    }

    @Data
    @Builder
    public static class UserResponse {
        private UUID id;
        private String email;
        private String fullName;
        private String phone;
        private boolean active;
        private Instant lastLoginAt;
        private Instant createdAt;
        private Set<String> roles;
    }

    @Data
    @Builder
    public static class RoleDto {
        private UUID id;
        private String name;
        private String description;
        private Set<String> permissions;
    }
}

