package com.resumebuilder.repository;

import com.resumebuilder.entity.InterviewStep;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.UUID;

@Repository
public interface InterviewStepRepository extends JpaRepository<InterviewStep, UUID> {
    List<InterviewStep> findByApplicationId(UUID applicationId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM InterviewStep s WHERE s.application.user.id = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
