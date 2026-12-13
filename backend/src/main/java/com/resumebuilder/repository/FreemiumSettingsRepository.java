package com.resumebuilder.repository;

import com.resumebuilder.entity.FreemiumSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FreemiumSettingsRepository extends JpaRepository<FreemiumSettings, Integer> {
}
