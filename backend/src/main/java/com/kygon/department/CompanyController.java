package com.kygon.department;

import com.kygon.audit.AuditService;
import com.kygon.common.ApiResponse;
import com.kygon.common.FileStorageService;
import com.kygon.exception.ResourceNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/company")
@RequiredArgsConstructor
public class CompanyController {

    private final CompanyRepository companyRepository;
    private final FileStorageService fileStorageService;
    private final AuditService auditService;

    @GetMapping
    public ApiResponse<Company> getCompanyProfile() {
        Company company = companyRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Company profile not configured"));
        return ApiResponse.ok(company);
    }

    @PutMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Company> updateCompanyProfile(@Valid @RequestBody UpdateCompanyRequest request) {
        Company company = companyRepository.findAll().stream().findFirst()
                .orElseGet(Company::new);
        company.setName(request.getName().trim());
        company.setLegalName(request.getLegalName());
        company.setEmail(request.getEmail());
        company.setPhone(request.getPhone());
        company.setWebsite(request.getWebsite());
        company.setAddress(request.getAddress());
        if (request.getLogoUrl() != null) {
            company.setLogoUrl(request.getLogoUrl());
        }
        company.setTaxId(request.getTaxId());
        company.setCurrencyCode(request.getCurrencyCode() != null ? request.getCurrencyCode().toUpperCase() : "INR");
        company.setTimezone(request.getTimezone() != null ? request.getTimezone() : "Asia/Kolkata");
        company.setFiscalYearStartMonth(request.getFiscalYearStartMonth());
        Company saved = companyRepository.save(company);
        auditService.log("UPDATE_COMPANY", "COMPANY", saved.getId().toString(), "Updated company settings");
        return ApiResponse.ok("Company profile updated", saved);
    }

    @PostMapping("/logo")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Transactional
    public ApiResponse<Company> uploadLogo(@RequestParam("file") MultipartFile file) {
        Company company = companyRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Company profile not found"));
        var stored = fileStorageService.store(file, "company");
        company.setLogoUrl(stored.storagePath());
        Company saved = companyRepository.save(company);
        auditService.log("UPLOAD_COMPANY_LOGO", "COMPANY", saved.getId().toString(), "Uploaded company logo");
        return ApiResponse.ok("Company logo uploaded", saved);
    }

    @GetMapping("/logo")
    public ResponseEntity<Resource> downloadLogo() {
        Company company = companyRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Company profile not found"));
        if (company.getLogoUrl() == null || company.getLogoUrl().isBlank() || company.getLogoUrl().startsWith("http")) {
            throw new ResourceNotFoundException("Stored logo file not found");
        }
        Resource resource = fileStorageService.loadAsResource(company.getLogoUrl());
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"kygon-logo\"")
                .body(resource);
    }

    @Data
    public static class UpdateCompanyRequest {
        @NotBlank
        private String name;
        private String legalName;
        private String email;
        private String phone;
        private String website;
        private String address;
        private String logoUrl;
        private String taxId;
        private String currencyCode = "INR";
        private String timezone = "Asia/Kolkata";
        @Min(1) @Max(12)
        private int fiscalYearStartMonth = 1;
    }
}

