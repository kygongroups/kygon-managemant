package com.kygon.finance;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {
    List<Invoice> findAllByOrderByInvoiceDateDescCreatedAtDesc();
    List<Invoice> findAllByClientIdOrderByInvoiceDateDescCreatedAtDesc(UUID clientId);
    boolean existsByInvoiceNumberIgnoreCase(String invoiceNumber);
}

