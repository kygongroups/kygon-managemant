package com.kygon;

import com.kygon.client.Client;
import com.kygon.client.ClientRepository;
import com.kygon.exception.BusinessException;
import com.kygon.finance.FinanceService;
import com.kygon.finance.Invoice;
import com.kygon.finance.InvoiceItemRepository;
import com.kygon.finance.InvoiceRepository;
import com.kygon.finance.PaymentRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FinanceCalculationTest {

    @Mock private InvoiceRepository invoiceRepository;
    @Mock private InvoiceItemRepository invoiceItemRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private com.kygon.finance.ExpenseRepository expenseRepository;
    @Mock private ClientRepository clientRepository;
    @Mock private com.kygon.project.ProjectRepository projectRepository;
    @Mock private com.kygon.department.DepartmentRepository departmentRepository;
    @Mock private com.kygon.notification.NotificationService notificationService;
    @Mock private com.kygon.audit.AuditService auditService;

    @InjectMocks
    private FinanceService financeService;

    @Test
    void rejectsOverpaymentExceedingOutstandingBalance() {
        UUID invoiceId = UUID.randomUUID();
        Invoice invoice = new Invoice();
        invoice.setId(invoiceId);
        invoice.setInvoiceNumber("INV-2026-999");
        invoice.setTotalAmount(new BigDecimal("1000.0000"));
        invoice.setPaidAmount(new BigDecimal("600.0000"));
        invoice.setOutstandingAmount(new BigDecimal("400.0000"));
        invoice.setDueDate(LocalDate.now().plusDays(15));

        when(invoiceRepository.findById(invoiceId)).thenReturn(Optional.of(invoice));

        FinanceService.PaymentRequest req = new FinanceService.PaymentRequest();
        req.setAmount(new BigDecimal("500.00"));

        assertThatThrownBy(() -> financeService.recordPayment(invoiceId, req))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("exceeds outstanding balance");
    }
}

