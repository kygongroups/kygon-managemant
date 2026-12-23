package com.kygon.employee;

import com.kygon.common.ApiResponse;
import com.kygon.common.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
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
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/employees")
@RequiredArgsConstructor
public class EmployeeController {

    private final EmployeeService employeeService;

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<PageResponse<EmployeeService.EmployeeDto>> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID departmentId,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return ApiResponse.ok(employeeService.list(search, departmentId, status, page, size, sortBy, sortDir));
    }

    @GetMapping("/all")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<List<EmployeeService.EmployeeSummaryDto>> listAllCompact() {
        return ApiResponse.ok(employeeService.listAllCompact());
    }

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<EmployeeService.EmployeeDto> me() {
        return ApiResponse.ok(employeeService.getMyProfile());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<EmployeeService.EmployeeDto> getById(@PathVariable UUID id) {
        return ApiResponse.ok(employeeService.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<EmployeeService.EmployeeDto> create(@Valid @RequestBody EmployeeService.EmployeeRequest request) {
        return ApiResponse.ok("Employee created", employeeService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<EmployeeService.EmployeeDto> update(@PathVariable UUID id,
                                                           @Valid @RequestBody EmployeeService.EmployeeRequest request) {
        return ApiResponse.ok("Employee updated", employeeService.update(id, request));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<EmployeeService.EmployeeDto> updateStatus(@PathVariable UUID id, @RequestParam String status) {
        return ApiResponse.ok("Employee status updated", employeeService.updateStatus(id, status));
    }

    @GetMapping("/{id}/payouts")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<EmployeeService.EmployeePayoutOverviewDto> listPayouts(@PathVariable UUID id) {
        return ApiResponse.ok(employeeService.getEmployeePayouts(id));
    }

    @PostMapping("/{id}/payouts")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<EmployeeService.EmployeePayoutDto> addPayout(
            @PathVariable UUID id,
            @Valid @RequestBody EmployeeService.EmployeePayoutRequest request) {
        return ApiResponse.ok("Employee payout added", employeeService.addEmployeePayout(id, request));
    }

    @PutMapping("/{id}/payouts/{payoutId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<EmployeeService.EmployeePayoutDto> updatePayout(
            @PathVariable UUID id,
            @PathVariable UUID payoutId,
            @Valid @RequestBody EmployeeService.EmployeePayoutRequest request) {
        return ApiResponse.ok("Employee payout updated", employeeService.updateEmployeePayout(id, payoutId, request));
    }

    @PatchMapping("/{id}/payouts/{payoutId}/send")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<EmployeeService.EmployeePayoutDto> sendPayout(
            @PathVariable UUID id,
            @PathVariable UUID payoutId,
            @RequestBody(required = false) EmployeeService.SendPayoutRequest request) {
        return ApiResponse.ok("Payment marked as sent", employeeService.sendEmployeePayout(id, payoutId, request));
    }

    @PostMapping("/{id}/payouts/send-pending")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<EmployeeService.EmployeePayoutOverviewDto> sendAllPending(
            @PathVariable UUID id,
            @RequestBody(required = false) EmployeeService.SendPayoutRequest request) {
        return ApiResponse.ok("Pending payouts marked as sent", employeeService.sendAllPendingPayouts(id, request));
    }

    @DeleteMapping("/{id}/payouts/{payoutId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<Void> deletePayout(@PathVariable UUID id, @PathVariable UUID payoutId) {
        employeeService.deleteEmployeePayout(id, payoutId);
        return ApiResponse.ok("Payout removed", null);
    }

    @PostMapping("/{id}/photo")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<EmployeeService.EmployeeDto> uploadPhoto(@PathVariable UUID id,
                                                                @RequestParam("file") MultipartFile file) {
        return ApiResponse.ok("Profile photo uploaded", employeeService.uploadPhoto(id, file));
    }

    @GetMapping("/{id}/photo")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ResponseEntity<Resource> getPhoto(@PathVariable UUID id) {
        Resource resource = employeeService.loadPhoto(id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(resource);
    }

    @GetMapping("/{id}/documents")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<List<EmployeeDocument>> listDocuments(@PathVariable UUID id) {
        return ApiResponse.ok(employeeService.listDocuments(id));
    }

    @PostMapping("/{id}/documents")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ApiResponse<EmployeeDocument> uploadDocument(@PathVariable UUID id,
                                                        @RequestParam(required = false) String title,
                                                        @RequestParam("file") MultipartFile file) {
        return ApiResponse.ok("Document uploaded", employeeService.uploadDocument(id, title, file));
    }

    @GetMapping("/{id}/documents/{docId}/download")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER','EMPLOYEE')")
    public ResponseEntity<Resource> downloadDocument(@PathVariable UUID id, @PathVariable UUID docId) {
        var download = employeeService.loadDocument(id, docId);
        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (download.document().getContentType() != null) {
            try {
                mediaType = MediaType.parseMediaType(download.document().getContentType());
            } catch (Exception ignored) {
            }
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + download.document().getFileName() + "\"")
                .body(download.resource());
    }
}

