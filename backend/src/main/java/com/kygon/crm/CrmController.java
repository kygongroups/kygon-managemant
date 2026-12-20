package com.kygon.crm;

import com.kygon.audit.AuditService;
import com.kygon.client.Client;
import com.kygon.client.ClientContact;
import com.kygon.client.ClientContactRepository;
import com.kygon.client.ClientRepository;
import com.kygon.common.ApiResponse;
import com.kygon.employee.Employee;
import com.kygon.employee.EmployeeRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.security.SecurityUtils;
import com.kygon.user.User;
import com.kygon.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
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
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/crm")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
@RequiredArgsConstructor
public class CrmController {

    private static final Set<String> VALID_STAGES = Set.of(
            "NEW", "CONTACTED", "DISCUSSION", "PROPOSAL_SENT", "NEGOTIATION", "WON", "LOST"
    );

    private final LeadRepository leadRepository;
    private final LeadActivityRepository activityRepository;
    private final ProposalRepository proposalRepository;
    private final ClientRepository clientRepository;
    private final ClientContactRepository clientContactRepository;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @GetMapping("/leads")
    @Transactional(readOnly = true)
    public ApiResponse<List<LeadDto>> listLeads(@RequestParam(required = false) String stage) {
        Map<UUID, String> empNames = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, Employee::getFullName));

        List<Lead> leads = leadRepository.findAllByOrderByCreatedAtDesc();
        if (stage != null && !stage.isBlank()) {
            String normalized = stage.trim().toUpperCase();
            leads = leads.stream().filter(l -> normalized.equals(l.getStage())).toList();
        }
        return ApiResponse.ok(leads.stream().map(l -> toLeadDto(l, empNames)).toList());
    }

    @PostMapping("/leads")
    @Transactional
    public ApiResponse<LeadDto> createLead(@Valid @RequestBody LeadRequest request) {
        String stage = validateStage(request.getStage() != null ? request.getStage() : "NEW");
        Lead lead = new Lead();
        applyLeadFields(lead, request, stage);
        Lead saved = leadRepository.save(lead);
        auditService.log("CREATE_LEAD", "LEAD", saved.getId().toString(), "Created lead " + saved.getTitle());
        return ApiResponse.ok("Lead created", toLeadDto(saved, Map.of()));
    }

    @PutMapping("/leads/{id}")
    @Transactional
    public ApiResponse<LeadDto> updateLead(@PathVariable UUID id, @Valid @RequestBody LeadRequest request) {
        Lead lead = leadRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        String stage = validateStage(request.getStage() != null ? request.getStage() : lead.getStage());
        applyLeadFields(lead, request, stage);
        Lead saved = leadRepository.save(lead);
        auditService.log("UPDATE_LEAD", "LEAD", id.toString(), "Updated lead " + saved.getTitle());
        return ApiResponse.ok("Lead updated", toLeadDto(saved, Map.of()));
    }

    @PatchMapping("/leads/{id}/stage")
    @Transactional
    public ApiResponse<LeadDto> updateStage(@PathVariable UUID id, @RequestParam String stage) {
        Lead lead = leadRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        String normalized = validateStage(stage);
        String oldStage = lead.getStage();
        lead.setStage(normalized);
        Lead saved = leadRepository.save(lead);

        LeadActivity activity = new LeadActivity();
        activity.setLeadId(id);
        activity.setActivityType("STAGE_CHANGE");
        activity.setSummary("Stage moved from " + oldStage + " to " + normalized);
        activity.setLoggedById(SecurityUtils.currentUserId());
        activity.setActivityDate(Instant.now());
        activityRepository.save(activity);

        auditService.log("UPDATE_LEAD_STAGE", "LEAD", id.toString(), "Lead moved to " + normalized);
        return ApiResponse.ok("Lead stage updated", toLeadDto(saved, Map.of()));
    }

    @PostMapping("/leads/{id}/convert")
    @Transactional
    public ApiResponse<Client> convertLead(@PathVariable UUID id) {
        Lead lead = leadRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        if (lead.getConvertedClientId() != null) {
            throw new BusinessException("Lead has already been converted to a client");
        }

        Client client = new Client();
        client.setCompanyName(lead.getCompanyName());
        client.setEmail(lead.getContactEmail() != null && !lead.getContactEmail().isBlank()
                ? lead.getContactEmail().trim().toLowerCase()
                : "contact@" + lead.getCompanyName().toLowerCase().replaceAll("[^a-z0-9]", "") + ".com");
        client.setPhone(lead.getContactPhone());
        client.setAccountManagerId(lead.getAssignedToId());
        client.setRequirements(lead.getNotes());
        client.setStatus("ACTIVE");
        Client savedClient = clientRepository.save(client);

        ClientContact contact = new ClientContact();
        contact.setClientId(savedClient.getId());
        contact.setName(lead.getContactName());
        contact.setEmail(lead.getContactEmail());
        contact.setPhone(lead.getContactPhone());
        contact.setRole("Primary Contact");
        contact.setPrimary(true);
        clientContactRepository.save(contact);

        lead.setStage("WON");
        lead.setConvertedClientId(savedClient.getId());
        leadRepository.save(lead);

        LeadActivity activity = new LeadActivity();
        activity.setLeadId(id);
        activity.setActivityType("CONVERSION");
        activity.setSummary("Converted lead into client " + savedClient.getCompanyName());
        activity.setLoggedById(SecurityUtils.currentUserId());
        activity.setActivityDate(Instant.now());
        activityRepository.save(activity);

        auditService.log("CONVERT_LEAD", "LEAD", id.toString(), "Converted lead to client " + savedClient.getId());
        return ApiResponse.ok("Lead converted to client", savedClient);
    }

    @DeleteMapping("/leads/{id}")
    @Transactional
    public ApiResponse<Void> deleteLead(@PathVariable UUID id) {
        Lead lead = leadRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        leadRepository.delete(lead);
        auditService.log("DELETE_LEAD", "LEAD", id.toString(), "Deleted lead " + lead.getTitle());
        return ApiResponse.ok("Lead deleted", null);
    }

    @GetMapping("/leads/{id}/activities")
    @Transactional(readOnly = true)
    public ApiResponse<List<LeadActivityDto>> listActivities(@PathVariable UUID id) {
        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));
        List<LeadActivityDto> result = activityRepository.findAllByLeadIdOrderByActivityDateDesc(id).stream()
                .map(a -> LeadActivityDto.builder()
                        .id(a.getId())
                        .leadId(a.getLeadId())
                        .activityType(a.getActivityType())
                        .summary(a.getSummary())
                        .loggedById(a.getLoggedById())
                        .loggedByName(a.getLoggedById() != null ? userNames.get(a.getLoggedById()) : "System")
                        .activityDate(a.getActivityDate())
                        .build())
                .toList();
        return ApiResponse.ok(result);
    }

    @PostMapping("/leads/{id}/activities")
    @Transactional
    public ApiResponse<LeadActivity> addActivity(@PathVariable UUID id, @Valid @RequestBody ActivityRequest request) {
        leadRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Lead not found"));
        LeadActivity activity = new LeadActivity();
        activity.setLeadId(id);
        activity.setActivityType(request.getActivityType().trim().toUpperCase());
        activity.setSummary(request.getSummary().trim());
        activity.setLoggedById(SecurityUtils.currentUserId());
        activity.setActivityDate(Instant.now());
        return ApiResponse.ok("Follow-up logged", activityRepository.save(activity));
    }

    @GetMapping("/proposals")
    @Transactional(readOnly = true)
    public ApiResponse<List<ProposalDto>> listProposals() {
        Map<UUID, String> leadTitles = leadRepository.findAll().stream()
                .collect(Collectors.toMap(Lead::getId, Lead::getTitle));
        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));

        List<ProposalDto> dtos = proposalRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(p -> ProposalDto.builder()
                        .id(p.getId())
                        .leadId(p.getLeadId())
                        .leadTitle(p.getLeadId() != null ? leadTitles.get(p.getLeadId()) : null)
                        .clientId(p.getClientId())
                        .clientName(p.getClientId() != null ? clientNames.get(p.getClientId()) : null)
                        .title(p.getTitle())
                        .amount(p.getAmount())
                        .status(p.getStatus())
                        .validUntil(p.getValidUntil())
                        .summary(p.getSummary())
                        .createdAt(p.getCreatedAt())
                        .build())
                .toList();
        return ApiResponse.ok(dtos);
    }

    @PostMapping("/proposals")
    @Transactional
    public ApiResponse<Proposal> createProposal(@Valid @RequestBody ProposalRequest request) {
        Proposal p = new Proposal();
        p.setLeadId(request.getLeadId());
        p.setClientId(request.getClientId());
        p.setTitle(request.getTitle().trim());
        p.setAmount(request.getAmount());
        p.setStatus(request.getStatus() != null ? request.getStatus().toUpperCase() : "DRAFT");
        p.setValidUntil(request.getValidUntil());
        p.setSummary(request.getSummary());
        Proposal saved = proposalRepository.save(p);
        auditService.log("CREATE_PROPOSAL", "PROPOSAL", saved.getId().toString(), "Created proposal " + saved.getTitle());
        return ApiResponse.ok("Proposal created", saved);
    }

    @PatchMapping("/proposals/{id}/status")
    @Transactional
    public ApiResponse<Proposal> updateProposalStatus(@PathVariable UUID id, @RequestParam String status) {
        Proposal p = proposalRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Proposal not found"));
        p.setStatus(status.trim().toUpperCase());
        return ApiResponse.ok("Proposal status updated", proposalRepository.save(p));
    }

    private String validateStage(String stage) {
        String normalized = stage.trim().toUpperCase();
        if (!VALID_STAGES.contains(normalized)) {
            throw new BusinessException("Invalid lead stage: " + stage);
        }
        return normalized;
    }

    private void applyLeadFields(Lead lead, LeadRequest request, String stage) {
        lead.setTitle(request.getTitle().trim());
        lead.setCompanyName(request.getCompanyName().trim());
        lead.setContactName(request.getContactName().trim());
        lead.setContactEmail(request.getContactEmail());
        lead.setContactPhone(request.getContactPhone());
        lead.setStage(stage);
        lead.setEstimatedValue(request.getEstimatedValue());
        lead.setSource(request.getSource());
        lead.setAssignedToId(request.getAssignedToId());
        lead.setNotes(request.getNotes());
        lead.setNextFollowUp(request.getNextFollowUp());
    }

    private LeadDto toLeadDto(Lead l, Map<UUID, String> empNames) {
        String assignedName = null;
        if (l.getAssignedToId() != null) {
            assignedName = empNames.getOrDefault(l.getAssignedToId(),
                    employeeRepository.findById(l.getAssignedToId()).map(Employee::getFullName).orElse(null));
        }
        return LeadDto.builder()
                .id(l.getId())
                .title(l.getTitle())
                .companyName(l.getCompanyName())
                .contactName(l.getContactName())
                .contactEmail(l.getContactEmail())
                .contactPhone(l.getContactPhone())
                .stage(l.getStage())
                .estimatedValue(l.getEstimatedValue())
                .source(l.getSource())
                .assignedToId(l.getAssignedToId())
                .assignedToName(assignedName)
                .convertedClientId(l.getConvertedClientId())
                .notes(l.getNotes())
                .nextFollowUp(l.getNextFollowUp())
                .createdAt(l.getCreatedAt())
                .build();
    }

    @Data
    public static class LeadRequest {
        @NotBlank
        private String title;
        @NotBlank
        private String companyName;
        @NotBlank
        private String contactName;
        private String contactEmail;
        private String contactPhone;
        private String stage;
        private BigDecimal estimatedValue;
        private String source;
        private UUID assignedToId;
        private String notes;
        private LocalDate nextFollowUp;
    }

    @Data
    public static class ActivityRequest {
        @NotBlank
        private String activityType;
        @NotBlank
        private String summary;
    }

    @Data
    public static class ProposalRequest {
        private UUID leadId;
        private UUID clientId;
        @NotBlank
        private String title;
        @NotNull
        private BigDecimal amount;
        private String status = "DRAFT";
        private LocalDate validUntil;
        private String summary;
    }

    @Data
    @Builder
    public static class LeadDto {
        private UUID id;
        private String title;
        private String companyName;
        private String contactName;
        private String contactEmail;
        private String contactPhone;
        private String stage;
        private BigDecimal estimatedValue;
        private String source;
        private UUID assignedToId;
        private String assignedToName;
        private UUID convertedClientId;
        private String notes;
        private LocalDate nextFollowUp;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class LeadActivityDto {
        private UUID id;
        private UUID leadId;
        private String activityType;
        private String summary;
        private UUID loggedById;
        private String loggedByName;
        private Instant activityDate;
    }

    @Data
    @Builder
    public static class ProposalDto {
        private UUID id;
        private UUID leadId;
        private String leadTitle;
        private UUID clientId;
        private String clientName;
        private String title;
        private BigDecimal amount;
        private String status;
        private LocalDate validUntil;
        private String summary;
        private Instant createdAt;
    }
}
