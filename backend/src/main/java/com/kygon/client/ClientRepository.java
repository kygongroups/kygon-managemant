package com.kygon.client;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClientRepository extends JpaRepository<Client, UUID> {
    List<Client> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    Optional<Client> findByUserIdAndDeletedAtIsNull(UUID userId);
    List<Client> findAllByAccountManagerIdAndDeletedAtIsNull(UUID accountManagerId);
    long countByDeletedAtIsNull();
}

