package com.resumebuilder;

import com.resumebuilder.entity.User;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.AccountService;
import com.resumebuilder.service.JobSearchToolkitService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Persistence-level integration test for EPIC-F9 toolkit sync tables (US-F65)
 * on H2/PostgreSQL mode: round-trip CRUD, partial updates, language isolation,
 * multi-user isolation, and GDPR export coverage.
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class JobSearchToolkitIntegrationTest {

    @Autowired private JobSearchToolkitService toolkitService;
    @Autowired private AccountService accountService;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private EntityManager entityManager;

    private User newUser(String email) {
        return userRepository.save(new User(email, passwordEncoder.encode("Secret123!")));
    }

    @Test
    @SuppressWarnings("unchecked")
    void returnsEmptyDefaultsForNewUser() {
        User user = newUser("toolkit-empty@example.com");

        Map<String, Object> snapshot = toolkitService.getToolkitSnapshot(user.getId());

        assertThat((List<Object>) snapshot.get("wishlistOffers")).isEmpty();
        assertThat((List<Object>) snapshot.get("contacts")).isEmpty();
        assertThat((List<Object>) snapshot.get("messageTemplatesFr")).isEmpty();
        assertThat((List<Object>) snapshot.get("messageTemplatesEn")).isEmpty();
        assertThat((Map<String, Object>) snapshot.get("interviewSimulatorSessions")).isEmpty();

        Map<String, Object> updatedAt = (Map<String, Object>) snapshot.get("updatedAt");
        assertThat(updatedAt)
                .containsEntry("wishlistOffers", null)
                .containsEntry("contacts", null)
                .containsEntry("messageTemplates", null)
                .containsEntry("interviewSimulatorSessions", null);
    }

    @Test
    @SuppressWarnings("unchecked")
    void roundTripsAllFourModulesWithIsolationAndPartialUpdates() {
        User alice = newUser("toolkit-alice@example.com");
        User bob = newUser("toolkit-bob@example.com");
        UUID aliceId = alice.getId();
        UUID bobId = bob.getId();

        toolkitService.saveWishlistOffers(aliceId, List.of(
                Map.of("id", "offer-1", "title", "Backend Engineer", "company", "Acme")
        ));
        toolkitService.saveContacts(aliceId, List.of(
                Map.of("id", "contact-1", "name", "Claire", "company", "Acme")
        ));
        toolkitService.saveMessageTemplatesForLanguage(aliceId, "fr", List.of(
                Map.of("id", "tpl-fr-1", "title", "Relance")
        ));
        toolkitService.saveInterviewSimulatorSessions(aliceId, Map.of(
                "app-1", Map.of("role", "Backend Engineer", "score", 92)
        ));

        entityManager.flush();
        entityManager.clear();

        // Update EN templates only; FR templates must stay intact.
        toolkitService.saveMessageTemplatesForLanguage(aliceId, "en", List.of(
                Map.of("id", "tpl-en-1", "title", "Follow-up")
        ));

        // Partial batch upsert: update wishlist only, pass null for contacts -> contacts must stay intact.
        Map<String, Object> patch = new LinkedHashMap<>();
        patch.put("wishlistOffers", List.of(
                Map.of("id", "offer-2", "title", "Staff Engineer", "company", "Beta")
        ));
        patch.put("contacts", null);
        toolkitService.saveToolkitSnapshot(aliceId, patch);

        // Bob has completely separate data.
        toolkitService.saveWishlistOffers(bobId, List.of(
                Map.of("id", "bob-offer", "title", "Designer")
        ));

        entityManager.flush();
        entityManager.clear();

        Map<String, Object> aliceSnapshot = toolkitService.getToolkitSnapshot(aliceId);
        List<Map<String, Object>> aliceOffers = (List<Map<String, Object>>) aliceSnapshot.get("wishlistOffers");
        assertThat(aliceOffers).hasSize(1);
        assertThat(aliceOffers.get(0)).containsEntry("id", "offer-2");

        List<Map<String, Object>> aliceContacts = (List<Map<String, Object>>) aliceSnapshot.get("contacts");
        assertThat(aliceContacts).hasSize(1);
        assertThat(aliceContacts.get(0)).containsEntry("id", "contact-1");

        List<Map<String, Object>> aliceFr = (List<Map<String, Object>>) aliceSnapshot.get("messageTemplatesFr");
        List<Map<String, Object>> aliceEn = (List<Map<String, Object>>) aliceSnapshot.get("messageTemplatesEn");
        assertThat(aliceFr).hasSize(1).first().extracting(m -> m.get("id")).isEqualTo("tpl-fr-1");
        assertThat(aliceEn).hasSize(1).first().extracting(m -> m.get("id")).isEqualTo("tpl-en-1");

        Map<String, Object> aliceSessions = (Map<String, Object>) aliceSnapshot.get("interviewSimulatorSessions");
        assertThat(aliceSessions).containsKey("app-1");

        Map<String, Object> aliceUpdatedAt = (Map<String, Object>) aliceSnapshot.get("updatedAt");
        assertThat(aliceUpdatedAt.get("wishlistOffers")).isNotNull();
        assertThat(aliceUpdatedAt.get("contacts")).isNotNull();
        assertThat(aliceUpdatedAt.get("messageTemplates")).isNotNull();
        assertThat(aliceUpdatedAt.get("interviewSimulatorSessions")).isNotNull();

        // Bob isolation
        Map<String, Object> bobSnapshot = toolkitService.getToolkitSnapshot(bobId);
        List<Map<String, Object>> bobOffers = (List<Map<String, Object>>) bobSnapshot.get("wishlistOffers");
        assertThat(bobOffers).hasSize(1);
        assertThat(bobOffers.get(0)).containsEntry("id", "bob-offer");
        assertThat((List<Object>) bobSnapshot.get("contacts")).isEmpty();
        assertThat((List<Object>) bobSnapshot.get("messageTemplatesFr")).isEmpty();
        assertThat((List<Object>) bobSnapshot.get("messageTemplatesEn")).isEmpty();
        assertThat((Map<String, Object>) bobSnapshot.get("interviewSimulatorSessions")).isEmpty();

        // GDPR export includes all 4 toolkit modules
        Map<String, Object> export = accountService.exportAccountData(aliceId);
        assertThat(export).containsKeys(
                "wishlistOffers", "contacts", "messageTemplates", "interviewSimulatorSessions");
        assertThat((List<Map<String, Object>>) export.get("wishlistOffers"))
                .hasSize(1).first().extracting(m -> m.get("id")).isEqualTo("offer-2");
        assertThat((List<Map<String, Object>>) export.get("contacts"))
                .hasSize(1).first().extracting(m -> m.get("id")).isEqualTo("contact-1");
        Map<String, Object> exportedMessages = (Map<String, Object>) export.get("messageTemplates");
        assertThat((List<Map<String, Object>>) exportedMessages.get("fr"))
                .hasSize(1).first().extracting(m -> m.get("id")).isEqualTo("tpl-fr-1");
        assertThat((List<Map<String, Object>>) exportedMessages.get("en"))
                .hasSize(1).first().extracting(m -> m.get("id")).isEqualTo("tpl-en-1");
        assertThat((Map<String, Object>) export.get("interviewSimulatorSessions")).containsKey("app-1");
    }

    @Test
    void rejectsUnsupportedLanguageAndInvalidBatchTypes() {
        User user = newUser("toolkit-invalid@example.com");

        assertThatThrownBy(() -> toolkitService.saveMessageTemplatesForLanguage(user.getId(), "es", List.of()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsupported language");

        assertThatThrownBy(() -> toolkitService.saveToolkitSnapshot(
                user.getId(),
                Map.of("interviewSimulatorSessions", List.of("not-a-map"))
        ))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("interviewSimulatorSessions");
    }
}
