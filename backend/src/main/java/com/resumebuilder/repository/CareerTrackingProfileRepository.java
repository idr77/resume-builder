package com.resumebuilder.repository;

import com.resumebuilder.entity.CareerTrackingProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.UUID;

@Repository
public interface CareerTrackingProfileRepository extends JpaRepository<CareerTrackingProfile, UUID> {
}
