package com.resumebuilder.repository;

import com.resumebuilder.entity.TokenUsageLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Repository
public interface TokenUsageLogRepository extends JpaRepository<TokenUsageLog, UUID> {
    List<TokenUsageLog> findByUserId(UUID userId);

    @Query("SELECT COALESCE(SUM(t.tokensConsumed), 0) FROM TokenUsageLog t WHERE t.createdAt >= :since")
    long sumTokensConsumedSince(@Param("since") OffsetDateTime since);

    @Query("SELECT COALESCE(SUM(t.tokensConsumed), 0) FROM TokenUsageLog t WHERE t.user.id = :userId AND t.createdAt >= :since")
    long sumTokensConsumedByUserSince(@Param("userId") UUID userId, @Param("since") OffsetDateTime since);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM TokenUsageLog t WHERE t.user.id = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
