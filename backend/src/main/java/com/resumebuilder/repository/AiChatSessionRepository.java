package com.resumebuilder.repository;

import com.resumebuilder.entity.AiChatSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiChatSessionRepository extends JpaRepository<AiChatSession, UUID> {
    List<AiChatSession> findByUserIdOrderByUpdatedAtDesc(UUID userId);
    Optional<AiChatSession> findByIdAndUserId(UUID id, UUID userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM AiChatSession s WHERE s.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
