package com.kygon.client;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.finance.FinanceService;
import com.kygon.notification.NotificationService;
import com.kygon.security.SecurityUtils;
import com.kygon.user.Role;
import com.kygon.user.RoleRepository;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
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
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.math.RoundingMode;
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
    private final FinanceService financeService;

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE','CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<List<ClientDto>> list(@RequestParam(required = false) String search) {
        boolean includeAmounts = SecurityUtils.isSuperAdmin() || SecurityUtils.isClient();
        Map<UUID, Employee> empMap = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        Map<UUID, FinanceService.ClientFinancialMetrics> metricsMap = includeAmounts
                ? financeService.computeMetricsForAllClients()
                : Map.of();

        List<Client> clients;
        if (SecurityUtils.isClient()) {
            Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Client profile not found"));
            clients = List.of(self);
        } else if (SecurityUtils.isSuperAdmin()) {
            clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        } else if (SecurityUtils.isManager()) {
            clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                    .filter(Client::isVisibleToManager)
                    .toList();
        } else {
            clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc().stream()
                    .filter(Client::isVisibleToEmployee)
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

        return ApiResponse.ok(clients.stream()
                .map(c -> toDto(c, empMap, metricsMap.get(c.getId()), includeAmounts))
                .toList());
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<ClientDto> me() {
        Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Client profile not found"));
        FinanceService.ClientFinancialMetrics metrics = financeService.getClientFinancialDetails(self.getId()).getMetrics();
        return ApiResponse.ok(toDto(self, Map.of(), metrics, true));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE','CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<ClientDto> getById(@PathVariable UUID id) {
        Client client = clientRepository.findById(id)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
        enforceClientAccess(client);
        boolean includeAmounts = SecurityUtils.isSuperAdmin() || SecurityUtils.isClient();
        FinanceService.ClientFinancialMetrics metrics = includeAmounts
                ? financeService.getClientFinancialDetails(id).getMetrics()
                : null;
        return ApiResponse.ok(toDto(client, Map.of(), metrics, includeAmounts));
    }

    @GetMapping("/{id}/financials")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','CLIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<FinanceService.ClientFinancialDetailDto> getFinancials(@PathVariable UUID id) {
        Client client = clientRepository.findById(id)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
        enforceClientAccess(client);
        return ApiResponse.ok(financeService.getClientFinancialDetails(id));
    }

    @PostMapping("/{id}/payments")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<FinanceService.PaymentDto> recordPayment(
            @PathVariable UUID id,
            @Valid @RequestBody FinanceService.ClientPaymentRequest request) {
        return ApiResponse.ok("Client payment recorded", financeService.recordClientPayment(id, request));
    }

    @DeleteMapping("/{id}/payments/{paymentId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<Void> deletePayment(@PathVariable UUID id, @PathVariable UUID paymentId) {
        financeService.deleteClientPayment(id, paymentId);
        return ApiResponse.ok("Payment deleted", null);
    }

    @PostMapping("/{id}/expenses")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<FinanceService.ExpenseDto> recordExpense(
            @PathVariable UUID id,
            @Valid @RequestBody FinanceService.ClientExpenseRequest request) {
        return ApiResponse.ok("Project expense recorded", financeService.createClientExpense(id, request));
    }

    @DeleteMapping("/{id}/expenses/{expenseId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<Void> deleteExpense(@PathVariable UUID id, @PathVariable UUID expenseId) {
        financeService.deleteClientExpense(id, expenseId);
        return ApiResponse.ok("Expense deleted", null);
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
        if (SecurityUtils.isSuperAdmin()) {
            applyBillingPlan(client, request);
            client.setVisibleToManager(Boolean.TRUE.equals(request.getVisibleToManager()));
            client.setVisibleToEmployee(Boolean.TRUE.equals(request.getVisibleToEmployee()));
        } else {
            client.setVisibleToManager(true);
        }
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
        boolean includeAmounts = SecurityUtils.isSuperAdmin();
        FinanceService.ClientFinancialMetrics metrics = includeAmounts
                ? financeService.getClientFinancialDetails(saved.getId()).getMetrics()
                : null;
        return ApiResponse.ok("Client registered", toDto(saved, Map.of(), metrics, includeAmounts));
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
            if (SecurityUtils.isSuperAdmin()) {
                applyBillingPlan(client, request);
                if (request.getVisibleToManager() != null) {
                    client.setVisibleToManager(request.getVisibleToManager());
                }
                if (request.getVisibleToEmployee() != null) {
                    client.setVisibleToEmployee(request.getVisibleToEmployee());
                }
            }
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
        boolean includeAmounts = SecurityUtils.isSuperAdmin() || SecurityUtils.isClient();
        FinanceService.ClientFinancialMetrics metrics = includeAmounts
                ? financeService.getClientFinancialDetails(saved.getId()).getMetrics()
                : null;
        return ApiResponse.ok("Client updated", toDto(saved, Map.of(), metrics, includeAmounts));
    }

    @PatchMapping("/{id}/visibility")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<ClientDto> updateVisibility(@PathVariable UUID id, @RequestBody VisibilityRequest request) {
        Client client = clientRepository.findById(id)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));
        if (request.getVisibleToManager() != null) {
            client.setVisibleToManager(request.getVisibleToManager());
        }
        if (request.getVisibleToEmployee() != null) {
            client.setVisibleToEmployee(request.getVisibleToEmployee());
        }
        Client saved = clientRepository.save(client);
        auditService.log("UPDATE_CLIENT_VISIBILITY", "CLIENT", id.toString(),
                "Updated visibility for " + saved.getCompanyName()
                        + " manager=" + saved.isVisibleToManager()
                        + " employee=" + saved.isVisibleToEmployee());
        FinanceService.ClientFinancialMetrics metrics = financeService.getClientFinancialDetails(saved.getId()).getMetrics();
        return ApiResponse.ok("Client visibility updated", toDto(saved, Map.of(), metrics, true));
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
        if (SecurityUtils.isManager()) {
            if (!client.isVisibleToManager()) {
                throw new AccessDeniedException("This client is not shared with managers");
            }
            return;
        }
        if (!client.isVisibleToEmployee()) {
            throw new AccessDeniedException("This client is not shared with employees");
        }
    }

    private ClientDto toDto(Client c, Map<UUID, Employee> empMap, FinanceService.ClientFinancialMetrics metrics, boolean includeAmounts) {
        Employee mgr = null;
        if (c.getAccountManagerId() != null) {
            mgr = empMap.getOrDefault(c.getAccountManagerId(),
                    employeeRepository.findById(c.getAccountManagerId()).orElse(null));
        }
        List<ClientContact> contacts = contactRepository.findAllByClientIdOrderByPrimaryDescCreatedAtAsc(c.getId());
        BigDecimal zero = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return ClientDto.builder()
                .id(c.getId())
                .userId(c.getUserId())
                .companyName(c.getCompanyName())
                .clientName(c.getClientName())
                .clientWork(c.getClientWork())
                .serviceType(c.getServiceType())
                .billingType(includeAmounts ? normalizeBillingType(c.getBillingType()) : null)
                .monthlyAmount(includeAmounts && c.getMonthlyAmount() != null ? c.getMonthlyAmount().setScale(2, RoundingMode.HALF_UP) : null)
                .agreedAmount(includeAmounts && c.getAgreedAmount() != null ? c.getAgreedAmount().setScale(2, RoundingMode.HALF_UP) : null)
                .currentMonthReceived(includeAmounts ? (metrics != null ? metrics.getCurrentMonthReceived() : zero) : null)
                .amountReceived(includeAmounts ? (metrics != null ? metrics.getAmountReceived() : zero) : null)
                .remainingBalance(includeAmounts ? (metrics != null ? metrics.getRemainingBalance() : zero) : null)
                .totalProjectCost(includeAmounts ? (metrics != null ? metrics.getTotalProjectCost() : zero) : null)
                .expectedProfit(includeAmounts ? (metrics != null ? metrics.getExpectedProfit() : zero) : null)
                .realizedCashPosition(includeAmounts ? (metrics != null ? metrics.getRealizedCashPosition() : zero) : null)
                .paymentCount(includeAmounts && metrics != null ? metrics.getPaymentCount() : 0)
                .expenseCount(includeAmounts && metrics != null ? metrics.getExpenseCount() : 0)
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
                .visibleToManager(c.isVisibleToManager())
                .visibleToEmployee(c.isVisibleToEmployee())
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
        private String billingType = "ONE_TIME";
        @DecimalMin("0.00")
        private BigDecimal monthlyAmount;
        @DecimalMin("0.00")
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
        private Boolean visibleToManager;
        private Boolean visibleToEmployee;
        private Boolean createPortalUser = false;
        private String contactName;
        private String initialPassword;
    }

    @Data
    public static class VisibilityRequest {
        private Boolean visibleToManager;
        private Boolean visibleToEmployee;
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
        private String billingType;
        private BigDecimal monthlyAmount;
        private BigDecimal agreedAmount;
        private BigDecimal currentMonthReceived;
        private BigDecimal amountReceived;
        private BigDecimal remainingBalance;
        private BigDecimal totalProjectCost;
        private BigDecimal expectedProfit;
        private BigDecimal realizedCashPosition;
        private int paymentCount;
        private int expenseCount;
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
        private boolean visibleToManager;
        private boolean visibleToEmployee;
        private List<ClientContact> contacts;
        private Instant createdAt;
    }

    private void applyBillingPlan(Client client, ClientRequest request) {
        String billingType = normalizeBillingType(request.getBillingType());
        client.setBillingType(billingType);
        if ("MONTHLY".equals(billingType)) {
            BigDecimal fee = request.getMonthlyAmount() != null ? request.getMonthlyAmount() : request.getAgreedAmount();
            client.setMonthlyAmount(fee);
            client.setAgreedAmount(null);
        } else {
            client.setAgreedAmount(request.getAgreedAmount());
            client.setMonthlyAmount(null);
        }
    }

    private String normalizeBillingType(String billingType) {
        return "MONTHLY".equalsIgnoreCase(billingType != null ? billingType.trim() : null)
                ? "MONTHLY"
                : "ONE_TIME";
    }
}
