package com.resumebuilder.service;

import com.resumebuilder.dto.EntitlementsResponse;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.exception.FeatureLockedException;
import com.resumebuilder.repository.UserApiKeyRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PlanEntitlementsServiceTest {

    private UserRepository userRepository;
    private UserTokensQuotaRepository quotaRepository;
    private UserApiKeyRepository apiKeyRepository;
    private PlanEntitlementsService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        quotaRepository = mock(UserTokensQuotaRepository.class);
        apiKeyRepository = mock(UserApiKeyRepository.class);
        service = new PlanEntitlementsService(userRepository, quotaRepository, apiKeyRepository);

        ReflectionTestUtils.setField(service, "freemiumEnabled", true);
        ReflectionTestUtils.setField(service, "freeGlobalAiEnabled", true);
        ReflectionTestUtils.setField(service, "freeTokenAllowance", 30000);
        ReflectionTestUtils.setField(service, "proTokenAllowance", 500000);
        ReflectionTestUtils.setField(service, "freeMaxVersions", 2);
        ReflectionTestUtils.setField(service, "freeMaxApplications", 5);
        ReflectionTestUtils.setField(service, "adminEmailsRaw", "admin@example.com");
        ReflectionTestUtils.setField(service, "stripeSecretKey", "");
    }

    @Test
    void freeUserShouldBeBlockedOnProFeaturesModelsAndResourceLimits() {
        UUID userId = UUID.randomUUID();
        User user = new User("free@example.com", "hash");
        user.setId(userId);
        UserTokensQuota quota = new UserTokensQuota(user, 30000, "FREE");

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(quotaRepository.findByUserId(userId)).thenReturn(Optional.of(quota));
        when(apiKeyRepository.findByUserId(userId)).thenReturn(List.of());

        EntitlementsResponse ent = service.getEntitlements(userId);
        assertEquals("FREE", ent.planTier());
        assertFalse(ent.effectivePro());
        assertFalse(ent.admin());
        assertEquals(2, ent.maxVersions());
        assertEquals(5, ent.maxApplications());
        assertEquals(List.of("classic"), ent.allowedTemplates());

        // Basic AI feature & model allowed
        assertDoesNotThrow(() -> service.assertCanUseAiFeature(userId, "ATS_EXTRACT", "gemini-4-hydrogen", false));
        assertDoesNotThrow(() -> service.assertCanCreateVersion(userId, 1));
        assertDoesNotThrow(() -> service.assertCanCreateApplication(userId, 4));
        assertFalse(ent.features().get("public_share"));
        assertFalse(ent.features().get("toolkit_cloud_sync"));
        assertFalse(ent.features().get("skill_gap_analysis"));

        // Option A: Pro features, multimodal attachments & advanced models blocked
        assertThrows(FeatureLockedException.class, () -> service.assertCanUsePublicShare(userId));
        FeatureLockedException toolkitLocked = assertThrows(
                FeatureLockedException.class,
                () -> service.assertCanUseToolkitCloudSync(userId)
        );
        assertEquals("toolkit_cloud_sync", toolkitLocked.getFeature());
        assertThrows(FeatureLockedException.class,
                () -> service.assertCanUseAiFeature(userId, "GLOBAL_OPTIMIZE", "gemini-4-hydrogen", false));
        assertThrows(FeatureLockedException.class,
                () -> service.assertCanUseAiFeature(userId, "CHAT_BASIC", "gemini-4-hydrogen", true));
        assertThrows(FeatureLockedException.class,
                () -> service.assertCanUseAiFeature(userId, "ATS_EXTRACT", "gemini-4-argon", false));
        assertThrows(FeatureLockedException.class,
                () -> service.assertCanCreateVersion(userId, 2));
        assertThrows(FeatureLockedException.class,
                () -> service.assertCanCreateApplication(userId, 5));
    }

    @Test
    void configuredAdminEmailShouldBePromotedToAdminAndComplimentaryPro() {
        UUID adminId = UUID.randomUUID();
        User admin = new User("admin@example.com", "hash");
        admin.setId(adminId);
        UserTokensQuota quota = new UserTokensQuota(admin, 30000, "FREE");

        when(userRepository.findById(adminId)).thenReturn(Optional.of(admin));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(quotaRepository.findByUserId(adminId)).thenReturn(Optional.of(quota));
        when(quotaRepository.save(any(UserTokensQuota.class))).thenAnswer(inv -> inv.getArgument(0));
        when(apiKeyRepository.findByUserId(adminId)).thenReturn(List.of());

        EntitlementsResponse ent = service.getEntitlements(adminId);
        assertTrue(ent.admin());
        assertTrue(ent.effectivePro());
        assertTrue(ent.grantedByAdmin());
        assertEquals("PRO", ent.planTier());
        assertEquals("COMPLIMENTARY", ent.billingCycle());
        assertEquals(PlanEntitlementsService.UNLIMITED, ent.maxVersions());
        assertEquals(PlanEntitlementsService.UNLIMITED, ent.maxApplications());
        assertEquals(500000, ent.tokenBalance());

        assertDoesNotThrow(() -> service.assertCanUseAiFeature(adminId, "GLOBAL_OPTIMIZE", "gemini-4-argon", true));
        assertDoesNotThrow(() -> service.assertCanCreateVersion(adminId, 99));
        assertDoesNotThrow(() -> service.assertCanUsePublicShare(adminId));
        assertTrue(ent.features().get("public_share"));
        assertDoesNotThrow(() -> service.assertCanUseToolkitCloudSync(adminId));
        assertTrue(ent.features().get("toolkit_cloud_sync"));
        assertTrue(ent.features().get("skill_gap_analysis"));
    }

    @Test
    void whenFreemiumDisabledAllFeaturesAreUnlocked() {
        ReflectionTestUtils.setField(service, "freemiumEnabled", false);
        UUID userId = UUID.randomUUID();
        User user = new User("selfhost@example.com", "hash");
        user.setId(userId);
        UserTokensQuota quota = new UserTokensQuota(user, 30000, "FREE");

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(quotaRepository.findByUserId(userId)).thenReturn(Optional.of(quota));
        when(apiKeyRepository.findByUserId(userId)).thenReturn(List.of());

        EntitlementsResponse ent = service.getEntitlements(userId);
        assertFalse(ent.freemiumEnabled());
        assertTrue(ent.effectivePro());
        assertDoesNotThrow(() -> service.assertCanCreateVersion(userId, 100));
        assertDoesNotThrow(() -> service.assertCanUseAiFeature(userId, "INTERVIEW_PREP", "gemini-4-argon", true));
        assertDoesNotThrow(() -> service.assertCanUsePublicShare(userId));
        assertDoesNotThrow(() -> service.assertCanUseToolkitCloudSync(userId));
        assertTrue(ent.features().get("toolkit_cloud_sync"));
        assertTrue(ent.features().get("skill_gap_analysis"));
    }
}
