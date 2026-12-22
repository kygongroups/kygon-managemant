package com.kygon.clientinterest;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ClientInterestNoteRepository extends JpaRepository<ClientInterestNote, UUID> {
    List<ClientInterestNote> findAllByClientInterestIdOrderByCreatedAtDesc(UUID clientInterestId);
}
