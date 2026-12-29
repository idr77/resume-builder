package com.resumebuilder.service;

import com.resumebuilder.entity.AiChatMessage;
import com.resumebuilder.entity.AiChatSession;
import com.resumebuilder.entity.CareerTrackingProfile;
import com.resumebuilder.entity.InterviewStep;
import com.resumebuilder.entity.JobApplication;
import com.resumebuilder.entity.Resume;
import com.resumebuilder.entity.ResumeVersion;
import com.resumebuilder.entity.TokenUsageLog;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserApiKey;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.AiChatMessageRepository;
import com.resumebuilder.repository.AiChatSessionRepository;
import com.resumebuilder.repository.CareerTrackingProfileRepository;
import com.resumebuilder.repository.InterviewStepRepository;
import com.resumebuilder.repository.JobApplicationRepository;
import com.resumebuilder.repository.PasswordResetTokenRepository;
import com.resumebuilder.repository.RefreshTokenRepository;
import com.resumebuilder.repository.ResumeRepository;
import com.resumebuilder.repository.ResumeVersionRepository;
import com.resumebuilder.repository.TokenUsageLogRepository;
import com.resumebuilder.repository.UserApiKeyRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AccountServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private ResumeRepository resumeRepository;
    @Mock private ResumeVersionRepository resumeVersionRepository;
    @Mock private JobApplicationRepository applicationRepository;
    @Mock private InterviewStepRepository interviewStepRepository;
    @Mock private CareerTrackingProfileRepository careerProfileRepository;
    @Mock private AiChatSessionRepository chatSessionRepository;
    @Mock private AiChatMessageRepository chatMessageRepository;
    @Mock private UserApiKeyRepository apiKeyRepository;
    @Mock private UserTokensQuotaRepository quotaRepository;
    @Mock private TokenUsageLogRepository tokenUsageLogRepository;
    @Mock private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private RefreshTokenService refreshTokenService;
    @Mock private JobSearchToolkitService jobSearchToolkitService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private AccountService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new AccountService(
                userRepository,
                resumeRepository,
                resumeVersionRepository,
                applicationRepository,
                interviewStepRepository,
                careerProfileRepository,
                chatSessionRepository,
                chatMessageRepository,
                apiKeyRepository,
                quotaRepository,
                tokenUsageLogRepository,
                passwordResetTokenRepository,
                refreshTokenRepository,
                refreshTokenService,
                jobSearchToolkitService,
                passwordEncoder
        );
        user = new User("camille@example.com", passwordEncoder.encode("Secret123!"));
        user.setId(UUID.randomUUID());
        user.setCreatedAt(OffsetDateTime.now());
        user.setUpdatedAt(OffsetDateTime.now());
    }

    @Test
    @SuppressWarnings("unchecked")
    void exportContainsAllUserSectionsAndNeverExposesSecrets() throws Exception {
        UUID userId = user.getId();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        Resume resume = new Resume();
        resume.setId(UUID.randomUUID());
        resume.setUser(user);
        resume.setTitle("CV Principal");
        resume.setStyleSettings(Map.of("template", "classic"));
        when(resumeRepository.findByUserId(userId)).thenReturn(List.of(resume));

        ResumeVersion version = new ResumeVersion();
        version.setId(UUID.randomUUID());
        version.setResume(resume);
        version.setVersionName("Version A");
        version.setResumeData(Map.of("personalInfo", Map.of("fullName", "Camille Martin")));
        version.setIsLocked(true);
        when(resumeVersionRepository.findByResumeUser_Id(userId)).thenReturn(List.of(version));

        InterviewStep step = new InterviewStep();
        step.setId(UUID.randomUUID());
        step.setTitle("Entretien RH");
        step.setNotes("Notes RH");
        JobApplication application = new JobApplication();
        application.setId(UUID.randomUUID());
        application.setCompanyName("Acme");
        application.setRoleTitle("Dev");
        application.setAppliedDate("2026-12-01");
        application.setInterviewSteps(List.of(step));
        when(applicationRepository.findByUserId(userId)).thenReturn(List.of(application));

        CareerTrackingProfile profile = new CareerTrackingProfile();
        profile.setUserId(userId);
        profile.setCareerTracking(Map.of("targetRole", "Lead"));
        when(careerProfileRepository.findById(userId)).thenReturn(Optional.of(profile));

        AiChatSession session = new AiChatSession();
        session.setId(UUID.randomUUID());
        session.setUserId(userId);
        session.setTitle("Prep");
        when(chatSessionRepository.findByUserIdOrderByUpdatedAtDesc(userId)).thenReturn(List.of(session));
        AiChatMessage message = new AiChatMessage();
        message.setId(UUID.randomUUID());
        message.setSessionId(session.getId());
        message.setRole("user");
        message.setContent("Bonjour");
        when(chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(session.getId())).thenReturn(List.of(message));

        UserTokensQuota quota = new UserTokensQuota(user, 12345, "PRO");
        quota.setPlanTier("PRO");
        when(quotaRepository.findById(userId)).thenReturn(Optional.of(quota));

        TokenUsageLog usage = new TokenUsageLog(user, "GLOBAL_OPTIMIZE", "GEMINI", 420);
        usage.setCreatedAt(OffsetDateTime.now());
        when(tokenUsageLogRepository.findByUserId(userId)).thenReturn(List.of(usage));

        UserApiKey apiKey = new UserApiKey();
        apiKey.setId(UUID.randomUUID());
        apiKey.setUser(user);
        apiKey.setProvider("GEMINI");
        apiKey.setEncryptedApiKey("SUPER_SECRET_CIPHERTEXT");
        apiKey.setEncryptionIv("SUPER_SECRET_IV");
        when(apiKeyRepository.findByUserId(userId)).thenReturn(List.of(apiKey));

        when(jobSearchToolkitService.buildGdprExportSections(userId)).thenReturn(Map.of(
                "wishlistOffers", List.of(Map.of("id", "offer-1", "title", "Staff Engineer")),
                "contacts", List.of(Map.of("id", "contact-1", "name", "Alice")),
                "messageTemplates", Map.of(
                        "fr", List.of(Map.of("id", "tpl-fr-1")),
                        "en", List.of(Map.of("id", "tpl-en-1"))
                ),
                "interviewSimulatorSessions", Map.of("session-1", Map.of("score", 85))
        ));

        Map<String, Object> export = service.exportAccountData(userId);

        assertThat(export).containsKeys(
                "exportedAt", "user", "resumes", "resumeVersions", "applications",
                "careerTracking", "chatSessions", "subscription", "tokenUsageLogs", "apiKeys",
                "wishlistOffers", "contacts", "messageTemplates", "interviewSimulatorSessions");
        assertThat((Map<String, Object>) export.get("messageTemplates"))
                .containsKeys("fr", "en");
        assertThat((List<Object>) export.get("wishlistOffers")).hasSize(1);
        assertThat((List<Object>) export.get("contacts")).hasSize(1);
        assertThat((Map<String, Object>) export.get("interviewSimulatorSessions")).containsKey("session-1");
        assertThat((Map<String, Object>) export.get("user"))
                .containsEntry("email", "camille@example.com")
                .doesNotContainKey("passwordHash");
        List<Map<String, Object>> apiKeys = (List<Map<String, Object>>) export.get("apiKeys");
        assertThat(apiKeys).hasSize(1);
        assertThat(apiKeys.get(0))
                .containsOnlyKeys("id", "provider", "createdAt", "updatedAt")
                .containsEntry("provider", "GEMINI");

        String serialized = String.valueOf(export);
        assertThat(serialized).contains("camille@example.com", "CV Principal", "Version A", "Acme", "Prep", "Bonjour");
        assertThat(serialized).doesNotContain("SUPER_SECRET_CIPHERTEXT", "SUPER_SECRET_IV");
        assertThat(serialized).doesNotContain(user.getPasswordHash());
        assertThat(serialized).doesNotContain("passwordResetTokens", "refreshTokens", "encryptedApiKey", "encryptionIv");
    }

    @Test
    void deleteRejectsWrongPasswordAndTouchesNothing() {
        UUID userId = user.getId();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> service.deleteAccount(userId, "WrongPassword"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Mot de passe incorrect");

        verify(interviewStepRepository, never()).deleteAllByUserId(userId);
        verify(applicationRepository, never()).deleteAllByUserId(userId);
        verify(refreshTokenService, never()).revokeAllForUser(userId);
        verify(jobSearchToolkitService, never()).deleteAllForUser(userId);
        verify(userRepository, never()).deleteById(userId);
    }

    @Test
    void deleteWithValidPasswordRemovesUserAndAllRelatedData() {
        UUID userId = user.getId();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(careerProfileRepository.existsById(userId)).thenReturn(true);
        when(quotaRepository.existsById(userId)).thenReturn(true);

        service.deleteAccount(userId, "Secret123!");

        verify(interviewStepRepository).deleteAllByUserId(userId);
        verify(applicationRepository).deleteAllByUserId(userId);
        verify(resumeVersionRepository).deleteAllByUserId(userId);
        verify(resumeRepository).deleteAllByUserId(userId);
        verify(chatMessageRepository).deleteAllByUserId(userId);
        verify(chatSessionRepository).deleteAllByUserId(userId);
        verify(careerProfileRepository).deleteById(userId);
        verify(apiKeyRepository).deleteAllByUserId(userId);
        verify(quotaRepository).deleteById(userId);
        verify(tokenUsageLogRepository).deleteAllByUserId(userId);
        verify(passwordResetTokenRepository).deleteAllByUserId(userId);
        verify(refreshTokenService).revokeAllForUser(userId);
        verify(refreshTokenRepository).deleteAllByUserId(userId);
        verify(jobSearchToolkitService).deleteAllForUser(userId);
        verify(userRepository).deleteById(userId);
    }

    @Test
    void deleteRefusesLastAdminAccount() {
        UUID userId = user.getId();
        user.setRole("ROLE_ADMIN");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.countByRole("ROLE_ADMIN")).thenReturn(1L);

        assertThatThrownBy(() -> service.deleteAccount(userId, "Secret123!"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("dernier compte administrateur");

        verify(userRepository, never()).deleteById(userId);
        verify(jobSearchToolkitService, never()).deleteAllForUser(userId);
        verify(refreshTokenService, never()).revokeAllForUser(userId);
    }
}
