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
import java.time.YearMonth;
import java.util.HashMap;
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
        payment.setClientId(inv.getClientId());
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

    @Transactional
    public PaymentDto recordClientPayment(UUID clientId, @Valid ClientPaymentRequest request) {
        Client client = clientRepository.findById(clientId)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));

        BigDecimal paymentAmt = request.getAmount().setScale(4, RoundingMode.HALF_UP);
        if (paymentAmt.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("Payment amount must be greater than zero");
        }

        String invoiceNumber = null;
        if (request.getInvoiceId() != null) {
            Invoice inv = invoiceRepository.findById(request.getInvoiceId())
                    .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));
            if (!inv.getClientId().equals(clientId)) {
                throw new BusinessException("Invoice does not belong to this client");
            }
            if (paymentAmt.compareTo(inv.getOutstandingAmount()) > 0) {
                throw new BusinessException("Payment exceeds invoice outstanding balance of " + inv.getOutstandingAmount().setScale(2, RoundingMode.HALF_UP));
            }
            BigDecimal newPaid = inv.getPaidAmount().add(paymentAmt).setScale(4, RoundingMode.HALF_UP);
            BigDecimal newOutstanding = inv.getTotalAmount().subtract(newPaid).max(BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
            inv.setPaidAmount(newPaid);
            inv.setOutstandingAmount(newOutstanding);
            inv.setPaymentStatus(computeStatus(inv.getTotalAmount(), newPaid, inv.getDueDate()));
            invoiceRepository.save(inv);
            invoiceNumber = inv.getInvoiceNumber();
        }

        String receiptNo = generateNextReceiptNumber();
        Payment payment = new Payment();
        payment.setClientId(clientId);
        payment.setInvoiceId(request.getInvoiceId());
        payment.setReceiptNumber(receiptNo);
        payment.setAmount(paymentAmt);
        payment.setPaymentDate(request.getPaymentDate() != null ? request.getPaymentDate() : LocalDate.now());
        payment.setPaymentMethod(request.getPaymentMethod() != null && !request.getPaymentMethod().isBlank()
                ? request.getPaymentMethod().trim().toUpperCase()
                : "BANK_TRANSFER");
        payment.setReferenceNumber(request.getReferenceNumber() != null ? request.getReferenceNumber().trim() : null);
        payment.setNotes(request.getNotes() != null ? request.getNotes().trim() : null);
        payment.setRecordedById(SecurityUtils.currentUserId());
        payment.setCreatedAt(Instant.now());
        Payment saved = paymentRepository.save(payment);

        auditService.log("RECORD_CLIENT_PAYMENT", "PAYMENT", saved.getId().toString(),
                "Recorded payment " + receiptNo + " of " + paymentAmt.setScale(2, RoundingMode.HALF_UP) + " for client " + client.getCompanyName());

        if (client.getUserId() != null) {
            notificationService.send(client.getUserId(), "PAYMENT_RECEIVED",
                    "Payment Receipt " + receiptNo,
                    "Payment of " + paymentAmt.setScale(2, RoundingMode.HALF_UP) + " recorded for " + client.getCompanyName() + ".",
                    "/finance");
        }

        return PaymentDto.builder()
                .id(saved.getId())
                .invoiceId(saved.getInvoiceId())
                .invoiceNumber(invoiceNumber)
                .clientId(client.getId())
                .clientName(client.getCompanyName())
                .receiptNumber(saved.getReceiptNumber())
                .amount(saved.getAmount().setScale(2, RoundingMode.HALF_UP))
                .paymentDate(saved.getPaymentDate())
                .paymentMethod(saved.getPaymentMethod())
                .referenceNumber(saved.getReferenceNumber())
                .notes(saved.getNotes())
                .createdAt(saved.getCreatedAt())
                .build();
    }

    @Transactional
    public void deleteClientPayment(UUID clientId, UUID paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));
        UUID resolvedClientId = resolvePaymentClientId(payment, null);
        if (!clientId.equals(resolvedClientId)) {
            throw new BusinessException("Payment does not belong to this client");
        }

        if (payment.getInvoiceId() != null) {
            invoiceRepository.findById(payment.getInvoiceId()).ifPresent(inv -> {
                BigDecimal newPaid = inv.getPaidAmount().subtract(payment.getAmount()).max(BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
                BigDecimal newOutstanding = inv.getTotalAmount().subtract(newPaid).max(BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
                inv.setPaidAmount(newPaid);
                inv.setOutstandingAmount(newOutstanding);
                inv.setPaymentStatus(computeStatus(inv.getTotalAmount(), newPaid, inv.getDueDate()));
                invoiceRepository.save(inv);
            });
        }

        paymentRepository.delete(payment);
        auditService.log("DELETE_CLIENT_PAYMENT", "PAYMENT", paymentId.toString(),
                "Deleted payment " + payment.getReceiptNumber() + " for client " + clientId);
    }

    @Transactional(readOnly = true)
    public List<PaymentDto> listPayments() {
        Map<UUID, Invoice> allInvoices = invoiceRepository.findAll().stream()
                .collect(Collectors.toMap(Invoice::getId, i -> i));
        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));

        UUID selfClientId = null;
        if (SecurityUtils.isClient()) {
            Client self = clientRepository.findByUserIdAndDeletedAtIsNull(SecurityUtils.currentUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Client profile not found"));
            selfClientId = self.getId();
        } else if (!SecurityUtils.isSuperAdmin()) {
            throw new AccessDeniedException("Forbidden");
        }

        final UUID scopedClientId = selfClientId;
        return paymentRepository.findAllByOrderByPaymentDateDescCreatedAtDesc().stream()
                .filter(p -> {
                    if (scopedClientId == null) {
                        return true;
                    }
                    UUID cid = resolvePaymentClientId(p, allInvoices);
                    return scopedClientId.equals(cid);
                })
                .map(p -> toPaymentDto(p, allInvoices, clientNames))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ExpenseDto> listExpenses(UUID clientId, UUID projectId, UUID departmentId) {
        Map<UUID, Project> projects = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, String> clientNames = clientRepository.findAll().stream()
                .collect(Collectors.toMap(Client::getId, Client::getCompanyName));
        Map<UUID, String> deptNames = departmentRepository.findAll().stream()
                .collect(Collectors.toMap(Department::getId, Department::getName));

        return expenseRepository.findAllByOrderByExpenseDateDescCreatedAtDesc().stream()
                .filter(e -> clientId == null || clientId.equals(resolveExpenseClientId(e, projects)))
                .filter(e -> projectId == null || projectId.equals(e.getProjectId()))
                .filter(e -> departmentId == null || departmentId.equals(e.getDepartmentId()))
                .map(e -> toExpenseDto(e, projects, clientNames, deptNames))
                .toList();
    }

    @Transactional
    public Expense createExpense(@Valid ExpenseRequest request) {
        UUID resolvedClientId = request.getClientId();
        if (resolvedClientId == null && request.getProjectId() != null) {
            resolvedClientId = projectRepository.findById(request.getProjectId())
                    .map(Project::getClientId)
                    .orElse(null);
        }

        Expense e = new Expense();
        e.setTitle(request.getTitle().trim());
        e.setCategory(request.getCategory().trim().toUpperCase());
        e.setAmount(request.getAmount().setScale(4, RoundingMode.HALF_UP));
        e.setExpenseDate(request.getExpenseDate());
        e.setClientId(resolvedClientId);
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

    @Transactional
    public ExpenseDto createClientExpense(UUID clientId, @Valid ClientExpenseRequest request) {
        Client client = clientRepository.findById(clientId)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));

        if (request.getProjectId() != null) {
            Project project = projectRepository.findById(request.getProjectId())
                    .filter(p -> p.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
            if (project.getClientId() != null && !clientId.equals(project.getClientId())) {
                throw new BusinessException("Selected project does not belong to this client");
            }
        }

        Expense e = new Expense();
        e.setClientId(clientId);
        e.setProjectId(request.getProjectId());
        e.setTitle(request.getTitle().trim());
        e.setCategory(request.getCategory().trim().toUpperCase());
        e.setAmount(request.getAmount().setScale(4, RoundingMode.HALF_UP));
        e.setExpenseDate(request.getExpenseDate() != null ? request.getExpenseDate() : LocalDate.now());
        e.setVendor(request.getVendor() != null ? request.getVendor().trim() : null);
        e.setNotes(request.getNotes() != null ? request.getNotes().trim() : null);
        e.setRecordedById(SecurityUtils.currentUserId());
        e.setCreatedAt(Instant.now());
        Expense saved = expenseRepository.save(e);

        auditService.log("CREATE_CLIENT_EXPENSE", "EXPENSE", saved.getId().toString(),
                "Recorded " + saved.getCategory() + " expense '" + saved.getTitle() + "' of "
                        + saved.getAmount().setScale(2, RoundingMode.HALF_UP) + " for client " + client.getCompanyName());

        Map<UUID, Project> projects = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        return toExpenseDto(saved, projects, Map.of(client.getId(), client.getCompanyName()), Map.of());
    }

    @Transactional
    public void deleteClientExpense(UUID clientId, UUID expenseId) {
        Expense expense = expenseRepository.findById(expenseId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
        Map<UUID, Project> projects = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        UUID resolvedClientId = resolveExpenseClientId(expense, projects);
        if (!clientId.equals(resolvedClientId)) {
            throw new BusinessException("Expense does not belong to this client");
        }
        expenseRepository.delete(expense);
        auditService.log("DELETE_CLIENT_EXPENSE", "EXPENSE", expenseId.toString(),
                "Deleted expense '" + expense.getTitle() + "' for client " + clientId);
    }

    @Transactional(readOnly = true)
    public Map<UUID, ClientFinancialMetrics> computeMetricsForAllClients() {
        List<Client> clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        List<Payment> allPayments = paymentRepository.findAll();
        List<Expense> allExpenses = expenseRepository.findAll();
        Map<UUID, Invoice> invoiceMap = invoiceRepository.findAll().stream()
                .collect(Collectors.toMap(Invoice::getId, i -> i));
        Map<UUID, Project> projectMap = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));

        YearMonth currentMonth = YearMonth.now();
        Map<UUID, BigDecimal> paymentsByClient = new HashMap<>();
        Map<UUID, BigDecimal> currentMonthByClient = new HashMap<>();
        Map<UUID, Integer> paymentCountByClient = new HashMap<>();
        for (Payment p : allPayments) {
            UUID cid = resolvePaymentClientId(p, invoiceMap);
            if (cid != null) {
                paymentsByClient.merge(cid, p.getAmount(), BigDecimal::add);
                paymentCountByClient.merge(cid, 1, Integer::sum);
                if (p.getPaymentDate() != null && YearMonth.from(p.getPaymentDate()).equals(currentMonth)) {
                    currentMonthByClient.merge(cid, p.getAmount(), BigDecimal::add);
                }
            }
        }

        Map<UUID, BigDecimal> expensesByClient = new HashMap<>();
        Map<UUID, Integer> expenseCountByClient = new HashMap<>();
        for (Expense e : allExpenses) {
            UUID cid = resolveExpenseClientId(e, projectMap);
            if (cid != null) {
                expensesByClient.merge(cid, e.getAmount(), BigDecimal::add);
                expenseCountByClient.merge(cid, 1, Integer::sum);
            }
        }

        Map<UUID, ClientFinancialMetrics> result = new HashMap<>();
        for (Client c : clients) {
            result.put(c.getId(), buildClientMetrics(
                    c,
                    paymentsByClient.getOrDefault(c.getId(), BigDecimal.ZERO),
                    currentMonthByClient.getOrDefault(c.getId(), BigDecimal.ZERO),
                    expensesByClient.getOrDefault(c.getId(), BigDecimal.ZERO),
                    paymentCountByClient.getOrDefault(c.getId(), 0),
                    expenseCountByClient.getOrDefault(c.getId(), 0)
            ));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public ClientFinancialDetailDto getClientFinancialDetails(UUID clientId) {
        Client client = clientRepository.findById(clientId)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found"));

        Map<UUID, Invoice> allInvoices = invoiceRepository.findAll().stream()
                .collect(Collectors.toMap(Invoice::getId, i -> i));
        Map<UUID, Project> allProjects = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, p -> p));
        Map<UUID, String> deptNames = departmentRepository.findAll().stream()
                .collect(Collectors.toMap(Department::getId, Department::getName));
        Map<UUID, String> clientNames = Map.of(client.getId(), client.getCompanyName());

        List<PaymentDto> payments = paymentRepository.findAllByOrderByPaymentDateDescCreatedAtDesc().stream()
                .filter(p -> clientId.equals(resolvePaymentClientId(p, allInvoices)))
                .map(p -> toPaymentDto(p, allInvoices, clientNames))
                .toList();

        List<ExpenseDto> expenses = expenseRepository.findAllByOrderByExpenseDateDescCreatedAtDesc().stream()
                .filter(e -> clientId.equals(resolveExpenseClientId(e, allProjects)))
                .map(e -> toExpenseDto(e, allProjects, clientNames, deptNames))
                .toList();

        YearMonth currentMonth = YearMonth.now();
        BigDecimal received = payments.stream().map(PaymentDto::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal currentMonthReceived = payments.stream()
                .filter(p -> p.getPaymentDate() != null && YearMonth.from(p.getPaymentDate()).equals(currentMonth))
                .map(PaymentDto::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal cost = expenses.stream().map(ExpenseDto::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);

        ClientFinancialMetrics metrics = buildClientMetrics(
                client, received, currentMonthReceived, cost, payments.size(), expenses.size());

        return ClientFinancialDetailDto.builder()
                .clientId(client.getId())
                .companyName(client.getCompanyName())
                .clientName(client.getClientName())
                .serviceType(client.getServiceType())
                .billingType(metrics.getBillingType())
                .monthlyAmount(metrics.getMonthlyAmount())
                .metrics(metrics)
                .payments(payments)
                .expenses(expenses)
                .build();
    }

    private ClientFinancialMetrics buildClientMetrics(
            Client c,
            BigDecimal received,
            BigDecimal currentMonthReceived,
            BigDecimal cost,
            int paymentCount,
            int expenseCount
    ) {
        boolean isMonthly = "MONTHLY".equalsIgnoreCase(c.getBillingType());
        String normalizedType = isMonthly ? "MONTHLY" : "ONE_TIME";
        BigDecimal agreed = c.getAgreedAmount() != null ? c.getAgreedAmount() : BigDecimal.ZERO;
        BigDecimal monthlyFee = c.getMonthlyAmount() != null ? c.getMonthlyAmount() : (isMonthly ? agreed : BigDecimal.ZERO);

        BigDecimal remaining = isMonthly
                ? monthlyFee.subtract(currentMonthReceived).max(BigDecimal.ZERO)
                : agreed.subtract(received).max(BigDecimal.ZERO);

        BigDecimal expectedBasis = isMonthly ? monthlyFee.max(received) : agreed;
        BigDecimal expectedProfit = expectedBasis.subtract(cost);
        BigDecimal realizedCash = received.subtract(cost);

        return ClientFinancialMetrics.builder()
                .billingType(normalizedType)
                .monthlyAmount(isMonthly ? monthlyFee.setScale(2, RoundingMode.HALF_UP) : null)
                .agreedAmount(agreed.setScale(2, RoundingMode.HALF_UP))
                .currentMonthReceived(currentMonthReceived.setScale(2, RoundingMode.HALF_UP))
                .amountReceived(received.setScale(2, RoundingMode.HALF_UP))
                .remainingBalance(remaining.setScale(2, RoundingMode.HALF_UP))
                .totalProjectCost(cost.setScale(2, RoundingMode.HALF_UP))
                .expectedProfit(expectedProfit.setScale(2, RoundingMode.HALF_UP))
                .realizedCashPosition(realizedCash.setScale(2, RoundingMode.HALF_UP))
                .paymentCount(paymentCount)
                .expenseCount(expenseCount)
                .build();
    }

    @Transactional(readOnly = true)
    public List<ClientFinancialOverviewRow> getClientPortfolioOverview() {
        List<Client> clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        Map<UUID, ClientFinancialMetrics> metricsMap = computeMetricsForAllClients();
        return clients.stream()
                .map(c -> {
                    ClientFinancialMetrics m = metricsMap.get(c.getId());
                    return ClientFinancialOverviewRow.builder()
                            .clientId(c.getId())
                            .companyName(c.getCompanyName())
                            .clientName(c.getClientName())
                            .serviceType(c.getServiceType())
                            .billingType(m.getBillingType())
                            .monthlyAmount(m.getMonthlyAmount())
                            .currentMonthReceived(m.getCurrentMonthReceived())
                            .status(c.getStatus())
                            .agreedAmount(m.getAgreedAmount())
                            .amountReceived(m.getAmountReceived())
                            .remainingBalance(m.getRemainingBalance())
                            .totalProjectCost(m.getTotalProjectCost())
                            .expectedProfit(m.getExpectedProfit())
                            .realizedCashPosition(m.getRealizedCashPosition())
                            .paymentCount(m.getPaymentCount())
                            .expenseCount(m.getExpenseCount())
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public FinanceSummaryDto summary() {
        List<Invoice> invoices = invoiceRepository.findAll();
        List<Payment> payments = paymentRepository.findAll();
        List<Expense> expenses = expenseRepository.findAll();
        List<Client> clients = clientRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        Map<UUID, ClientFinancialMetrics> clientMetrics = computeMetricsForAllClients();

        BigDecimal totalInvoiced = invoices.stream().map(Invoice::getTotalAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalCollected = payments.stream().map(Payment::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalOutstanding = invoices.stream().map(Invoice::getOutstandingAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalExpenses = expenses.stream().map(Expense::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalAgreed = clients.stream()
                .filter(c -> !"MONTHLY".equalsIgnoreCase(c.getBillingType()))
                .map(c -> c.getAgreedAmount() != null ? c.getAgreedAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal monthlyRecurringTotal = clients.stream()
                .filter(c -> "ACTIVE".equalsIgnoreCase(c.getStatus()) && "MONTHLY".equalsIgnoreCase(c.getBillingType()))
                .map(c -> c.getMonthlyAmount() != null ? c.getMonthlyAmount() : (c.getAgreedAmount() != null ? c.getAgreedAmount() : BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalExpectedRevenue = clients.stream()
                .map(c -> {
                    ClientFinancialMetrics m = clientMetrics.get(c.getId());
                    if (m == null) {
                        return BigDecimal.ZERO;
                    }
                    return "MONTHLY".equalsIgnoreCase(m.getBillingType())
                            ? (m.getMonthlyAmount() != null ? m.getMonthlyAmount().max(m.getAmountReceived()) : m.getAmountReceived())
                            : m.getAgreedAmount();
                })
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalRemainingBalance = clientMetrics.values().stream()
                .map(ClientFinancialMetrics::getRemainingBalance)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalExpectedProfit = totalExpectedRevenue.subtract(totalExpenses);

        return FinanceSummaryDto.builder()
                .totalInvoiced(totalInvoiced.setScale(2, RoundingMode.HALF_UP))
                .totalCollected(totalCollected.setScale(2, RoundingMode.HALF_UP))
                .totalOutstanding(totalOutstanding.setScale(2, RoundingMode.HALF_UP))
                .totalExpenses(totalExpenses.setScale(2, RoundingMode.HALF_UP))
                .netCashFlow(totalCollected.subtract(totalExpenses).setScale(2, RoundingMode.HALF_UP))
                .totalAgreedAmount(totalAgreed.setScale(2, RoundingMode.HALF_UP))
                .monthlyRecurringTotal(monthlyRecurringTotal.setScale(2, RoundingMode.HALF_UP))
                .totalRemainingBalance(totalRemainingBalance.setScale(2, RoundingMode.HALF_UP))
                .totalExpectedProfit(totalExpectedProfit.setScale(2, RoundingMode.HALF_UP))
                .invoiceCount(invoices.size())
                .overdueCount(invoices.stream().filter(i -> "OVERDUE".equals(i.getPaymentStatus())
                        || (i.getOutstandingAmount().compareTo(BigDecimal.ZERO) > 0 && i.getDueDate().isBefore(LocalDate.now()))).count())
                .build();
    }

    private UUID resolvePaymentClientId(Payment p, Map<UUID, Invoice> invoiceMap) {
        if (p.getClientId() != null) {
            return p.getClientId();
        }
        if (p.getInvoiceId() != null) {
            Invoice inv = invoiceMap != null
                    ? invoiceMap.get(p.getInvoiceId())
                    : invoiceRepository.findById(p.getInvoiceId()).orElse(null);
            return inv != null ? inv.getClientId() : null;
        }
        return null;
    }

    private UUID resolveExpenseClientId(Expense e, Map<UUID, Project> projectMap) {
        if (e.getClientId() != null) {
            return e.getClientId();
        }
        if (e.getProjectId() != null) {
            Project proj = projectMap != null
                    ? projectMap.get(e.getProjectId())
                    : projectRepository.findById(e.getProjectId()).orElse(null);
            return proj != null ? proj.getClientId() : null;
        }
        return null;
    }

    private PaymentDto toPaymentDto(Payment p, Map<UUID, Invoice> allInvoices, Map<UUID, String> clientNames) {
        Invoice inv = p.getInvoiceId() != null ? allInvoices.get(p.getInvoiceId()) : null;
        UUID clientId = p.getClientId() != null ? p.getClientId() : (inv != null ? inv.getClientId() : null);
        return PaymentDto.builder()
                .id(p.getId())
                .invoiceId(p.getInvoiceId())
                .invoiceNumber(inv != null ? inv.getInvoiceNumber() : null)
                .clientId(clientId)
                .clientName(clientId != null ? clientNames.get(clientId) : null)
                .receiptNumber(p.getReceiptNumber())
                .amount(p.getAmount().setScale(2, RoundingMode.HALF_UP))
                .paymentDate(p.getPaymentDate())
                .paymentMethod(p.getPaymentMethod())
                .referenceNumber(p.getReferenceNumber())
                .notes(p.getNotes())
                .createdAt(p.getCreatedAt())
                .build();
    }

    private ExpenseDto toExpenseDto(Expense e, Map<UUID, Project> projects,
                                    Map<UUID, String> clientNames, Map<UUID, String> deptNames) {
        Project project = e.getProjectId() != null ? projects.get(e.getProjectId()) : null;
        UUID clientId = e.getClientId() != null ? e.getClientId() : (project != null ? project.getClientId() : null);
        return ExpenseDto.builder()
                .id(e.getId())
                .title(e.getTitle())
                .category(e.getCategory())
                .amount(e.getAmount().setScale(2, RoundingMode.HALF_UP))
                .expenseDate(e.getExpenseDate())
                .clientId(clientId)
                .clientName(clientId != null ? clientNames.get(clientId) : null)
                .projectId(e.getProjectId())
                .projectName(project != null ? project.getName() : null)
                .departmentId(e.getDepartmentId())
                .departmentName(e.getDepartmentId() != null ? deptNames.get(e.getDepartmentId()) : null)
                .vendor(e.getVendor())
                .notes(e.getNotes())
                .createdAt(e.getCreatedAt())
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
    public static class ClientPaymentRequest {
        @NotNull @DecimalMin("0.01")
        private BigDecimal amount;
        private LocalDate paymentDate;
        private String paymentMethod = "BANK_TRANSFER";
        private String referenceNumber;
        private UUID invoiceId;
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
        private UUID clientId;
        private UUID projectId;
        private UUID departmentId;
        private String vendor;
        private String notes;
    }

    @Data
    public static class ClientExpenseRequest {
        @NotBlank
        private String title;
        @NotBlank
        private String category;
        @NotNull @DecimalMin("0.01")
        private BigDecimal amount;
        private LocalDate expenseDate;
        private UUID projectId;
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
        private UUID clientId;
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
        private UUID clientId;
        private String clientName;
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
        private BigDecimal totalAgreedAmount;
        private BigDecimal monthlyRecurringTotal;
        private BigDecimal totalRemainingBalance;
        private BigDecimal totalExpectedProfit;
        private long invoiceCount;
        private long overdueCount;
    }

    @Data
    @Builder
    public static class ClientFinancialMetrics {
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
    }

    @Data
    @Builder
    public static class ClientFinancialDetailDto {
        private UUID clientId;
        private String companyName;
        private String clientName;
        private String serviceType;
        private String billingType;
        private BigDecimal monthlyAmount;
        private ClientFinancialMetrics metrics;
        private List<PaymentDto> payments;
        private List<ExpenseDto> expenses;
    }

    @Data
    @Builder
    public static class ClientFinancialOverviewRow {
        private UUID clientId;
        private String companyName;
        private String clientName;
        private String serviceType;
        private String billingType;
        private BigDecimal monthlyAmount;
        private BigDecimal currentMonthReceived;
        private String status;
        private BigDecimal agreedAmount;
        private BigDecimal amountReceived;
        private BigDecimal remainingBalance;
        private BigDecimal totalProjectCost;
        private BigDecimal expectedProfit;
        private BigDecimal realizedCashPosition;
        private int paymentCount;
        private int expenseCount;
    }
}
