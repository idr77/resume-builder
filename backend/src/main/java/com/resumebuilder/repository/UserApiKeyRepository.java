package com.resumebuilder.repository;

import com.resumebuilder.entity.UserApiKey;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserApiKeyRepository extends JpaRepository<UserApiKey, UUID> {
    List<UserApiKey> findByUserId(UUID userId);
    Optional<UserApiKey> findByUserIdAndProvider(UUID userId, String provider);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM UserApiKey k WHERE k.user.id = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
