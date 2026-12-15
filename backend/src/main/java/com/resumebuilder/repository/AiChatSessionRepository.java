package com.resumebuilder.repository;

import com.resumebuilder.entity.AiChatSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiChatSessionRepository extends JpaRepository<AiChatSession, UUID> {
    List<AiChatSession> findByUserIdOrderByUpdatedAtDesc(UUID userId);
    Optional<AiChatSession> findByIdAndUserId(UUID id, UUID userId);
}
