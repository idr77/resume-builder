package com.resumebuilder.service;

import com.resumebuilder.entity.AiChatMessage;
import com.resumebuilder.entity.AiChatSession;
import com.resumebuilder.entity.CareerTrackingProfile;
import com.resumebuilder.entity.InterviewStep;
import com.resumebuilder.entity.JobApplication;
import com.resumebuilder.entity.PasswordResetToken;
import com.resumebuilder.entity.RefreshToken;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * RGPD account self-service: full personal data export and irreversible account deletion.
 *
 * <p>Exports never include secrets: no password hash, no encrypted API key material / IV,
 * and never password-reset or refresh token hashes.</p>
 */
@Service
public class AccountService {

    private static final String ROLE_ADMIN = "ROLE_ADMIN";

    private final UserRepository userRepository;
    private final ResumeRepository resumeRepository;
    private final ResumeVersionRepository resumeVersionRepository;
    private final JobApplicationRepository applicationRepository;
    private final InterviewStepRepository interviewStepRepository;
    private final CareerTrackingProfileRepository careerProfileRepository;
    private final AiChatSessionRepository chatSessionRepository;
    private final AiChatMessageRepository chatMessageRepository;
    private final UserApiKeyRepository apiKeyRepository;
    private final UserTokensQuotaRepository quotaRepository;
    private final TokenUsageLogRepository tokenUsageLogRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final RefreshTokenService refreshTokenService;
    private final JobSearchToolkitService jobSearchToolkitService;
    private final PasswordEncoder passwordEncoder;

    public AccountService(UserRepository userRepository,
                          ResumeRepository resumeRepository,
                          ResumeVersionRepository resumeVersionRepository,
                          JobApplicationRepository applicationRepository,
                          InterviewStepRepository interviewStepRepository,
                          CareerTrackingProfileRepository careerProfileRepository,
                          AiChatSessionRepository chatSessionRepository,
                          AiChatMessageRepository chatMessageRepository,
                          UserApiKeyRepository apiKeyRepository,
                          UserTokensQuotaRepository quotaRepository,
                          TokenUsageLogRepository tokenUsageLogRepository,
                          PasswordResetTokenRepository passwordResetTokenRepository,
                          RefreshTokenRepository refreshTokenRepository,
                          RefreshTokenService refreshTokenService,
                          JobSearchToolkitService jobSearchToolkitService,
                          PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.resumeRepository = resumeRepository;
        this.resumeVersionRepository = resumeVersionRepository;
        this.applicationRepository = applicationRepository;
        this.interviewStepRepository = interviewStepRepository;
        this.careerProfileRepository = careerProfileRepository;
        this.chatSessionRepository = chatSessionRepository;
        this.chatMessageRepository = chatMessageRepository;
        this.apiKeyRepository = apiKeyRepository;
        this.quotaRepository = quotaRepository;
        this.tokenUsageLogRepository = tokenUsageLogRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.refreshTokenService = refreshTokenService;
        this.jobSearchToolkitService = jobSearchToolkitService;
        this.passwordEncoder = passwordEncoder;
    }

    /**
     * Builds a complete personal-data export for the current user.
     * Only data owned by {@code userId} is read; secret material is intentionally omitted.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> exportAccountData(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));

        Map<String, Object> root = new LinkedHashMap<>();
        root.put("exportedAt", OffsetDateTime.now().toString());
        root.put("formatVersion", "1.0");

        Map<String, Object> userMap = new LinkedHashMap<>();
        userMap.put("id", user.getId());
        userMap.put("email", user.getEmail());
        userMap.put("role", user.getRole());
        userMap.put("createdAt", user.getCreatedAt());
        userMap.put("updatedAt", user.getUpdatedAt());
        root.put("user", userMap);

        root.put("resumes", resumeRepository.findByUserId(userId).stream()
                .map(this::mapResume)
                .toList());

        root.put("resumeVersions", resumeVersionRepository.findByResumeUser_Id(userId).stream()
                .map(this::mapResumeVersion)
                .toList());

        root.put("applications", applicationRepository.findByUserId(userId).stream()
                .map(this::mapApplication)
                .toList());

        Map<String, Object> careerTracking = new LinkedHashMap<>();
        Optional<CareerTrackingProfile> profile = careerProfileRepository.findById(userId);
        careerTracking.put("careerTracking", profile.map(CareerTrackingProfile::getCareerTracking).orElse(null));
        careerTracking.put("updatedAt", profile.map(CareerTrackingProfile::getUpdatedAt).orElse(null));
        root.put("careerTracking", careerTracking);

        List<Map<String, Object>> sessions = new ArrayList<>();
        for (AiChatSession session : chatSessionRepository.findByUserIdOrderByUpdatedAtDesc(userId)) {
            Map<String, Object> sessionMap = new LinkedHashMap<>();
            sessionMap.put("id", session.getId());
            sessionMap.put("title", session.getTitle());
            sessionMap.put("createdAt", session.getCreatedAt());
            sessionMap.put("updatedAt", session.getUpdatedAt());
            List<Map<String, Object>> messages = new ArrayList<>();
            for (AiChatMessage message : chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(session.getId())) {
                Map<String, Object> messageMap = new LinkedHashMap<>();
                messageMap.put("id", message.getId());
                messageMap.put("role", message.getRole());
                messageMap.put("content", message.getContent());
                messageMap.put("createdAt", message.getCreatedAt());
                messages.add(messageMap);
            }
            sessionMap.put("messages", messages);
            sessions.add(sessionMap);
        }
        root.put("chatSessions", sessions);

        Map<String, Object> quotaMap = new LinkedHashMap<>();
        quotaRepository.findById(userId).ifPresent(quota -> {
            quotaMap.put("tokenBalance", quota.getTokenBalance());
            quotaMap.put("monthlyTokenLimit", quota.getMonthlyTokenLimit());
            quotaMap.put("subscriptionStatus", quota.getSubscriptionStatus());
            quotaMap.put("planTier", quota.getPlanTier());
            quotaMap.put("billingCycle", quota.getBillingCycle());
            quotaMap.put("subscriptionEndsAt", quota.getSubscriptionEndsAt());
            quotaMap.put("quotaResetAt", quota.getQuotaResetAt());
            quotaMap.put("cancelAtPeriodEnd", quota.getCancelAtPeriodEnd());
            quotaMap.put("grantedByAdmin", quota.getGrantedByAdmin());
            quotaMap.put("stripeCustomerId", quota.getStripeCustomerId());
            quotaMap.put("stripeSubscriptionId", quota.getStripeSubscriptionId());
            quotaMap.put("updatedAt", quota.getUpdatedAt());
        });
        root.put("subscription", quotaMap);

        root.put("tokenUsageLogs", tokenUsageLogRepository.findByUserId(userId).stream()
                .map(this::mapTokenUsage)
                .toList());

        // API key metadata only: never expose encrypted_api_key or encryption_iv.
        root.put("apiKeys", apiKeyRepository.findByUserId(userId).stream()
                .map(this::mapApiKeyMetadata)
                .toList());

        root.putAll(jobSearchToolkitService.buildGdprExportSections(userId));

        return root;
    }

    /**
     * Permanently deletes the user and every related record after verifying the current password.
     * The last remaining ROLE_ADMIN account cannot be deleted to avoid locking the instance out.
     */
    @Transactional
    public void deleteAccount(UUID userId, String password) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));

        if (password == null || !passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new IllegalArgumentException("Mot de passe incorrect.");
        }

        if (ROLE_ADMIN.equals(user.getRole()) && userRepository.countByRole(ROLE_ADMIN) <= 1) {
            throw new IllegalArgumentException(
                    "Impossible de supprimer le dernier compte administrateur de l'instance.");
        }

        // Explicit cleanup in FK dependency order (also backed by ON DELETE CASCADE in V11).
        interviewStepRepository.deleteAllByUserId(userId);
        applicationRepository.deleteAllByUserId(userId);
        resumeVersionRepository.deleteAllByUserId(userId);
        resumeRepository.deleteAllByUserId(userId);
        chatMessageRepository.deleteAllByUserId(userId);
        chatSessionRepository.deleteAllByUserId(userId);
        if (careerProfileRepository.existsById(userId)) {
            careerProfileRepository.deleteById(userId);
        }
        apiKeyRepository.deleteAllByUserId(userId);
        if (quotaRepository.existsById(userId)) {
            quotaRepository.deleteById(userId);
        }
        tokenUsageLogRepository.deleteAllByUserId(userId);
        passwordResetTokenRepository.deleteAllByUserId(userId);

        // Revoke active refresh tokens (audit trail) then remove all refresh token rows.
        refreshTokenService.revokeAllForUser(userId);
        refreshTokenRepository.deleteAllByUserId(userId);

        jobSearchToolkitService.deleteAllForUser(userId);

        userRepository.deleteById(userId);
    }

    private Map<String, Object> mapResume(Resume resume) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", resume.getId());
        map.put("title", resume.getTitle());
        map.put("language", resume.getLanguage());
        map.put("photoUrl", resume.getPhotoUrl());
        map.put("styleSettings", resume.getStyleSettings());
        map.put("createdAt", resume.getCreatedAt());
        map.put("updatedAt", resume.getUpdatedAt());
        return map;
    }

    private Map<String, Object> mapResumeVersion(ResumeVersion version) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", version.getId());
        map.put("resumeId", version.getResume() != null ? version.getResume().getId() : null);
        map.put("versionName", version.getVersionName());
        map.put("resumeData", version.getResumeData());
        map.put("isLocked", Boolean.TRUE.equals(version.getIsLocked()));
        map.put("createdAt", version.getCreatedAt());
        return map;
    }

    private Map<String, Object> mapApplication(JobApplication app) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", app.getId());
        map.put("companyName", app.getCompanyName());
        map.put("roleTitle", app.getRoleTitle());
        map.put("jobDescription", app.getJobDescription());
        map.put("appliedDate", app.getAppliedDate());
        map.put("nextFollowUpDate", app.getNextFollowUpDate());
        map.put("lastContactDate", app.getLastContactDate());
        map.put("status", app.getStatus());
        map.put("skillsDossierFileName", app.getSkillsDossierFileName());
        map.put("skillsDossierText", app.getSkillsDossierText());
        map.put("resumeDataUsed", app.getResumeDataUsed());
        map.put("careerTracking", app.getCareerTracking());
        map.put("resumeVersionId", app.getResumeVersionId());
        map.put("notes", app.getNotes());
        map.put("coverLetterText", app.getCoverLetterText());
        map.put("companyType", app.getCompanyType());
        map.put("location", app.getLocation());
        map.put("contractType", app.getContractType());
        map.put("salaryExpectation", app.getSalaryExpectation());
        map.put("salaryOffer", app.getSalaryOffer());
        map.put("tjmExpectation", app.getTjmExpectation());
        map.put("tjmOffer", app.getTjmOffer());
        map.put("salaryEstimateAiResult", app.getSalaryEstimateAiResult());
        map.put("createdAt", app.getCreatedAt());
        map.put("updatedAt", app.getUpdatedAt());
        List<Map<String, Object>> steps = new ArrayList<>();
        if (app.getInterviewSteps() != null) {
            for (InterviewStep step : app.getInterviewSteps()) {
                Map<String, Object> stepMap = new LinkedHashMap<>();
                stepMap.put("id", step.getId());
                stepMap.put("title", step.getTitle());
                stepMap.put("status", step.getStatus());
                stepMap.put("notes", step.getNotes());
                stepMap.put("aiPrep", step.getAiPrep());
                stepMap.put("date", step.getDate());
                stepMap.put("createdAt", step.getCreatedAt());
                stepMap.put("updatedAt", step.getUpdatedAt());
                steps.add(stepMap);
            }
        }
        map.put("interviewSteps", steps);
        return map;
    }

    private Map<String, Object> mapTokenUsage(TokenUsageLog log) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", log.getId());
        map.put("featureUsed", log.getFeatureUsed());
        map.put("provider", log.getProvider());
        map.put("tokensConsumed", log.getTokensConsumed());
        map.put("createdAt", log.getCreatedAt());
        return map;
    }

    private Map<String, Object> mapApiKeyMetadata(UserApiKey key) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", key.getId());
        map.put("provider", key.getProvider());
        map.put("createdAt", key.getCreatedAt());
        map.put("updatedAt", key.getUpdatedAt());
        return map;
    }
}
