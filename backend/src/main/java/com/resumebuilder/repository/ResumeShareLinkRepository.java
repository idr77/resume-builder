package com.resumebuilder.repository;

import com.resumebuilder.entity.ResumeShareLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ResumeShareLinkRepository extends JpaRepository<ResumeShareLink, UUID> {

    Optional<ResumeShareLink> findByTokenHash(String tokenHash);

    @Query("SELECT l FROM ResumeShareLink l JOIN FETCH l.resumeVersion WHERE l.user.id = :userId " +
           "AND l.revokedAt IS NULL AND (l.expiresAt IS NULL OR l.expiresAt > :now) " +
           "ORDER BY l.createdAt DESC")
    List<ResumeShareLink> findActiveByUserId(@Param("userId") UUID userId, @Param("now") OffsetDateTime now);

    @Query("SELECT l FROM ResumeShareLink l WHERE l.id = :id AND l.user.id = :userId")
    Optional<ResumeShareLink> findByIdAndUserId(@Param("id") UUID id, @Param("userId") UUID userId);

    @Query("SELECT l FROM ResumeShareLink l WHERE l.user.id = :userId ORDER BY l.createdAt DESC")
    List<ResumeShareLink> findByUserId(@Param("userId") UUID userId);

    @Query("SELECT COUNT(l) FROM ResumeShareLink l WHERE l.resumeVersion.id = :versionId")
    long countByResumeVersionId(@Param("versionId") UUID versionId);

    @Query("SELECT COUNT(l) FROM ResumeShareLink l WHERE l.user.id = :userId")
    long countByUserId(@Param("userId") UUID userId);

    /**
     * Atomic view counter update: a single short UPDATE statement, no long-lived row lock
     * and no read-modify-write race between concurrent public readers.
     */
    @Modifying(flushAutomatically = true)
    @Query("UPDATE ResumeShareLink l SET l.viewCount = l.viewCount + 1, l.lastViewedAt = :now WHERE l.id = :id")
    int recordView(@Param("id") UUID id, @Param("now") OffsetDateTime now);
}
