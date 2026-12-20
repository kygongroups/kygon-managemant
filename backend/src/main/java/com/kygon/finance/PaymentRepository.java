package com.kygon.finance;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {
    List<Payment> findAllByOrderByPaymentDateDescCreatedAtDesc();
    List<Payment> findAllByInvoiceIdOrderByPaymentDateDescCreatedAtDesc(UUID invoiceId);
    boolean existsByReceiptNumberIgnoreCase(String receiptNumber);
}

