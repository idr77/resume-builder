package com.resumebuilder.repository;

import com.resumebuilder.entity.TokenUsageLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface TokenUsageLogRepository extends JpaRepository<TokenUsageLog, UUID> {
    List<TokenUsageLog> findByUserId(UUID userId);

    @Query("SELECT COALESCE(SUM(t.tokensConsumed), 0) FROM TokenUsageLog t WHERE t.createdAt >= :since")
    long sumTokensConsumedSince(@Param("since") OffsetDateTime since);

    @Query("SELECT COALESCE(SUM(t.tokensConsumed), 0) FROM TokenUsageLog t WHERE t.user.id = :userId AND t.createdAt >= :since")
    long sumTokensConsumedByUserSince(@Param("userId") UUID userId, @Param("since") OffsetDateTime since);

    /**
     * Agrégats par utilisateur sur une période : [userId, somme des tokens, nombre de requêtes, dernière activité].
     * Une seule requête GROUP BY pour tous les utilisateurs demandés (évite le N+1).
     */
    @Query("SELECT t.user.id, COALESCE(SUM(t.tokensConsumed), 0), COUNT(t), MAX(t.createdAt) "
            + "FROM TokenUsageLog t WHERE t.user.id IN :userIds AND t.createdAt >= :since "
            + "GROUP BY t.user.id")
    List<Object[]> aggregateUsageByUsersSince(@Param("userIds") Collection<UUID> userIds,
                                              @Param("since") OffsetDateTime since);

    /** Somme des tokens par utilisateur depuis une date : [userId, somme des tokens]. */
    @Query("SELECT t.user.id, COALESCE(SUM(t.tokensConsumed), 0) "
            + "FROM TokenUsageLog t WHERE t.user.id IN :userIds AND t.createdAt >= :since "
            + "GROUP BY t.user.id")
    List<Object[]> sumTokensByUsersSince(@Param("userIds") Collection<UUID> userIds,
                                         @Param("since") OffsetDateTime since);

    /** Dernière activité (max createdAt) par utilisateur, toutes périodes confondues : [userId, max(createdAt)]. */
    @Query("SELECT t.user.id, MAX(t.createdAt) "
            + "FROM TokenUsageLog t WHERE t.user.id IN :userIds "
            + "GROUP BY t.user.id")
    List<Object[]> findLastActivityByUsers(@Param("userIds") Collection<UUID> userIds);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM TokenUsageLog t WHERE t.user.id = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
