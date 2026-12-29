package com.resumebuilder;

import com.resumebuilder.entity.AiChatMessage;
import com.resumebuilder.entity.AiChatSession;
import com.resumebuilder.entity.CareerTrackingProfile;
import com.resumebuilder.entity.InterviewStep;
import com.resumebuilder.entity.JobApplication;
import com.resumebuilder.entity.PasswordResetToken;
import com.resumebuilder.entity.RefreshToken;
import com.resumebuilder.entity.Resume;
import com.resumebuilder.entity.ResumeShareLink;
import com.resumebuilder.entity.ResumeVersion;
import com.resumebuilder.entity.TokenUsageLog;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserApiKey;
import com.resumebuilder.entity.UserCrmContacts;
import com.resumebuilder.entity.UserInterviewSimulatorSessions;
import com.resumebuilder.entity.UserMessageTemplates;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.entity.UserWishlistOffers;
import com.resumebuilder.repository.AiChatMessageRepository;
import com.resumebuilder.repository.AiChatSessionRepository;
import com.resumebuilder.repository.CareerTrackingProfileRepository;
import com.resumebuilder.repository.InterviewStepRepository;
import com.resumebuilder.repository.JobApplicationRepository;
import com.resumebuilder.repository.PasswordResetTokenRepository;
import com.resumebuilder.repository.RefreshTokenRepository;
import com.resumebuilder.repository.ResumeRepository;
import com.resumebuilder.repository.ResumeShareLinkRepository;
import com.resumebuilder.repository.ResumeVersionRepository;
import com.resumebuilder.repository.TokenUsageLogRepository;
import com.resumebuilder.repository.UserApiKeyRepository;
import com.resumebuilder.repository.UserCrmContactsRepository;
import com.resumebuilder.repository.UserInterviewSimulatorSessionsRepository;
import com.resumebuilder.repository.UserMessageTemplatesRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import com.resumebuilder.repository.UserWishlistOffersRepository;
import com.resumebuilder.service.AccountService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * End-to-end persistence test on H2/PostgreSQL mode: verifies that deleting an account
 * actually removes every related row and leaves other users' data untouched.
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AccountDeletionIntegrationTest {

    @Autowired private AccountService accountService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private EntityManager entityManager;
    @Autowired private UserRepository userRepository;
    @Autowired private ResumeRepository resumeRepository;
    @Autowired private ResumeVersionRepository resumeVersionRepository;
    @Autowired private JobApplicationRepository applicationRepository;
    @Autowired private InterviewStepRepository interviewStepRepository;
    @Autowired private CareerTrackingProfileRepository careerProfileRepository;
    @Autowired private AiChatSessionRepository chatSessionRepository;
    @Autowired private AiChatMessageRepository chatMessageRepository;
    @Autowired private UserApiKeyRepository apiKeyRepository;
    @Autowired private UserTokensQuotaRepository quotaRepository;
    @Autowired private TokenUsageLogRepository tokenUsageLogRepository;
    @Autowired private PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired private RefreshTokenRepository refreshTokenRepository;
    @Autowired private ResumeShareLinkRepository resumeShareLinkRepository;
    @Autowired private UserWishlistOffersRepository wishlistOffersRepository;
    @Autowired private UserCrmContactsRepository crmContactsRepository;
    @Autowired private UserMessageTemplatesRepository messageTemplatesRepository;
    @Autowired private UserInterviewSimulatorSessionsRepository interviewSessionsRepository;

    @Test
    void deleteAccountRemovesAllOwnedRowsOnly() {
        User victim = new User("victim@example.com", passwordEncoder.encode("Secret123!"));
        victim = userRepository.save(victim);
        UUID victimId = victim.getId();

        User other = new User("other@example.com", passwordEncoder.encode("Secret123!"));
        other = userRepository.save(other);
        UUID otherId = other.getId();

        // Other user's data that must survive
        JobApplication otherApp = new JobApplication();
        otherApp.setUser(other);
        otherApp.setCompanyName("OtherCo");
        otherApp.setRoleTitle("Tester");
        otherApp.setAppliedDate("2026-12-01");
        otherApp = applicationRepository.save(otherApp);

        UserWishlistOffers otherWishlist = new UserWishlistOffers();
        otherWishlist.setUserId(otherId);
        otherWishlist.setOffers(List.of(Map.of("id", "other-offer")));
        wishlistOffersRepository.save(otherWishlist);

        UserCrmContacts otherContacts = new UserCrmContacts();
        otherContacts.setUserId(otherId);
        otherContacts.setContacts(List.of(Map.of("id", "other-contact")));
        crmContactsRepository.save(otherContacts);

        UserMessageTemplates otherMessages = new UserMessageTemplates();
        otherMessages.setUserId(otherId);
        otherMessages.setTemplatesFr(List.of(Map.of("id", "other-fr")));
        otherMessages.setTemplatesEn(List.of(Map.of("id", "other-en")));
        messageTemplatesRepository.save(otherMessages);

        UserInterviewSimulatorSessions otherSessions = new UserInterviewSimulatorSessions();
        otherSessions.setUserId(otherId);
        otherSessions.setSessions(Map.of("other-session", Map.of("score", 90)));
        interviewSessionsRepository.save(otherSessions);

        Resume resume = new Resume();
        resume.setUser(victim);
        resume.setTitle("CV");
        resume.setStyleSettings(Map.of());
        resume = resumeRepository.save(resume);

        ResumeVersion version = new ResumeVersion();
        version.setResume(resume);
        version.setVersionName("v1");
        version.setResumeData(Map.of());
        version = resumeVersionRepository.save(version);

        JobApplication app = new JobApplication();
        app.setUser(victim);
        app.setCompanyName("Acme");
        app.setRoleTitle("Dev");
        app.setAppliedDate("2026-12-01");
        app = applicationRepository.save(app);
        UUID appId = app.getId();

        InterviewStep step = new InterviewStep();
        step.setApplication(app);
        step.setTitle("RH");
        step = interviewStepRepository.save(step);

        CareerTrackingProfile profile = new CareerTrackingProfile();
        profile.setUserId(victimId);
        profile.setCareerTracking(Map.of("k", "v"));
        careerProfileRepository.save(profile);

        AiChatSession session = new AiChatSession();
        session.setUserId(victimId);
        session.setTitle("Chat");
        session = chatSessionRepository.save(session);
        UUID sessionId = session.getId();

        AiChatMessage message = new AiChatMessage();
        message.setSessionId(sessionId);
        message.setRole("user");
        message.setContent("Hello");
        chatMessageRepository.save(message);

        UserApiKey apiKey = new UserApiKey();
        apiKey.setUser(victim);
        apiKey.setProvider("GEMINI");
        apiKey.setEncryptedApiKey("cipher");
        apiKey.setEncryptionIv("iv");
        apiKeyRepository.save(apiKey);

        UserTokensQuota quota = new UserTokensQuota(victim, 30000, "FREE");
        quotaRepository.save(quota);

        tokenUsageLogRepository.save(new TokenUsageLog(victim, "GLOBAL_OPTIMIZE", "GEMINI", 100));

        passwordResetTokenRepository.save(new PasswordResetToken(
                victim, "reset-hash", OffsetDateTime.now().plusHours(1), OffsetDateTime.now()));

        refreshTokenRepository.save(new RefreshToken(
                victim, "refresh-hash", OffsetDateTime.now().plusDays(1), OffsetDateTime.now()));

        ResumeShareLink shareLink = new ResumeShareLink();
        shareLink.setUser(victim);
        shareLink.setResumeVersion(version);
        shareLink.setTokenHash("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
        resumeShareLinkRepository.save(shareLink);

        UserWishlistOffers victimWishlist = new UserWishlistOffers();
        victimWishlist.setUserId(victimId);
        victimWishlist.setOffers(List.of(Map.of("id", "victim-offer")));
        wishlistOffersRepository.save(victimWishlist);

        UserCrmContacts victimContacts = new UserCrmContacts();
        victimContacts.setUserId(victimId);
        victimContacts.setContacts(List.of(Map.of("id", "victim-contact")));
        crmContactsRepository.save(victimContacts);

        UserMessageTemplates victimMessages = new UserMessageTemplates();
        victimMessages.setUserId(victimId);
        victimMessages.setTemplatesFr(List.of(Map.of("id", "victim-fr")));
        victimMessages.setTemplatesEn(List.of(Map.of("id", "victim-en")));
        messageTemplatesRepository.save(victimMessages);

        UserInterviewSimulatorSessions victimSessions = new UserInterviewSimulatorSessions();
        victimSessions.setUserId(victimId);
        victimSessions.setSessions(Map.of("victim-session", Map.of("score", 70)));
        interviewSessionsRepository.save(victimSessions);

        entityManager.flush();
        entityManager.clear();

        accountService.deleteAccount(victimId, "Secret123!");
        entityManager.flush();
        entityManager.clear();

        assertThat(userRepository.findById(victimId)).isEmpty();
        assertThat(userRepository.findById(otherId)).isPresent();
        assertThat(resumeRepository.findByUserId(victimId)).isEmpty();
        assertThat(resumeVersionRepository.findByResumeUser_Id(victimId)).isEmpty();
        assertThat(applicationRepository.findByUserId(victimId)).isEmpty();
        assertThat(interviewStepRepository.findByApplicationId(appId)).isEmpty();
        assertThat(chatSessionRepository.findByUserIdOrderByUpdatedAtDesc(victimId)).isEmpty();
        assertThat(chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(sessionId)).isEmpty();
        assertThat(careerProfileRepository.findById(victimId)).isEmpty();
        assertThat(apiKeyRepository.findByUserId(victimId)).isEmpty();
        assertThat(quotaRepository.findByUserId(victimId)).isEmpty();
        assertThat(tokenUsageLogRepository.findByUserId(victimId)).isEmpty();
        assertThat(passwordResetTokenRepository.findByTokenHash("reset-hash")).isEmpty();
        assertThat(refreshTokenRepository.findByTokenHash("refresh-hash")).isEmpty();
        assertThat(resumeShareLinkRepository.countByUserId(victimId)).isZero();
        assertThat(wishlistOffersRepository.findById(victimId)).isEmpty();
        assertThat(crmContactsRepository.findById(victimId)).isEmpty();
        assertThat(messageTemplatesRepository.findById(victimId)).isEmpty();
        assertThat(interviewSessionsRepository.findById(victimId)).isEmpty();
        assertThat(applicationRepository.findByUserId(otherId)).hasSize(1);
        assertThat(wishlistOffersRepository.findById(otherId)).isPresent();
        assertThat(crmContactsRepository.findById(otherId)).isPresent();
        assertThat(messageTemplatesRepository.findById(otherId)).isPresent();
        assertThat(interviewSessionsRepository.findById(otherId)).isPresent();
    }
}
