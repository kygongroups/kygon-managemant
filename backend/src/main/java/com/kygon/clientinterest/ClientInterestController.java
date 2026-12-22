package com.kygon.clientinterest;

import com.kygon.audit.AuditService;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/client-interests")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
@RequiredArgsConstructor
public class ClientInterestController {

    private static final Set<String> VALID_STATUSES = Set.of(
            "NEW",
            "CONTACTED",
            "INTERESTED",
            "FOLLOW_UP_REQUIRED",
            "CONVERTED",
            "NOT_INTERESTED",
            "ALREADY_WEBSITE_ACTIVE",
            "ALREADY_WEBSITE_INACTIVE",
            "CALL_NOT_ATTENDED"
    );

    private final ClientInterestRepository interestRepository;
    private final ClientInterestNoteRepository noteRepository;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @GetMapping
    @Transactional(readOnly = true)
    public ApiResponse<ClientInterestListResponse> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String serviceCategory,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) LocalDate dateAdded,
            @RequestParam(required = false) LocalDate followUpDate,
            @RequestParam(required = false) UUID assignedManagerId
    ) {
        List<ClientInterest> all = interestRepository.findAllByOrderByDateAddedDescCreatedAtDesc();

        long totalLeads = all.size();
        long contactedLeads = all.stream()
                .filter(i -> !"NEW".equalsIgnoreCase(i.getStatus()))
                .count();
        long pendingFollowUps = all.stream()
                .filter(i -> "FOLLOW_UP_REQUIRED".equalsIgnoreCase(i.getStatus())
                        || (i.getFollowUpDate() != null
                            && !"CONVERTED".equalsIgnoreCase(i.getStatus())
                            && !"NOT_INTERESTED".equalsIgnoreCase(i.getStatus())))
                .count();
        long convertedClients = all.stream()
                .filter(i -> "CONVERTED".equalsIgnoreCase(i.getStatus()))
                .count();

        List<ClientInterest> filtered = all.stream()
                .filter(i -> {
                    if (search != null && !search.isBlank()) {
                        String q = search.trim().toLowerCase();
                        boolean match = i.getClientName().toLowerCase().contains(q)
                                || i.getWorkRequired().toLowerCase().contains(q)
                                || i.getContactNumber().toLowerCase().contains(q);
                        if (!match) return false;
                    }
                    if (serviceCategory != null && !serviceCategory.isBlank()) {
                        if (i.getServiceCategory() == null
                                || !i.getServiceCategory().equalsIgnoreCase(serviceCategory.trim())) {
                            return false;
                        }
                    }
                    if (location != null && !location.isBlank()) {
                        String loc = location.trim().toLowerCase();
                        if (i.getAddress() == null || !i.getAddress().toLowerCase().contains(loc)) {
                            return false;
                        }
                    }
                    if (status != null && !status.isBlank()) {
                        if (!i.getStatus().equalsIgnoreCase(status.trim())) {
                            return false;
                        }
                    }
                    if (dateAdded != null && !dateAdded.equals(i.getDateAdded())) {
                        return false;
                    }
                    if (followUpDate != null && !followUpDate.equals(i.getFollowUpDate())) {
                        return false;
                    }
                    if (assignedManagerId != null && !assignedManagerId.equals(i.getAssignedManagerId())) {
                        return false;
                    }
                    return true;
                })
                .toList();

        Map<UUID, String> empNames = employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, Employee::getFullName));

        List<ClientInterestDto> items = filtered.stream()
                .map(i -> toDto(i, empNames))
                .toList();

        ClientInterestSummary summary = ClientInterestSummary.builder()
                .totalLeads(totalLeads)
                .contactedLeads(contactedLeads)
                .pendingFollowUps(pendingFollowUps)
                .convertedClients(convertedClients)
                .build();

        return ApiResponse.ok(ClientInterestListResponse.builder()
                .items(items)
                .summary(summary)
                .build());
    }

    @PostMapping
    @Transactional
    public ApiResponse<ClientInterestDto> create(@Valid @RequestBody ClientInterestRequest request) {
        String normalizedStatus = normalizeStatus(request.getStatus());
        ClientInterest entity = new ClientInterest();
        applyFields(entity, request, normalizedStatus);
        ClientInterest saved = interestRepository.save(entity);
        auditService.log("CREATE_CLIENT_INTEREST", "CLIENT_INTEREST", saved.getId().toString(),
                "Added client interest for " + saved.getClientName());
        return ApiResponse.ok("Client enquiry added", toDto(saved, loadEmployeeNames()));
    }

    @PutMapping("/{id}")
    @Transactional
    public ApiResponse<ClientInterestDto> update(@PathVariable UUID id,
                                                 @Valid @RequestBody ClientInterestRequest request) {
        ClientInterest entity = interestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Client enquiry not found"));
        String normalizedStatus = normalizeStatus(request.getStatus() != null ? request.getStatus() : entity.getStatus());
        applyFields(entity, request, normalizedStatus);
        ClientInterest saved = interestRepository.save(entity);
        auditService.log("UPDATE_CLIENT_INTEREST", "CLIENT_INTEREST", id.toString(),
                "Updated client interest for " + saved.getClientName());
        return ApiResponse.ok("Client enquiry updated", toDto(saved, loadEmployeeNames()));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ApiResponse<ClientInterestDto> updateStatus(@PathVariable UUID id, @RequestParam String status) {
        ClientInterest entity = interestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Client enquiry not found"));
        entity.setStatus(normalizeStatus(status));
        ClientInterest saved = interestRepository.save(entity);
        auditService.log("UPDATE_CLIENT_INTEREST_STATUS", "CLIENT_INTEREST", id.toString(),
                "Updated status to " + saved.getStatus());
        return ApiResponse.ok("Status updated", toDto(saved, loadEmployeeNames()));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        ClientInterest entity = interestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Client enquiry not found"));
        interestRepository.delete(entity);
        auditService.log("DELETE_CLIENT_INTEREST", "CLIENT_INTEREST", id.toString(),
                "Deleted client interest for " + entity.getClientName());
        return ApiResponse.ok("Client enquiry deleted", null);
    }

    @GetMapping("/{id}/notes")
    @Transactional(readOnly = true)
    public ApiResponse<List<NoteDto>> listNotes(@PathVariable UUID id) {
        if (!interestRepository.existsById(id)) {
            throw new ResourceNotFoundException("Client enquiry not found");
        }
        Map<UUID, String> userNames = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getFullName));
        List<NoteDto> notes = noteRepository.findAllByClientInterestIdOrderByCreatedAtDesc(id).stream()
                .map(n -> NoteDto.builder()
                        .id(n.getId())
                        .clientInterestId(n.getClientInterestId())
                        .note(n.getNote())
                        .followUpDate(n.getFollowUpDate())
                        .loggedByName(n.getLoggedById() != null ? userNames.get(n.getLoggedById()) : null)
                        .createdAt(n.getCreatedAt())
                        .build())
                .toList();
        return ApiResponse.ok(notes);
    }

    @PostMapping("/{id}/notes")
    @Transactional
    public ApiResponse<NoteDto> addNote(@PathVariable UUID id, @Valid @RequestBody NoteRequest request) {
        ClientInterest entity = interestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Client enquiry not found"));

        ClientInterestNote note = new ClientInterestNote();
        note.setClientInterestId(id);
        note.setNote(request.getNote().trim());
        note.setFollowUpDate(request.getFollowUpDate());
        note.setLoggedById(SecurityUtils.currentUserId());
        note.setCreatedAt(Instant.now());
        ClientInterestNote saved = noteRepository.save(note);

        if (request.getFollowUpDate() != null) {
            entity.setFollowUpDate(request.getFollowUpDate());
            interestRepository.save(entity);
        }

        auditService.log("ADD_CLIENT_INTEREST_NOTE", "CLIENT_INTEREST", id.toString(),
                "Added follow-up note for " + entity.getClientName());

        String loggerName = userRepository.findById(SecurityUtils.currentUserId())
                .map(User::getFullName)
                .orElse(null);

        return ApiResponse.ok("Follow-up note added", NoteDto.builder()
                .id(saved.getId())
                .clientInterestId(saved.getClientInterestId())
                .note(saved.getNote())
                .followUpDate(saved.getFollowUpDate())
                .loggedByName(loggerName)
                .createdAt(saved.getCreatedAt())
                .build());
    }

    private void applyFields(ClientInterest entity, ClientInterestRequest req, String normalizedStatus) {
        entity.setClientName(req.getClientName().trim());
        entity.setWorkRequired(req.getWorkRequired().trim());
        entity.setAddress(req.getAddress() != null && !req.getAddress().isBlank() ? req.getAddress().trim() : null);
        entity.setContactNumber(req.getContactNumber().trim());
        entity.setServiceCategory(req.getServiceCategory() != null && !req.getServiceCategory().isBlank()
                ? req.getServiceCategory().trim()
                : null);
        entity.setDateAdded(req.getDateAdded() != null ? req.getDateAdded() : LocalDate.now());
        entity.setFollowUpDate(req.getFollowUpDate());
        entity.setStatus(normalizedStatus);
        entity.setRemarks(req.getRemarks() != null && !req.getRemarks().isBlank() ? req.getRemarks().trim() : null);
        entity.setAssignedManagerId(req.getAssignedManagerId());
    }

    private String normalizeStatus(String status) {
        String s = (status != null && !status.isBlank()) ? status.trim().toUpperCase() : "NEW";
        if (!VALID_STATUSES.contains(s)) {
            throw new BusinessException("Invalid status: " + status);
        }
        return s;
    }

    private Map<UUID, String> loadEmployeeNames() {
        return employeeRepository.findAll().stream()
                .collect(Collectors.toMap(Employee::getId, Employee::getFullName));
    }

    private ClientInterestDto toDto(ClientInterest i, Map<UUID, String> empNames) {
        return ClientInterestDto.builder()
                .id(i.getId())
                .clientName(i.getClientName())
                .workRequired(i.getWorkRequired())
                .address(i.getAddress())
                .contactNumber(i.getContactNumber())
                .serviceCategory(i.getServiceCategory())
                .dateAdded(i.getDateAdded())
                .followUpDate(i.getFollowUpDate())
                .status(i.getStatus())
                .remarks(i.getRemarks())
                .assignedManagerId(i.getAssignedManagerId())
                .assignedManagerName(i.getAssignedManagerId() != null ? empNames.get(i.getAssignedManagerId()) : null)
                .createdAt(i.getCreatedAt())
                .updatedAt(i.getUpdatedAt())
                .build();
    }

    @Data
    public static class ClientInterestRequest {
        @NotBlank
        private String clientName;
        @NotBlank
        private String workRequired;
        private String address;
        @NotBlank
        private String contactNumber;
        private String serviceCategory;
        private LocalDate dateAdded;
        private LocalDate followUpDate;
        private String status = "NEW";
        private String remarks;
        private UUID assignedManagerId;
    }

    @Data
    public static class NoteRequest {
        @NotBlank
        private String note;
        private LocalDate followUpDate;
    }

    @Data
    @Builder
    public static class ClientInterestSummary {
        private long totalLeads;
        private long contactedLeads;
        private long pendingFollowUps;
        private long convertedClients;
    }

    @Data
    @Builder
    public static class ClientInterestListResponse {
        private List<ClientInterestDto> items;
        private ClientInterestSummary summary;
    }

    @Data
    @Builder
    public static class ClientInterestDto {
        private UUID id;
        private String clientName;
        private String workRequired;
        private String address;
        private String contactNumber;
        private String serviceCategory;
        private LocalDate dateAdded;
        private LocalDate followUpDate;
        private String status;
        private String remarks;
        private UUID assignedManagerId;
        private String assignedManagerName;
        private Instant createdAt;
        private Instant updatedAt;
    }

    @Data
    @Builder
    public static class NoteDto {
        private UUID id;
        private UUID clientInterestId;
        private String note;
        private LocalDate followUpDate;
        private String loggedByName;
        private Instant createdAt;
    }
}
