package com.kygon.finance;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExpenseRepository extends JpaRepository<Expense, UUID> {
    List<Expense> findAllByOrderByExpenseDateDescCreatedAtDesc();
    List<Expense> findAllByClientIdOrderByExpenseDateDescCreatedAtDesc(UUID clientId);
}

