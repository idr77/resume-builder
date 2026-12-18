package com.resumebuilder.service;

import com.resumebuilder.entity.Resume;
import com.resumebuilder.entity.ResumeShareLink;
import com.resumebuilder.entity.ResumeVersion;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.FeatureLockedException;
import com.resumebuilder.exception.ShareLinkNotFoundException;
import com.resumebuilder.repository.ResumeShareLinkRepository;
import com.resumebuilder.repository.ResumeVersionRepository;
import com.resumebuilder.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class ResumeShareLinkServiceTest {

    private ResumeShareLinkRepository shareLinkRepository;
    private ResumeVersionRepository versionRepository;
    private UserRepository userRepository;
    private PlanEntitlementsService entitlementsService;
    private ResumeShareLinkService service;

    @BeforeEach
    void setUp() {
        shareLinkRepository = mock(ResumeShareLinkRepository.class);
        versionRepository = mock(ResumeVersionRepository.class);
        userRepository = mock(UserRepository.class);
        entitlementsService = mock(PlanEntitlementsService.class);
        service = new ResumeShareLinkService(
                shareLinkRepository, versionRepository, userRepository, entitlementsService, "https://app.example.com/resume-builder");
        when(shareLinkRepository.save(any(ResumeShareLink.class))).thenAnswer(inv -> {
            ResumeShareLink link = inv.getArgument(0);
            link.setId(UUID.randomUUID());
            return link;
        });
    }

    private ResumeVersion versionFor(User user, UUID versionId, String name) {
        Resume resume = new Resume();
        resume.setId(UUID.randomUUID());
        resume.setUser(user);
        resume.setLanguage("fr");
        ResumeVersion version = new ResumeVersion();
        version.setId(versionId);
        version.setResume(resume);
        version.setVersionName(name);
        version.setResumeData(Map.of("language", "en", "personalInfo", Map.of("fullName", "Ada Lovelace")));
        version.setUpdatedAt(OffsetDateTime.now());
        return version;
    }

    @Test
    void generatesUrlSafeTokenOfAtLeast32Bytes() {
        String token = ResumeShareLinkService.generateToken();
        assertTrue(token.matches("^[A-Za-z0-9_-]+$"));
        assertTrue(token.length() >= 43);
        assertTrue(ResumeShareLinkService.isValidTokenFormat(token));
        assertNotEquals(token, ResumeShareLinkService.generateToken());
    }

    @Test
    void hashesTokenWithSha256HexDigest() {
        String hash = ResumeShareLinkService.hashToken("abc");
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", hash);
        assertEquals(64, hash.length());
    }

    @Test
    void rejectsMalformedTokens() {
        assertFalse(ResumeShareLinkService.isValidTokenFormat(null));
        assertFalse(ResumeShareLinkService.isValidTokenFormat(""));
        assertFalse(ResumeShareLinkService.isValidTokenFormat("short"));
        assertFalse(ResumeShareLinkService.isValidTokenFormat("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/"));
    }

    @Test
    void createShareLinkStoresOnlyHashAndReturnsClearTokenOnce() {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        User user = new User("pro@example.com", "hash");
        user.setId(userId);
        ResumeVersion version = versionFor(user, versionId, "CV Pro");
        when(versionRepository.findByResumeUser_IdAndId(userId, versionId)).thenReturn(Optional.of(version));

        Map<String, Object> result = service.createShareLink(userId, versionId, 7);

        assertNotNull(result.get("id"));
        String token = (String) result.get("token");
        assertTrue(ResumeShareLinkService.isValidTokenFormat(token));
        assertEquals("https://app.example.com/resume-builder/?share=" + token, result.get("url"));
        assertNotNull(result.get("expiresAt"));
        assertNotNull(result.get("createdAt"));

        var captor = org.mockito.ArgumentCaptor.forClass(ResumeShareLink.class);
        verify(shareLinkRepository).save(captor.capture());
        ResumeShareLink saved = captor.getValue();
        assertEquals(ResumeShareLinkService.hashToken(token), saved.getTokenHash());
        assertNotEquals(token, saved.getTokenHash());
        assertEquals(64, saved.getTokenHash().length());
        assertEquals(0, saved.getViewCount());
        assertNotNull(saved.getExpiresAt());
        verify(entitlementsService).assertCanUsePublicShare(userId);
    }

    @Test
    void createShareLinkWithoutExpiryNeverExpires() {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        User user = new User("pro@example.com", "hash");
        user.setId(userId);
        when(versionRepository.findByResumeUser_IdAndId(userId, versionId))
                .thenReturn(Optional.of(versionFor(user, versionId, "CV Pro")));

        Map<String, Object> result = service.createShareLink(userId, versionId, null);
        assertNull(result.get("expiresAt"));
    }

    @Test
    void createShareLinkRejectsVersionNotOwnedByCaller() {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        when(versionRepository.findByResumeUser_IdAndId(userId, versionId)).thenReturn(Optional.empty());

        assertThrows(ShareLinkNotFoundException.class, () -> service.createShareLink(userId, versionId, 7));
        verify(shareLinkRepository, never()).save(any());
    }

    @Test
    void createShareLinkPropagatesFeatureLockedForFreeUsers() {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        doThrow(new FeatureLockedException("FEATURE_REQUIRES_PRO", "public_share",
                "Le partage public est réservé au plan Pro."))
                .when(entitlementsService).assertCanUsePublicShare(userId);

        FeatureLockedException ex = assertThrows(FeatureLockedException.class,
                () -> service.createShareLink(userId, versionId, 7));
        assertEquals("FEATURE_REQUIRES_PRO", ex.getCode());
        assertEquals("public_share", ex.getFeature());
        verify(versionRepository, never()).findByResumeUser_IdAndId(any(), any());
        verify(shareLinkRepository, never()).save(any());
    }

    @Test
    void createShareLinkRejectsExcessiveExpiry() {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        assertThrows(IllegalArgumentException.class,
                () -> service.createShareLink(userId, versionId, ResumeShareLinkService.MAX_EXPIRY_DAYS + 1));
    }

    @Test
    void listActiveLinksMapsVersionNameAndCounters() {
        UUID userId = UUID.randomUUID();
        User user = new User("pro@example.com", "hash");
        user.setId(userId);
        ResumeVersion version = versionFor(user, UUID.randomUUID(), "CV Pro");
        ResumeShareLink link = new ResumeShareLink();
        link.setId(UUID.randomUUID());
        link.setUser(user);
        link.setResumeVersion(version);
        link.setCreatedAt(OffsetDateTime.now().minusDays(1));
        link.setViewCount(4);
        when(shareLinkRepository.findActiveByUserId(eq(userId), any(OffsetDateTime.class)))
                .thenReturn(List.of(link));

        List<Map<String, Object>> links = service.listActiveLinks(userId);

        assertEquals(1, links.size());
        assertEquals(link.getId().toString(), links.get(0).get("id"));
        assertEquals("CV Pro", links.get(0).get("versionName"));
        assertEquals(version.getId().toString(), links.get(0).get("resumeVersionId"));
        assertEquals(4, links.get(0).get("viewCount"));
    }

    @Test
    void revokeLinkRequiresOwnership() {
        UUID userId = UUID.randomUUID();
        UUID linkId = UUID.randomUUID();
        when(shareLinkRepository.findByIdAndUserId(linkId, userId)).thenReturn(Optional.empty());
        assertFalse(service.revokeLink(userId, linkId));
        verify(shareLinkRepository, never()).save(any());

        ResumeShareLink link = new ResumeShareLink();
        link.setId(linkId);
        when(shareLinkRepository.findByIdAndUserId(linkId, userId)).thenReturn(Optional.of(link));
        assertTrue(service.revokeLink(userId, linkId));
        assertNotNull(link.getRevokedAt());
        verify(shareLinkRepository).save(link);
    }

    @Test
    void resolvePublicShareReturnsResumeDataAndRecordsView() {
        User user = new User("pro@example.com", "hash");
        UUID versionId = UUID.randomUUID();
        ResumeVersion version = versionFor(user, versionId, "CV Public");
        ResumeShareLink link = new ResumeShareLink();
        link.setId(UUID.randomUUID());
        link.setUser(user);
        link.setResumeVersion(version);
        link.setCreatedAt(OffsetDateTime.now());
        String token = ResumeShareLinkService.generateToken();
        link.setTokenHash(ResumeShareLinkService.hashToken(token));

        when(shareLinkRepository.findByTokenHash(ResumeShareLinkService.hashToken(token)))
                .thenReturn(Optional.of(link));
        when(shareLinkRepository.recordView(eq(link.getId()), any(OffsetDateTime.class))).thenReturn(1);

        Map<String, Object> result = service.resolvePublicShare(token);

        assertEquals("CV Public", result.get("name"));
        assertEquals("en", result.get("language"));
        assertNotNull(result.get("resumeData"));
        assertTrue(result.containsKey("expiresAt"));
        assertNotNull(result.get("updatedAt"));
        assertFalse(result.containsKey("email"));
        assertFalse(result.containsKey("userId"));
        verify(shareLinkRepository).recordView(eq(link.getId()), any(OffsetDateTime.class));
    }

    @Test
    void resolvePublicShareRejectsUnknownRevokedExpiredAndMalformedTokensGenerically() {
        String token = ResumeShareLinkService.generateToken();
        String hash = ResumeShareLinkService.hashToken(token);

        when(shareLinkRepository.findByTokenHash(hash)).thenReturn(Optional.empty());
        ShareLinkNotFoundException unknown = assertThrows(ShareLinkNotFoundException.class,
                () -> service.resolvePublicShare(token));
        assertEquals(ResumeShareLinkService.GENERIC_NOT_FOUND_MESSAGE, unknown.getMessage());

        assertThrows(ShareLinkNotFoundException.class, () -> service.resolvePublicShare("not-a-token"));

        User user = new User("pro@example.com", "hash");
        ResumeVersion version = versionFor(user, UUID.randomUUID(), "CV Public");

        ResumeShareLink revoked = new ResumeShareLink();
        revoked.setId(UUID.randomUUID());
        revoked.setResumeVersion(version);
        revoked.setRevokedAt(OffsetDateTime.now());
        revoked.setTokenHash(hash);
        when(shareLinkRepository.findByTokenHash(hash)).thenReturn(Optional.of(revoked));
        ShareLinkNotFoundException revokedEx = assertThrows(ShareLinkNotFoundException.class,
                () -> service.resolvePublicShare(token));
        assertEquals(ResumeShareLinkService.GENERIC_NOT_FOUND_MESSAGE, revokedEx.getMessage());

        ResumeShareLink expired = new ResumeShareLink();
        expired.setId(UUID.randomUUID());
        expired.setResumeVersion(version);
        expired.setExpiresAt(OffsetDateTime.now().minusMinutes(1));
        expired.setTokenHash(hash);
        when(shareLinkRepository.findByTokenHash(hash)).thenReturn(Optional.of(expired));
        assertThrows(ShareLinkNotFoundException.class, () -> service.resolvePublicShare(token));

        verify(shareLinkRepository, never()).recordView(any(), any());
    }
}
