package com.resumebuilder;

import com.resumebuilder.entity.Resume;
import com.resumebuilder.entity.ResumeShareLink;
import com.resumebuilder.entity.ResumeVersion;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.ShareLinkNotFoundException;
import com.resumebuilder.repository.ResumeRepository;
import com.resumebuilder.repository.ResumeShareLinkRepository;
import com.resumebuilder.repository.ResumeVersionRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.AccountService;
import com.resumebuilder.service.ResumeShareLinkService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Persistence-level integration test for public resume share links (lot 15) on H2/PostgreSQL mode:
 * hash-only storage, view counter increment, expiry/revocation, ownership and ON DELETE CASCADEs.
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ResumeShareLinkIntegrationTest {

    @Autowired private ResumeShareLinkService shareLinkService;
    @Autowired private ResumeShareLinkRepository shareLinkRepository;
    @Autowired private ResumeVersionRepository versionRepository;
    @Autowired private ResumeRepository resumeRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private AccountService accountService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private EntityManager entityManager;

    private User newUser(String email) {
        return userRepository.save(new User(email, passwordEncoder.encode("Secret123!")));
    }

    private ResumeVersion newVersion(User user, String name) {
        Resume resume = new Resume();
        resume.setUser(user);
        resume.setTitle("CV " + name);
        resume.setLanguage("fr");
        resume.setStyleSettings(Map.of());
        resume = resumeRepository.save(resume);

        ResumeVersion version = new ResumeVersion();
        version.setResume(resume);
        version.setVersionName(name);
        version.setResumeData(Map.of(
                "language", "fr",
                "personalInfo", Map.of("fullName", "Ada Lovelace", "email", "ada@example.com")));
        return versionRepository.save(version);
    }

    @Test
    void createsHashedLinkResolvesItAndIncrementsViewCountAtomically() {
        User owner = newUser("owner@example.com");
        ResumeVersion version = newVersion(owner, "CV Public");

        Map<String, Object> created = shareLinkService.createShareLink(owner.getId(), version.getId(), 7);
        String token = (String) created.get("token");
        UUID linkId = UUID.fromString((String) created.get("id"));

        entityManager.flush();
        entityManager.clear();

        ResumeShareLink stored = shareLinkRepository.findById(linkId).orElseThrow();
        assertThat(stored.getTokenHash()).isEqualTo(ResumeShareLinkService.hashToken(token));
        assertThat(stored.getTokenHash()).hasSize(64);
        assertThat(stored.getTokenHash()).isNotEqualTo(token);
        assertThat(stored.getViewCount()).isZero();
        assertThat(stored.getExpiresAt()).isAfter(OffsetDateTime.now());

        Map<String, Object> first = shareLinkService.resolvePublicShare(token);
        assertThat(first.get("name")).isEqualTo("CV Public");
        assertThat(first.get("language")).isEqualTo("fr");
        assertThat(first).doesNotContainKeys("email", "userId");

        entityManager.flush();
        entityManager.clear();
        ResumeShareLink afterFirst = shareLinkRepository.findById(linkId).orElseThrow();
        assertThat(afterFirst.getViewCount()).isEqualTo(1);
        assertThat(afterFirst.getLastViewedAt()).isNotNull();

        shareLinkService.resolvePublicShare(token);
        entityManager.flush();
        entityManager.clear();
        assertThat(shareLinkRepository.findById(linkId).orElseThrow().getViewCount()).isEqualTo(2);
    }

    @Test
    void expiredRevokedAndUnknownLinksAreRejectedGenerically() {
        User owner = newUser("expired@example.com");
        ResumeVersion version = newVersion(owner, "CV Expire");

        Map<String, Object> created = shareLinkService.createShareLink(owner.getId(), version.getId(), 7);
        String token = (String) created.get("token");
        UUID linkId = UUID.fromString((String) created.get("id"));
        entityManager.flush();
        entityManager.clear();

        // Expire the link
        ResumeShareLink link = shareLinkRepository.findById(linkId).orElseThrow();
        link.setExpiresAt(OffsetDateTime.now().minusMinutes(1));
        shareLinkRepository.save(link);
        entityManager.flush();
        entityManager.clear();

        assertThatThrownBy(() -> shareLinkService.resolvePublicShare(token))
                .isInstanceOf(ShareLinkNotFoundException.class)
                .hasMessage(ResumeShareLinkService.GENERIC_NOT_FOUND_MESSAGE);

        // Revoke it (expiry removed so only revocation causes rejection)
        ResumeShareLink expiredLink = shareLinkRepository.findById(linkId).orElseThrow();
        expiredLink.setExpiresAt(null);
        expiredLink.setRevokedAt(OffsetDateTime.now());
        shareLinkRepository.save(expiredLink);
        entityManager.flush();
        entityManager.clear();

        assertThatThrownBy(() -> shareLinkService.resolvePublicShare(token))
                .isInstanceOf(ShareLinkNotFoundException.class)
                .hasMessage(ResumeShareLinkService.GENERIC_NOT_FOUND_MESSAGE);

        // Unknown token
        assertThatThrownBy(() -> shareLinkService.resolvePublicShare(ResumeShareLinkService.generateToken()))
                .isInstanceOf(ShareLinkNotFoundException.class)
                .hasMessage(ResumeShareLinkService.GENERIC_NOT_FOUND_MESSAGE);
    }

    @Test
    void nonOwnerCannotCreateOrRevokeLink() {
        User owner = newUser("owner2@example.com");
        User intruder = newUser("intruder@example.com");
        ResumeVersion version = newVersion(owner, "CV Prive");

        assertThatThrownBy(() -> shareLinkService.createShareLink(intruder.getId(), version.getId(), 7))
                .isInstanceOf(ShareLinkNotFoundException.class);

        Map<String, Object> created = shareLinkService.createShareLink(owner.getId(), version.getId(), null);
        UUID linkId = UUID.fromString((String) created.get("id"));
        assertThat(created.get("expiresAt")).isNull();
        entityManager.flush();
        entityManager.clear();

        assertThat(shareLinkService.revokeLink(intruder.getId(), linkId)).isFalse();
        assertThat(shareLinkRepository.findById(linkId).orElseThrow().getRevokedAt()).isNull();

        assertThat(shareLinkService.revokeLink(owner.getId(), linkId)).isTrue();
        entityManager.flush();
        entityManager.clear();
        assertThat(shareLinkRepository.findById(linkId).orElseThrow().getRevokedAt()).isNotNull();
        assertThat(shareLinkService.listActiveLinks(owner.getId())).isEmpty();
    }

    @Test
    void deletingResumeVersionCascadesToShareLinks() {
        User owner = newUser("cascade-version@example.com");
        ResumeVersion version = newVersion(owner, "CV Supprime");
        UUID versionId = version.getId();

        Map<String, Object> created = shareLinkService.createShareLink(owner.getId(), versionId, 30);
        UUID linkId = UUID.fromString((String) created.get("id"));
        entityManager.flush();
        entityManager.clear();

        versionRepository.deleteById(versionId);
        entityManager.flush();
        entityManager.clear();

        assertThat(shareLinkRepository.findById(linkId)).isEmpty();
        assertThat(shareLinkRepository.countByResumeVersionId(versionId)).isZero();
    }

    @Test
    void deletingAccountCascadesToShareLinks() {
        User victim = newUser("cascade-account@example.com");
        ResumeVersion version = newVersion(victim, "CV Compte");
        UUID victimId = victim.getId();

        Map<String, Object> created = shareLinkService.createShareLink(victimId, version.getId(), 30);
        UUID linkId = UUID.fromString((String) created.get("id"));
        String token = (String) created.get("token");
        entityManager.flush();
        entityManager.clear();

        accountService.deleteAccount(victimId, "Secret123!");
        entityManager.flush();
        entityManager.clear();

        assertThat(shareLinkRepository.findById(linkId)).isEmpty();
        assertThat(shareLinkRepository.countByUserId(victimId)).isZero();
        assertThatThrownBy(() -> shareLinkService.resolvePublicShare(token))
                .isInstanceOf(ShareLinkNotFoundException.class);
    }
}
