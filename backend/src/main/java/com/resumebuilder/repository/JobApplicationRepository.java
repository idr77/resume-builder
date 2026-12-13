package com.resumebuilder.repository;

import com.resumebuilder.entity.JobApplication;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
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
}
