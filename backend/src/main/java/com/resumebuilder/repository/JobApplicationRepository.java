package com.resumebuilder.repository;

import com.resumebuilder.entity.JobApplication;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface JobApplicationRepository extends JpaRepository<JobApplication, UUID> {
    @EntityGraph(attributePaths = "interviewSteps")
    List<JobApplication> findByUserId(UUID userId);

    @EntityGraph(attributePaths = "interviewSteps")
    List<JobApplication> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @EntityGraph(attributePaths = "interviewSteps")
    Optional<JobApplication> findByUserIdAndId(UUID userId, UUID id);

    long countByUserId(UUID userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM JobApplication a WHERE a.user.id = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);

    @EntityGraph(attributePaths = "user")
    @Query("SELECT a FROM JobApplication a WHERE a.status IN :statuses AND a.nextFollowUpDate IS NOT NULL")
    List<JobApplication> findWithFollowUpDateByStatusIn(@Param("statuses") Collection<String> statuses);
}
