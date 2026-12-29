package com.resumebuilder.repository;

import com.resumebuilder.entity.UserCrmContacts;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface UserCrmContactsRepository extends JpaRepository<UserCrmContacts, UUID> {
}
