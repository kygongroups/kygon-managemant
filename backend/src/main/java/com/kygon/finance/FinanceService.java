package com.kygon.finance;

import com.kygon.audit.AuditService;
import com.kygon.client.Client;
import com.kygon.client.ClientRepository;
import com.kygon.department.Department;
import com.kygon.department.DepartmentRepository;
import com.kygon.exception.BusinessException;
import com.kygon.exception.ResourceNotFoundException;
import com.kygon.notification.NotificationService;
import com.kygon.project.Project;
import com.kygon.project.ProjectRepository;
import com.kygon.security.SecurityUtils;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FinanceService {

    private final InvoiceRepository invoiceRepository;
    private final InvoiceItemRepository invoiceItemRepository;
    private final PaymentRepository paymentRepository;
    private final ExpenseRepository expenseRepository;
    private final ClientRepository clientRepository;
    private final ProjectRepository projectRepository;
    private final DepartmentRepository departmentRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<InvoiceDto> listInvoices(String status, UUID clientId) {
        List<Invoice> invoices;
        if (SecurityUtils.isClient()) {
            Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Client profile not found"));
            if (clientId != null && !clientId.equals(self.getId())) {
                throw new AccessDeniedException("Cross-client invoice access denied");
            }
            invoices = invoiceRepository.findAllByClientIdOrderByInvoiceDateDescCreatedAtDesc(self.getId());
        } else if (SecurityUtils.isSuperAdmin()) {
            invoices = clientId != null
                    ? invoiceRepository.findAllByClientIdOrderByInvoiceDateDescCreatedAtDesc(clientId)
                    : invoiceRepository.findAllByOrderByInvoiceDateDescCreatedAtDesc();
        } else {
            throw new AccessDeniedException("Unauthorized to view invoices");
        }

        if (status != null && !status.isBlank()) {
            String s = status.trim().toUpperCase();
            invoices = invoices.stream().filter(i -> s.equals(i.getPaymentStatus())).toList();
        }

        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));
        Map<UUID, String> projectNames = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, Project::getName));

        return invoices.stream().map(inv -> toInvoiceDto(inv, clientNames, projectNames)).toList();
    }

    @Transactional(readOnly = true)
    public InvoiceDetailDto getInvoice(UUID id) {
        Invoice inv = invoiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));
        enforceInvoiceReadAccess(inv);

        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));
        Map<UUID, String> projectNames = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, Project::getName));

        return InvoiceDetailDto.builder()
                .invoice(toInvoiceDto(inv, clientNames, projectNames))
                .items(invoiceItemRepository.findAllByInvoiceId(id))
                .payments(paymentRepository.findAllByInvoiceIdOrderByPaymentDateDescCreatedAtDesc(id))
                .build();
    }

    @Transactional
    public InvoiceDetailDto createInvoice(@Valid InvoiceRequest request) {
        Client client = clientRepository.findById(request.getClientId())
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));

        String number = (request.getInvoiceNumber() != null && !request.getInvoiceNumber().isBlank())
                ? request.getInvoiceNumber().trim().toUpperCase()
                : generateNextInvoiceNumber();
        if (invoiceRepository.existsByInvoiceNumberIgnoreCase(number)) {
            throw new BusinessException("Invoice number already exists: " + number);
        }

        Invoice inv = new Invoice();
        inv.setInvoiceNumber(number);
        inv.setClientId(client.getId());
        inv.setProjectId(request.getProjectId());
        inv.setInvoiceDate(request.getInvoiceDate());
        inv.setDueDate(request.getDueDate());
        inv.setNotes(request.getNotes());
        inv.setPaidAmount(BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP));

        applyTotalsAndItems(inv, request, true);
        Invoice saved = invoiceRepository.save(inv);

        saveItems(saved.getId(), request.getItems());

        auditService.log("CREATE_INVOICE", "INVOICE", saved.getId().toString(),
                "Created invoice " + saved.getInvoiceNumber() + " total=" + saved.getTotalAmount());
        if (client.getUserId() != null) {
            notificationService.send(client.getUserId(), "INVOICE_CREATED",
                    "New Invoice " + saved.getInvoiceNumber(),
                    "Invoice " + saved.getInvoiceNumber() + " for " + saved.getTotalAmount().setScale(2, RoundingMode.HALF_UP) + " is ready.",
                    "/finance");
        }
        return getInvoice(saved.getId());
    }

    @Transactional
    public InvoiceDetailDto updateInvoice(UUID id, @Valid InvoiceRequest request) {
        Invoice inv = invoiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));
        clientRepository.findById(request.getClientId())
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));

        inv.setClientId(request.getClientId());
        inv.setProjectId(request.getProjectId());
        inv.setInvoiceDate(request.getInvoiceDate());
        inv.setDueDate(request.getDueDate());
        inv.setNotes(request.getNotes());

        applyTotalsAndItems(inv, request, false);
        Invoice saved = invoiceRepository.save(inv);

        invoiceItemRepository.deleteAllByInvoiceId(id);
        saveItems(id, request.getItems());

        auditService.log("UPDATE_INVOICE", "INVOICE", id.toString(), "Updated invoice " + saved.getInvoiceNumber());
        return getInvoice(id);
    }

    @Transactional
    public Payment recordPayment(UUID invoiceId, @Valid PaymentRequest request) {
        Invoice inv = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));

        BigDecimal paymentAmt = request.getAmount().setScale(4, RoundingMode.HALF_UP);
        if (paymentAmt.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("Payment amount must be greater than zero");
        }
        if (paymentAmt.compareTo(inv.getOutstandingAmount()) > 0) {
            throw new BusinessException("Payment exceeds outstanding balance of " + inv.getOutstandingAmount().setScale(2, RoundingMode.HALF_UP));
        }

        String receiptNo = generateNextReceiptNumber();
        Payment payment = new Payment();
        payment.setInvoiceId(invoiceId);
        payment.setReceiptNumber(receiptNo);
        payment.setAmount(paymentAmt);
        payment.setPaymentDate(request.getPaymentDate() != null ? request.getPaymentDate() : LocalDate.now());
        payment.setPaymentMethod(request.getPaymentMethod() != null ? request.getPaymentMethod().toUpperCase() : "BANK_TRANSFER");
        payment.setReferenceNumber(request.getReferenceNumber());
        payment.setNotes(request.getNotes());
        payment.setRecordedById(SecurityUtils.currentUserId());
        payment.setCreatedAt(Instant.now());
        Payment savedPayment = paymentRepository.save(payment);

        BigDecimal newPaid = inv.getPaidAmount().add(paymentAmt).setScale(4, RoundingMode.HALF_UP);
        BigDecimal newOutstanding = inv.getTotalAmount().subtract(newPaid).max(BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
        inv.setPaidAmount(newPaid);
        inv.setOutstandingAmount(newOutstanding);
        inv.setPaymentStatus(computeStatus(inv.getTotalAmount(), newPaid, inv.getDueDate()));
        invoiceRepository.save(inv);

        auditService.log("RECORD_PAYMENT", "PAYMENT", savedPayment.getId().toString(),
                "Recorded payment " + receiptNo + " of " + paymentAmt.setScale(2, RoundingMode.HALF_UP) + " for " + inv.getInvoiceNumber());

        clientRepository.findById(inv.getClientId()).ifPresent(c ->
                notificationService.send(c.getUserId(), "PAYMENT_RECEIVED",
                        "Payment Receipt " + receiptNo,
                        "Payment of " + paymentAmt.setScale(2, RoundingMode.HALF_UP) + " recorded against " + inv.getInvoiceNumber() + ".",
                        "/finance"));

        return savedPayment;
    }

    @Transactional(readOnly = true)
    public List<PaymentDto> listPayments() {
        List<Invoice> accessibleInvoices;
        if (SecurityUtils.isClient()) {
            Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Client profile not found"));
            accessibleInvoices = invoiceRepository.findAllByClientIdOrderByInvoiceDateDescCreatedAtDesc(self.getId());
        } else if (SecurityUtils.isSuperAdmin()) {
            accessibleInvoices = invoiceRepository.findAll();
        } else {
            throw new AccessDeniedException("Forbidden");
        }

        Map<UUID, Invoice> invoiceMap = accessibleInvoices.stream().collect(Collectors.toMap(Invoice::getId, i -> i));
        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));

        return paymentRepository.findAllByOrderByPaymentDateDescCreatedAtDesc().stream()
                .filter(p -> invoiceMap.containsKey(p.getInvoiceId()))
                .map(p -> {
                    Invoice inv = invoiceMap.get(p.getInvoiceId());
                    return PaymentDto.builder()
                            .id(p.getId())
                            .invoiceId(p.getInvoiceId())
                            .invoiceNumber(inv.getInvoiceNumber())
                            .clientName(clientNames.get(inv.getClientId()))
                            .receiptNumber(p.getReceiptNumber())
                            .amount(p.getAmount())
                            .paymentDate(p.getPaymentDate())
                            .paymentMethod(p.getPaymentMethod())
                            .referenceNumber(p.getReferenceNumber())
                            .notes(p.getNotes())
                            .createdAt(p.getCreatedAt())
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ExpenseDto> listExpenses(UUID projectId, UUID departmentId) {
        Map<UUID, String> projectNames = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, Project::getName));
        Map<UUID, String> deptNames = departmentRepository.findAll().stream()
                .collect(Collectors.toMap(Department::getId, Department::getName));

        return expenseRepository.findAllByOrderByExpenseDateDescCreatedAtDesc().stream()
                .filter(e -> projectId == null || projectId.equals(e.getProjectId()))
                .filter(e -> departmentId == null || departmentId.equals(e.getDepartmentId()))
                .map(e -> ExpenseDto.builder()
                        .id(e.getId())
                        .title(e.getTitle())
                        .category(e.getCategory())
                        .amount(e.getAmount())
                        .expenseDate(e.getExpenseDate())
                        .projectId(e.getProjectId())
                        .projectName(e.getProjectId() != null ? projectNames.get(e.getProjectId()) : null)
                        .departmentId(e.getDepartmentId())
                        .departmentName(e.getDepartmentId() != null ? deptNames.get(e.getDepartmentId()) : null)
                        .vendor(e.getVendor())
                        .notes(e.getNotes())
                        .createdAt(e.getCreatedAt())
                        .build())
                .toList();
    }

    @Transactional
    public Expense createExpense(@Valid ExpenseRequest request) {
        Expense e = new Expense();
        e.setTitle(request.getTitle().trim());
        e.setCategory(request.getCategory().trim().toUpperCase());
        e.setAmount(request.getAmount().setScale(4, RoundingMode.HALF_UP));
        e.setExpenseDate(request.getExpenseDate());
        e.setProjectId(request.getProjectId());
        e.setDepartmentId(request.getDepartmentId());
        e.setVendor(request.getVendor());
        e.setNotes(request.getNotes());
        e.setRecordedById(SecurityUtils.currentUserId());
        e.setCreatedAt(Instant.now());
        Expense saved = expenseRepository.save(e);
        auditService.log("CREATE_EXPENSE", "EXPENSE", saved.getId().toString(),
                "Recorded expense '" + saved.getTitle() + "' amount=" + saved.getAmount().setScale(2, RoundingMode.HALF_UP));
        return saved;
    }

    @Transactional(readOnly = true)
    public FinanceSummaryDto summary() {
        List<Invoice> invoices = invoiceRepository.findAll();
        List<Expense> expenses = expenseRepository.findAll();

        BigDecimal totalInvoiced = invoices.stream().map(Invoice::getTotalAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalCollected = invoices.stream().map(Invoice::getPaidAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalOutstanding = invoices.stream().map(Invoice::getOutstandingAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalExpenses = expenses.stream().map(Expense::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);

        return FinanceSummaryDto.builder()
                .totalInvoiced(totalInvoiced.setScale(2, RoundingMode.HALF_UP))
                .totalCollected(totalCollected.setScale(2, RoundingMode.HALF_UP))
                .totalOutstanding(totalOutstanding.setScale(2, RoundingMode.HALF_UP))
                .totalExpenses(totalExpenses.setScale(2, RoundingMode.HALF_UP))
                .netCashFlow(totalCollected.subtract(totalExpenses).setScale(2, RoundingMode.HALF_UP))
                .invoiceCount(invoices.size())
                .overdueCount(invoices.stream().filter(i -> "OVERDUE".equals(i.getPaymentStatus())
                        || (i.getOutstandingAmount().compareTo(BigDecimal.ZERO) > 0 && i.getDueDate().isBefore(LocalDate.now()))).count())
                .build();
    }

    private void applyTotalsAndItems(Invoice inv, InvoiceRequest request, boolean isNew) {
        BigDecimal subtotal = BigDecimal.ZERO;
        for (InvoiceItemRequest item : request.getItems()) {
            BigDecimal line = item.getQuantity().multiply(item.getUnitPrice()).setScale(4, RoundingMode.HALF_UP);
            subtotal = subtotal.add(line);
        }
        BigDecimal tax = request.getTaxAmount() != null ? request.getTaxAmount().setScale(4, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal discount = request.getDiscountAmount() != null ? request.getDiscountAmount().setScale(4, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal total = subtotal.add(tax).subtract(discount).setScale(4, RoundingMode.HALF_UP);
        if (total.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException("Invoice total cannot be negative");
        }
        if (!isNew && total.compareTo(inv.getPaidAmount()) < 0) {
            throw new BusinessException("Invoice total cannot be less than already paid amount");
        }
        inv.setSubtotal(subtotal.setScale(4, RoundingMode.HALF_UP));
        inv.setTaxAmount(tax);
        inv.setDiscountAmount(discount);
        inv.setTotalAmount(total);
        BigDecimal outstanding = total.subtract(inv.getPaidAmount()).max(BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
        inv.setOutstandingAmount(outstanding);
        inv.setPaymentStatus(computeStatus(total, inv.getPaidAmount(), request.getDueDate()));
    }

    private void saveItems(UUID invoiceId, List<InvoiceItemRequest> items) {
        for (InvoiceItemRequest req : items) {
            InvoiceItem item = new InvoiceItem();
            item.setInvoiceId(invoiceId);
            item.setDescription(req.getDescription().trim());
            item.setQuantity(req.getQuantity().setScale(2, RoundingMode.HALF_UP));
            item.setUnitPrice(req.getUnitPrice().setScale(4, RoundingMode.HALF_UP));
            item.setLineTotal(req.getQuantity().multiply(req.getUnitPrice()).setScale(4, RoundingMode.HALF_UP));
            invoiceItemRepository.save(item);
        }
    }

    private String computeStatus(BigDecimal total, BigDecimal paid, LocalDate dueDate) {
        if (paid.compareTo(total) >= 0 && total.compareTo(BigDecimal.ZERO) > 0) {
            return "PAID";
        }
        if (paid.compareTo(BigDecimal.ZERO) > 0) {
            return "PARTIALLY_PAID";
        }
        if (dueDate != null && dueDate.isBefore(LocalDate.now())) {
            return "OVERDUE";
        }
        return "UNPAID";
    }

    private void enforceInvoiceReadAccess(Invoice inv) {
        if (SecurityUtils.isSuperAdmin()) {
            return;
        }
        if (SecurityUtils.isClient()) {
            Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId()).orElse(null);
            if (self != null && self.getId().equals(inv.getClientId())) {
                return;
            }
        }
        throw new AccessDeniedException("You do not have access to this invoice");
    }

    private String generateNextInvoiceNumber() {
        int year = LocalDate.now().getYear();
        long count = invoiceRepository.count() + 1;
        String candidate = String.format("INV-%d-%03d", year, count);
        while (invoiceRepository.existsByInvoiceNumberIgnoreCase(candidate)) {
            count++;
            candidate = String.format("INV-%d-%03d", year, count);
        }
        return candidate;
    }

    private String generateNextReceiptNumber() {
        int year = LocalDate.now().getYear();
        long count = paymentRepository.count() + 1;
        String candidate = String.format("RCPT-%d-%03d", year, count);
        while (paymentRepository.existsByReceiptNumberIgnoreCase(candidate)) {
            count++;
            candidate = String.format("RCPT-%d-%03d", year, count);
        }
        return candidate;
    }

    private InvoiceDto toInvoiceDto(Invoice inv, Map<UUID, String> clientNames, Map<UUID, String> projectNames) {
        return InvoiceDto.builder()
                .id(inv.getId())
                .invoiceNumber(inv.getInvoiceNumber())
                .clientId(inv.getClientId())
                .clientName(clientNames.get(inv.getClientId()))
                .projectId(inv.getProjectId())
                .projectName(inv.getProjectId() != null ? projectNames.get(inv.getProjectId()) : null)
                .invoiceDate(inv.getInvoiceDate())
                .dueDate(inv.getDueDate())
                .subtotal(inv.getSubtotal().setScale(2, RoundingMode.HALF_UP))
                .taxAmount(inv.getTaxAmount().setScale(2, RoundingMode.HALF_UP))
                .discountAmount(inv.getDiscountAmount().setScale(2, RoundingMode.HALF_UP))
                .totalAmount(inv.getTotalAmount().setScale(2, RoundingMode.HALF_UP))
                .paidAmount(inv.getPaidAmount().setScale(2, RoundingMode.HALF_UP))
                .outstandingAmount(inv.getOutstandingAmount().setScale(2, RoundingMode.HALF_UP))
                .paymentStatus(inv.getPaymentStatus())
                .notes(inv.getNotes())
                .createdAt(inv.getCreatedAt())
                .build();
    }

    @Data
    public static class InvoiceItemRequest {
        @NotBlank
        private String description;
        @NotNull @DecimalMin("0.01")
        private BigDecimal quantity;
        @NotNull @DecimalMin("0.00")
        private BigDecimal unitPrice;
    }

    @Data
    public static class InvoiceRequest {
        private String invoiceNumber;
        @NotNull
        private UUID clientId;
        private UUID projectId;
        @NotNull
        private LocalDate invoiceDate;
        @NotNull
        private LocalDate dueDate;
        private BigDecimal taxAmount = BigDecimal.ZERO;
        private BigDecimal discountAmount = BigDecimal.ZERO;
        private String notes;
        @NotEmpty @Valid
        private List<InvoiceItemRequest> items;
    }

    @Data
    public static class PaymentRequest {
        @NotNull @DecimalMin("0.01")
        private BigDecimal amount;
        private LocalDate paymentDate;
        private String paymentMethod = "BANK_TRANSFER";
        private String referenceNumber;
        private String notes;
    }

    @Data
    public static class ExpenseRequest {
        @NotBlank
        private String title;
        @NotBlank
        private String category;
        @NotNull @DecimalMin("0.01")
        private BigDecimal amount;
        @NotNull
        private LocalDate expenseDate;
        private UUID projectId;
        private UUID departmentId;
        private String vendor;
        private String notes;
    }

    @Data
    @Builder
    public static class InvoiceDto {
        private UUID id;
        private String invoiceNumber;
        private UUID clientId;
        private String clientName;
        private UUID projectId;
        private String projectName;
        private LocalDate invoiceDate;
        private LocalDate dueDate;
        private BigDecimal subtotal;
        private BigDecimal taxAmount;
        private BigDecimal discountAmount;
        private BigDecimal totalAmount;
        private BigDecimal paidAmount;
        private BigDecimal outstandingAmount;
        private String paymentStatus;
        private String notes;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class InvoiceDetailDto {
        private InvoiceDto invoice;
        private List<InvoiceItem> items;
        private List<Payment> payments;
    }

    @Data
    @Builder
    public static class PaymentDto {
        private UUID id;
        private UUID invoiceId;
        private String invoiceNumber;
        private String clientName;
        private String receiptNumber;
        private BigDecimal amount;
        private LocalDate paymentDate;
        private String paymentMethod;
        private String referenceNumber;
        private String notes;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class ExpenseDto {
        private UUID id;
        private String title;
        private String category;
        private BigDecimal amount;
        private LocalDate expenseDate;
        private UUID projectId;
        private String projectName;
        private UUID departmentId;
        private String departmentName;
        private String vendor;
        private String notes;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class FinanceSummaryDto {
        private BigDecimal totalInvoiced;
        private BigDecimal totalCollected;
        private BigDecimal totalOutstanding;
        private BigDecimal totalExpenses;
        private BigDecimal netCashFlow;
        private long invoiceCount;
        private long overdueCount;
    }
}

