package com.kygon.client;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.notification.NotificationService;
import com.kygon.security.SecurityUtils;
import com.kygon.user.Role;
import com.kygon.user.RoleRepository;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/clients")
@RequiredArgsConstructor
public class ClientController {

    private final ClientRepository clientRepository;
    private final ClientContactRepository contactRepository;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<List<ClientDto>> list(@RequestParam(required = false) String search) {
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));

        List<Client> clients;
        if (SecurityUtils.isClient()) {
            Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Client profile not found"));
            clients = List.of(self);
        } else if (SecurityUtils.isSuperAdmin()) {
            clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        } else {
            Employee mgr = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
            clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                    .filter(c -> mgr != null && mgr.getId().equals(c.getAccountManagerId()))
                    .toList();
        }

        if (search != null && !search.isBlank()) {
            String q = search.trim().toLowerCase();
            clients = clients.stream()
                    .filter(c -> c.getCompanyName().toLowerCase().contains(q)
                            || (c.getClientName() != null && c.getClientName().toLowerCase().contains(q))
                            || (c.getClientWork() != null && c.getClientWork().toLowerCase().contains(q))
                            || (c.getServiceType() != null && c.getServiceType().toLowerCase().contains(q))
                            || (c.getPhone() != null && c.getPhone().toLowerCase().contains(q))
                            || c.getEmail().toLowerCase().contains(q)
                            || (c.getIndustry() != null && c.getIndustry().toLowerCase().contains(q)))
                    .toList();
        }

        return ApiResponse.ok(clients.stream().map(c -> toDto(c, empMap)).toList());
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<ClientDto> me() {
        Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Client profile not found"));
        return ApiResponse.ok(toDto(self, Map.of()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<ClientDto> getById(@PathVariable UUID id) {
        Client client = clientRepository.findById(id)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
        enforceClientAccess(client);
        return ApiResponse.ok(toDto(client, Map.of()));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    @Transactional
    public ApiResponse<ClientDto> create(@Valid @RequestBody ClientRequest request) {
        UUID portalUserId = request.getUserId();
        String email = request.getEmail().trim().toLowerCase();

        if (portalUserId == null && Boolean.TRUE.equals(request.getCreatePortalUser())) {
            if (userRepository.existsByEmailIgnoreCase(email)) {
                throw new BusinessException("A user account already exists with email " + email);
            }
            Role clientRole = roleRepository.findByName("CLIENT")
                    .orElseThrow(() -> new BusinessException("CLIENT role not found"));
            User user = new User();
            user.setEmail(email);
            user.setFullName(request.getContactName() != null && !request.getContactName().isBlank()
                    ? request.getContactName().trim()
                    : request.getCompanyName().trim());
            user.setPhone(request.getPhone());
            String rawPassword = (request.getInitialPassword() != null && !request.getInitialPassword().isBlank())
                    ? request.getInitialPassword()
                    : "Kygon@2026";
            user.setPasswordHash(passwordEncoder.encode(rawPassword));
            user.setActive(true);
            user.setRoles(Set.of(clientRole));
            portalUserId = userRepository.save(user).getId();
        }

        Client client = new Client();
        client.setUserId(portalUserId);
        client.setCompanyName(request.getCompanyName().trim());
        client.setClientName(request.getClientName() != null ? request.getClientName().trim() : null);
        client.setClientWork(request.getClientWork() != null ? request.getClientWork().trim() : null);
        client.setServiceType(request.getServiceType() != null ? request.getServiceType().trim() : null);
        client.setAgreedAmount(request.getAgreedAmount());
        client.setIndustry(request.getIndustry());
        client.setEmail(email);
        client.setPhone(request.getPhone());
        client.setWebsite(request.getWebsite());
        client.setAddress(request.getAddress());
        client.setAccountManagerId(request.getAccountManagerId());
        client.setRequirements(request.getRequirements());
        client.setStatus(request.getStatus() != null ? request.getStatus().toUpperCase() : "ACTIVE");

        Client saved = clientRepository.save(client);
        String primaryName = (request.getContactName() != null && !request.getContactName().isBlank())
                ? request.getContactName().trim()
                : (request.getClientName() != null && !request.getClientName().isBlank()
                        ? request.getClientName().trim()
                        : null);
        if (primaryName != null) {
            ClientContact contact = new ClientContact();
            contact.setClientId(saved.getId());
            contact.setName(primaryName);
            contact.setEmail(email);
            contact.setPhone(request.getPhone());
            contact.setRole(request.getClientWork() != null && !request.getClientWork().isBlank()
                    ? request.getClientWork().trim()
                    : "Primary Contact");
            contact.setPrimary(true);
            contactRepository.save(contact);
        }

        auditService.log("CREATE_CLIENT", "CLIENT", saved.getId().toString(), "Registered client " + saved.getCompanyName());
        return ApiResponse.ok("Client registered", toDto(saved, Map.of()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    @Transactional
    public ApiResponse<ClientDto> update(@PathVariable UUID id, @Valid @RequestBody ClientRequest request) {
        Client client = clientRepository.findById(id)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
        enforceClientAccess(client);

        if (SecurityUtils.isClient()) {
            client.setRequirements(request.getRequirements());
            client.setPhone(request.getPhone());
            client.setAddress(request.getAddress());
            if (client.getAccountManagerId() != null) {
                employeeRepository.findById(client.getAccountManagerId()).ifPresent(mgr ->
                        notificationService.send(mgr.getUserId(), "CLIENT_REQUIREMENTS",
                                "Client Requirements Updated",
                                client.getCompanyName() + " updated their project requirements.",
                                "/clients"));
            }
        } else {
            client.setCompanyName(request.getCompanyName().trim());
            client.setClientName(request.getClientName() != null ? request.getClientName().trim() : null);
            client.setClientWork(request.getClientWork() != null ? request.getClientWork().trim() : null);
            client.setServiceType(request.getServiceType() != null ? request.getServiceType().trim() : null);
            client.setAgreedAmount(request.getAgreedAmount());
            client.setIndustry(request.getIndustry());
            client.setEmail(request.getEmail().trim().toLowerCase());
            client.setPhone(request.getPhone());
            client.setWebsite(request.getWebsite());
            client.setAddress(request.getAddress());
            client.setAccountManagerId(request.getAccountManagerId());
            client.setRequirements(request.getRequirements());
            if (request.getStatus() != null) {
                client.setStatus(request.getStatus().toUpperCase());
            }
        }

        Client saved = clientRepository.save(client);
        auditService.log("UPDATE_CLIENT", "CLIENT", id.toString(), "Updated client " + saved.getCompanyName());
        return ApiResponse.ok("Client updated", toDto(saved, Map.of()));
    }

    @PostMapping("/{id}/contacts")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','CLIENT')")
    @Transactional
    public ApiResponse<ClientContact> addContact(@PathVariable UUID id, @Valid @RequestBody ContactRequest request) {
        Client client = clientRepository.findById(id)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
        enforceClientAccess(client);

        ClientContact c = new ClientContact();
        c.setClientId(id);
        c.setName(request.getName().trim());
        c.setRole(request.getRole());
        c.setEmail(request.getEmail());
        c.setPhone(request.getPhone());
        c.setPrimary(Boolean.TRUE.equals(request.getPrimary()));
        c.setCreatedAt(Instant.now());
        return ApiResponse.ok("Contact added", contactRepository.save(c));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        Client client = clientRepository.findById(id)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
        client.setStatus("INACTIVE");
        client.setDeletedAt(Instant.now());
        clientRepository.save(client);
        auditService.log("DELETE_CLIENT", "CLIENT", id.toString(), "Archived client " + client.getCompanyName());
        return ApiResponse.ok("Client archived", null);
    }

    private void enforceClientAccess(Client client) {
        if (SecurityUtils.isSuperAdmin()) {
            return;
        }
        if (SecurityUtils.isClient()) {
            if (!SecurityUtils.currentUserId().equals(client.getUserId())) {
                throw new AccessDeniedException("Cross-client access denied");
            }
            return;
        }
        Employee mgr = employeeRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
        if (mgr == null || !mgr.getId().equals(client.getAccountManagerId())) {
            throw new AccessDeniedException("You do not manage this client");
        }
    }

    private ClientDto toDto(Client c, Map<UUID, Employee> empMap) {
        Employee mgr = null;
        if (c.getAccountManagerId() != null) {
            mgr = empMap.getOrDefault(c.getAccountManagerId(),
                    employeeRepository.findById(c.getAccountManagerId()).orElse(null));
        }
        List<ClientContact> contacts = contactRepository.findAllByClientIdOrderByPrimaryDescCreatedAtAsc(c.getId());
        return ClientDto.builder()
                .id(c.getId())
                .userId(c.getUserId())
                .companyName(c.getCompanyName())
                .clientName(c.getClientName())
                .clientWork(c.getClientWork())
                .serviceType(c.getServiceType())
                .agreedAmount(c.getAgreedAmount())
                .industry(c.getIndustry())
                .email(c.getEmail())
                .phone(c.getPhone())
                .website(c.getWebsite())
                .address(c.getAddress())
                .accountManagerId(c.getAccountManagerId())
                .accountManagerName(mgr != null ? mgr.getFullName() : null)
                .accountManagerEmail(mgr != null ? mgr.getEmail() : null)
                .requirements(c.getRequirements())
                .status(c.getStatus())
                .contacts(contacts)
                .createdAt(c.getCreatedAt())
                .build();
    }

    @Data
    public static class ClientRequest {
        private UUID userId;
        @NotBlank
        private String companyName;
        private String clientName;
        private String clientWork;
        private String serviceType;
        private BigDecimal agreedAmount;
        private String industry;
        @NotBlank @Email
        private String email;
        private String phone;
        private String website;
        private String address;
        private UUID accountManagerId;
        private String requirements;
        private String status = "ACTIVE";
        private Boolean createPortalUser = false;
        private String contactName;
        private String initialPassword;
    }

    @Data
    public static class ContactRequest {
        @NotBlank
        private String name;
        private String role;
        private String email;
        private String phone;
        private Boolean primary = false;
    }

    @Data
    @Builder
    public static class ClientDto {
        private UUID id;
        private UUID userId;
        private String companyName;
        private String clientName;
        private String clientWork;
        private String serviceType;
        private BigDecimal agreedAmount;
        private String industry;
        private String email;
        private String phone;
        private String website;
        private String address;
        private UUID accountManagerId;
        private String accountManagerName;
        private String accountManagerEmail;
        private String requirements;
        private String status;
        private List<ClientContact> contacts;
        private Instant createdAt;
    }
}

