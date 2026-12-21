package com.kygon.finance;

import com.kygon.common.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance")
@RequiredArgsConstructor
public class FinanceController {

    private final FinanceService financeService;

    @GetMapping("/summary")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<FinanceService.FinanceSummaryDto> summary() {
        return ApiResponse.ok(financeService.summary());
    }

    @GetMapping("/clients-summary")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<List<FinanceService.ClientFinancialOverviewRow>> clientPortfolioSummary() {
        return ApiResponse.ok(financeService.getClientPortfolioOverview());
    }

    @GetMapping("/invoices")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','CLIENT')")
    public ApiResponse<List<FinanceService.InvoiceDto>> listInvoices(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID clientId) {
        return ApiResponse.ok(financeService.listInvoices(status, clientId));
    }

    @GetMapping("/invoices/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','CLIENT')")
    public ApiResponse<FinanceService.InvoiceDetailDto> getInvoice(@PathVariable UUID id) {
        return ApiResponse.ok(financeService.getInvoice(id));
    }

    @PostMapping("/invoices")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<FinanceService.InvoiceDetailDto> createInvoice(@Valid @RequestBody FinanceService.InvoiceRequest request) {
        return ApiResponse.ok("Invoice created", financeService.createInvoice(request));
    }

    @PutMapping("/invoices/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<FinanceService.InvoiceDetailDto> updateInvoice(@PathVariable UUID id,
                                                                      @Valid @RequestBody FinanceService.InvoiceRequest request) {
        return ApiResponse.ok("Invoice updated", financeService.updateInvoice(id, request));
    }

    @PostMapping("/invoices/{id}/payments")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<Payment> recordPayment(@PathVariable UUID id,
                                              @Valid @RequestBody FinanceService.PaymentRequest request) {
        return ApiResponse.ok("Payment recorded", financeService.recordPayment(id, request));
    }

    @GetMapping("/payments")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','CLIENT')")
    public ApiResponse<List<FinanceService.PaymentDto>> listPayments() {
        return ApiResponse.ok(financeService.listPayments());
    }

    @GetMapping("/expenses")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ApiResponse<List<FinanceService.ExpenseDto>> listExpenses(
            @RequestParam(required = false) UUID clientId,
            @RequestParam(required = false) UUID projectId,
            @RequestParam(required = false) UUID departmentId) {
        return ApiResponse.ok(financeService.listExpenses(clientId, projectId, departmentId));
    }

    @PostMapping("/expenses")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<Expense> createExpense(@Valid @RequestBody FinanceService.ExpenseRequest request) {
        return ApiResponse.ok("Expense recorded", financeService.createExpense(request));
    }
}

