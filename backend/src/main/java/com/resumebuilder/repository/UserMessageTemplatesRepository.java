package com.resumebuilder.repository;

import com.resumebuilder.entity.UserMessageTemplates;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface UserMessageTemplatesRepository extends JpaRepository<UserMessageTemplates, UUID> {
}
