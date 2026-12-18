package com.resumebuilder.repository;

import com.resumebuilder.entity.AiChatMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface AiChatMessageRepository extends JpaRepository<AiChatMessage, UUID> {
    List<AiChatMessage> findBySessionIdOrderByCreatedAtAsc(UUID sessionId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM AiChatMessage m WHERE m.sessionId IN (SELECT s.id FROM AiChatSession s WHERE s.userId = :userId)")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
