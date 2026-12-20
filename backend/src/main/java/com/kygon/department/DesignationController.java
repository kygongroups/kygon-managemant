package com.kygon.department;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/designations")
@RequiredArgsConstructor
public class DesignationController {

    private final DesignationRepository designationRepository;
    private final AuditService auditService;

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<List<Designation>> list() {
        return ApiResponse.ok(designationRepository.findAll(Sort.by("title").ascending()));
    }

    @PostMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Designation> create(@Valid @RequestBody DesignationRequest request) {
        String title = request.getTitle().trim();
        boolean exists = designationRepository.findAll().stream()
                .anyMatch(d -> d.getTitle().equalsIgnoreCase(title));
        if (exists) {
            throw new BusinessException("Designation title already exists");
        }
        Designation d = new Designation();
        d.setTitle(title);
        d.setLevel(request.getLevel());
        d.setDescription(request.getDescription());
        Designation saved = designationRepository.save(d);
        auditService.log("CREATE_DESIGNATION", "DESIGNATION", saved.getId().toString(), "Created designation " + saved.getTitle());
        return ApiResponse.ok("Designation created", saved);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Designation> update(@PathVariable UUID id, @Valid @RequestBody DesignationRequest request) {
        Designation d = designationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Designation not found"));
        d.setTitle(request.getTitle().trim());
        d.setLevel(request.getLevel());
        d.setDescription(request.getDescription());
        Designation saved = designationRepository.save(d);
        auditService.log("UPDATE_DESIGNATION", "DESIGNATION", id.toString(), "Updated designation " + saved.getTitle());
        return ApiResponse.ok("Designation updated", saved);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        Designation d = designationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Designation not found"));
        designationRepository.delete(d);
        auditService.log("DELETE_DESIGNATION", "DESIGNATION", id.toString(), "Deleted designation " + d.getTitle());
        return ApiResponse.ok("Designation deleted", null);
    }

    @Data
    public static class DesignationRequest {
        @NotBlank
        private String title;
        private String level;
        private String description;
    }
}

