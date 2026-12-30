package com.resumebuilder.service;

import com.resumebuilder.dto.EntitlementsResponse;
import com.resumebuilder.entity.FreemiumSettings;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.exception.FeatureLockedException;
import com.resumebuilder.repository.UserApiKeyRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class PlanEntitlementsService {

    public static final int UNLIMITED = -1;

    private static final Map<String, String> AI_FEATURE_TO_ENTITLEMENT_KEY = Map.of(
            "GLOBAL_OPTIMIZE", "global_optimize",
            "TRANSLATE_CV", "translate_cv",
            "COVER_LETTER", "cover_letter",
            "INTERVIEW_PREP", "interview_prep",
            "SALARY_ESTIMATE", "salary_estimate",
            "ATS_ADVISOR", "ats_advisor",
            "CHAT_MULTIMODAL", "chat_multimodal"
    );

    private static final List<String> FREE_TEMPLATES = List.of("classic");
    private static final List<String> PRO_TEMPLATES = List.of("classic", "modern", "executive");

    private static final List<String> FREE_COLORS = List.of("slate", "navy");
    private static final List<String> PRO_COLORS = List.of("slate", "navy", "emerald", "indigo", "burgundy");

    private static final List<String> FREE_MODELS = List.of(
            "gemini-3.5-flash-lite",
            "gemini-4-hydrogen",
            "gpt-4o-mini",
            "claude-haiku-4-5",
            "llama-3.3-70b-versatile",
            "llama-3.1-8b-instant"
    );
    private static final List<String> PRO_MODELS = List.of(
            "gemini-3.5-flash-lite",
            "gemini-4-hydrogen",
            "gemini-4-argon",
            "gpt-4o-mini",
            "gpt-4o",
            "claude-haiku-4-5",
            "claude-sonnet-4-5",
            "llama-3.3-70b-versatile",
            "llama-3.1-8b-instant"
    );

    private final UserRepository userRepository;
    private final UserTokensQuotaRepository quotaRepository;
    private final UserApiKeyRepository apiKeyRepository;
    private final FreemiumSettingsService settingsService;

    @Value("${app.freemium.enabled:false}")
    private boolean freemiumEnabled;

    @Value("${app.freemium.free-global-ai-enabled:true}")
    private boolean freeGlobalAiEnabled;

    @Value("${app.freemium.free-token-allowance:30000}")
    private int freeTokenAllowance;

    @Value("${app.freemium.pro-token-allowance:500000}")
    private int proTokenAllowance;

    @Value("${app.freemium.free-max-versions:2}")
    private int freeMaxVersions;

    @Value("${app.freemium.free-max-applications:5}")
    private int freeMaxApplications;

    @Value("${app.admin.emails:}")
    private String adminEmailsRaw;

    @Value("${app.stripe.secret-key:}")
    private String stripeSecretKey;

    @Autowired
    public PlanEntitlementsService(UserRepository userRepository,
                                   UserTokensQuotaRepository quotaRepository,
                                   UserApiKeyRepository apiKeyRepository,
                                   FreemiumSettingsService settingsService) {
        this.userRepository = userRepository;
        this.quotaRepository = quotaRepository;
        this.apiKeyRepository = apiKeyRepository;
        this.settingsService = settingsService;
    }

    /** Convenience constructor for unit tests without DB-backed FreemiumSettingsService. */
    public PlanEntitlementsService(UserRepository userRepository,
                                   UserTokensQuotaRepository quotaRepository,
                                   UserApiKeyRepository apiKeyRepository) {
        this(userRepository, quotaRepository, apiKeyRepository, null);
    }

    private FreemiumSettings currentSettingsOrNull() {
        return settingsService != null ? settingsService.getSettings() : null;
    }

    public boolean isFreemiumEnabled() {
        FreemiumSettings s = currentSettingsOrNull();
        return s != null ? Boolean.TRUE.equals(s.getFreemiumEnabled()) : freemiumEnabled;
    }

    public boolean isFreeGlobalAiEnabled() {
        FreemiumSettings s = currentSettingsOrNull();
        return s != null ? Boolean.TRUE.equals(s.getFreeGlobalAiEnabled()) : freeGlobalAiEnabled;
    }

    public int getFreeTokenAllowance() {
        FreemiumSettings s = currentSettingsOrNull();
        return s != null && s.getFreeTokenAllowance() != null ? s.getFreeTokenAllowance() : freeTokenAllowance;
    }

    public int getProTokenAllowance() {
        FreemiumSettings s = currentSettingsOrNull();
        return s != null && s.getProTokenAllowance() != null ? s.getProTokenAllowance() : proTokenAllowance;
    }

    public int getFreeMaxVersions() {
        FreemiumSettings s = currentSettingsOrNull();
        return s != null && s.getFreeMaxVersions() != null ? s.getFreeMaxVersions() : freeMaxVersions;
    }

    public int getFreeMaxApplications() {
        FreemiumSettings s = currentSettingsOrNull();
        return s != null && s.getFreeMaxApplications() != null ? s.getFreeMaxApplications() : freeMaxApplications;
    }

    private Set<String> getProOnlyFeatures() {
        FreemiumSettings s = currentSettingsOrNull();
        if (s != null && settingsService != null) {
            return settingsService.getProOnlyFeatures(s);
        }
        return new LinkedHashSet<>(FreemiumSettingsService.ALL_CONFIGURABLE_FEATURES);
    }

    public boolean isStripeConfigured() {
        return stripeSecretKey != null && !stripeSecretKey.trim().isEmpty();
    }

    public boolean isConfiguredAdminEmail(String email) {
        if (email == null || email.isBlank() || adminEmailsRaw == null || adminEmailsRaw.isBlank()) {
            return false;
        }
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        for (String candidate : adminEmailsRaw.split(",")) {
            if (candidate.trim().toLowerCase(Locale.ROOT).equals(normalized)) {
                return true;
            }
        }
        return false;
    }

    @Transactional
    public User syncAdminBootstrapIfNeeded(User user) {
        if (user == null) {
            return null;
        }
        if (isConfiguredAdminEmail(user.getEmail())) {
            if (!"ROLE_ADMIN".equals(user.getRole())) {
                user.setRole("ROLE_ADMIN");
                user.setUpdatedAt(OffsetDateTime.now());
                user = userRepository.save(user);
            }
            UserTokensQuota quota = getOrCreateQuota(user);
            if (!quota.isEffectivePro(OffsetDateTime.now())) {
                grantComplimentaryPro(quota, getProTokenAllowance(), null);
                quotaRepository.save(quota);
            }
        }
        return user;
    }

    @Transactional
    public UserTokensQuota getOrCreateQuota(User user) {
        int defaultFree = getFreeTokenAllowance();
        UserTokensQuota quota = quotaRepository.findByUserId(user.getId())
                .orElseGet(() -> {
                    UserTokensQuota created = new UserTokensQuota(user, defaultFree, "FREE");
                    created.setPlanTier("FREE");
                    created.setBillingCycle("NONE");
                    created.setMonthlyTokenLimit(defaultFree);
                    return quotaRepository.save(created);
                });
        return refreshMonthlyQuotaIfDue(quota);
    }

    @Transactional
    public UserTokensQuota getOrCreateQuota(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));
        return getOrCreateQuota(user);
    }

    @Transactional
    public UserTokensQuota refreshMonthlyQuotaIfDue(UserTokensQuota quota) {
        OffsetDateTime now = OffsetDateTime.now();
        int proAllowance = getProTokenAllowance();
        if (quota.isEffectivePro(now)) {
            if (quota.getQuotaResetAt() == null) {
                quota.setQuotaResetAt(now.plusMonths(1));
                quota.setMonthlyTokenLimit(proAllowance);
                quota.setUpdatedAt(now);
                return quotaRepository.save(quota);
            }
            if (!quota.getQuotaResetAt().isAfter(now)) {
                quota.setTokenBalance(quota.getMonthlyTokenLimit() != null && quota.getMonthlyTokenLimit() > 0
                        ? quota.getMonthlyTokenLimit()
                        : proAllowance);
                quota.setQuotaResetAt(now.plusMonths(1));
                quota.setUpdatedAt(now);
                return quotaRepository.save(quota);
            }
        }
        return quota;
    }

    public void grantComplimentaryPro(UserTokensQuota quota, int tokenAllowance, OffsetDateTime expiresAt) {
        OffsetDateTime now = OffsetDateTime.now();
        quota.setPlanTier("PRO");
        quota.setSubscriptionStatus("PRO");
        quota.setBillingCycle("COMPLIMENTARY");
        quota.setGrantedByAdmin(true);
        quota.setCancelAtPeriodEnd(false);
        quota.setSubscriptionEndsAt(expiresAt);
        quota.setMonthlyTokenLimit(tokenAllowance);
        quota.setTokenBalance(Math.max(quota.getTokenBalance() != null ? quota.getTokenBalance() : 0, tokenAllowance));
        quota.setQuotaResetAt(now.plusMonths(1));
        quota.setUpdatedAt(now);
    }

    public void revokeToFree(UserTokensQuota quota, Integer customBalance) {
        OffsetDateTime now = OffsetDateTime.now();
        int freeAllowance = getFreeTokenAllowance();
        quota.setPlanTier("FREE");
        quota.setSubscriptionStatus("FREE");
        quota.setBillingCycle("NONE");
        quota.setGrantedByAdmin(false);
        quota.setCancelAtPeriodEnd(false);
        quota.setSubscriptionEndsAt(null);
        quota.setQuotaResetAt(null);
        quota.setMonthlyTokenLimit(freeAllowance);
        if (customBalance != null) {
            quota.setTokenBalance(Math.max(0, customBalance));
        } else {
            int current = quota.getTokenBalance() != null ? quota.getTokenBalance() : 0;
            quota.setTokenBalance(Math.min(current, freeAllowance));
        }
        quota.setUpdatedAt(now);
    }

    @Transactional
    public EntitlementsResponse getEntitlements(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));
        user = syncAdminBootstrapIfNeeded(user);
        UserTokensQuota quota = getOrCreateQuota(user);

        boolean activeFreemium = isFreemiumEnabled();
        boolean effectivePro = !activeFreemium || quota.isEffectivePro(OffsetDateTime.now());
        boolean isAdmin = "ROLE_ADMIN".equals(user.getRole());
        boolean hasPersonalKey = !apiKeyRepository.findByUserId(userId).isEmpty();
        Set<String> proOnlyFeatures = getProOnlyFeatures();

        Map<String, Boolean> features = new LinkedHashMap<>();
        for (String key : FreemiumSettingsService.ALL_CONFIGURABLE_FEATURES) {
            boolean unlocked = effectivePro || !proOnlyFeatures.contains(key);
            features.put(key, unlocked);
        }

        boolean templatesUnlocked = Boolean.TRUE.equals(features.get("templates_premium"));
        boolean colorsUnlocked = Boolean.TRUE.equals(features.get("colors_premium"));
        boolean modelsUnlocked = Boolean.TRUE.equals(features.get("advanced_ai_models"));
        boolean versionsUnlimited = Boolean.TRUE.equals(features.get("unlimited_versions"));
        boolean appsUnlimited = Boolean.TRUE.equals(features.get("unlimited_applications"));

        return new EntitlementsResponse(
                quota.isEffectivePro(OffsetDateTime.now()) ? "PRO" : "FREE",
                quota.getSubscriptionStatus(),
                quota.getBillingCycle(),
                effectivePro,
                isAdmin,
                activeFreemium,
                isFreeGlobalAiEnabled(),
                isStripeConfigured(),
                hasPersonalKey,
                Boolean.TRUE.equals(quota.getGrantedByAdmin()),
                Boolean.TRUE.equals(quota.getCancelAtPeriodEnd()),
                quota.getTokenBalance() != null ? quota.getTokenBalance() : 0,
                quota.getMonthlyTokenLimit() != null ? quota.getMonthlyTokenLimit() : getFreeTokenAllowance(),
                quota.getQuotaResetAt(),
                quota.getSubscriptionEndsAt(),
                versionsUnlimited ? UNLIMITED : getFreeMaxVersions(),
                appsUnlimited ? UNLIMITED : getFreeMaxApplications(),
                templatesUnlocked ? PRO_TEMPLATES : FREE_TEMPLATES,
                colorsUnlocked ? PRO_COLORS : FREE_COLORS,
                modelsUnlocked ? PRO_MODELS : FREE_MODELS,
                features
        );
    }

    @Transactional
    public void assertCanCreateVersion(UUID userId, long currentVersionCount) {
        if (!isFreemiumEnabled()) {
            return;
        }
        if (!getProOnlyFeatures().contains("unlimited_versions")) {
            return;
        }
        UserTokensQuota quota = getOrCreateQuota(userId);
        if (quota.isEffectivePro(OffsetDateTime.now())) {
            return;
        }
        int limit = getFreeMaxVersions();
        if (currentVersionCount >= limit) {
            throw new FeatureLockedException(
                    "VERSION_LIMIT_REACHED",
                    "unlimited_versions",
                    limit,
                    "Le plan Gratuit est limité à " + limit + " versions de CV dans le Cloud. Passez à Pro pour des versions illimitées."
            );
        }
    }

    @Transactional
    public void assertCanCreateApplication(UUID userId, long currentApplicationCount) {
        if (!isFreemiumEnabled()) {
            return;
        }
        if (!getProOnlyFeatures().contains("unlimited_applications")) {
            return;
        }
        UserTokensQuota quota = getOrCreateQuota(userId);
        if (quota.isEffectivePro(OffsetDateTime.now())) {
            return;
        }
        int limit = getFreeMaxApplications();
        if (currentApplicationCount >= limit) {
            throw new FeatureLockedException(
                    "APPLICATION_LIMIT_REACHED",
                    "unlimited_applications",
                    limit,
                    "Le plan Gratuit est limité à " + limit + " candidatures actives. Passez à Pro pour un suivi illimité."
            );
        }
    }

    @Transactional
    public void assertCanUsePublicShare(UUID userId) {
        if (!isFreemiumEnabled()) {
            return;
        }
        if (!getProOnlyFeatures().contains("public_share")) {
            return;
        }
        UserTokensQuota quota = getOrCreateQuota(userId);
        if (quota.isEffectivePro(OffsetDateTime.now())) {
            return;
        }
        throw new FeatureLockedException(
                "FEATURE_REQUIRES_PRO",
                "public_share",
                "Le partage public d'une version de CV est réservé au plan Pro."
        );
    }

    @Transactional
    public void assertCanUseToolkitCloudSync(UUID userId) {
        if (!isFreemiumEnabled()) {
            return;
        }
        if (!getProOnlyFeatures().contains("toolkit_cloud_sync")) {
            return;
        }
        UserTokensQuota quota = getOrCreateQuota(userId);
        if (quota.isEffectivePro(OffsetDateTime.now())) {
            return;
        }
        throw new FeatureLockedException(
                "FEATURE_REQUIRES_PRO",
                "toolkit_cloud_sync",
                "La synchronisation Cloud multi-appareils (Veille, Contacts CRM, Messages et Simulateur) est réservée au plan Pro."
        );
    }

    @Transactional
    public void assertCanUseAiFeature(UUID userId, String featureUsed, String model, boolean hasAttachments) {
        if (!isFreemiumEnabled()) {
            return;
        }
        UserTokensQuota quota = getOrCreateQuota(userId);
        if (quota.isEffectivePro(OffsetDateTime.now())) {
            return;
        }

        Set<String> proOnly = getProOnlyFeatures();
        String normalizedFeature = normalizeFeature(featureUsed);
        String mappedKey = AI_FEATURE_TO_ENTITLEMENT_KEY.get(normalizedFeature);
        if (mappedKey != null && proOnly.contains(mappedKey)) {
            throw new FeatureLockedException(
                    "FEATURE_REQUIRES_PRO",
                    mappedKey,
                    "Cette fonctionnalité IA avancée est réservée au plan Pro."
            );
        }

        if (hasAttachments && proOnly.contains("chat_multimodal")) {
            throw new FeatureLockedException(
                    "FEATURE_REQUIRES_PRO",
                    "chat_multimodal",
                    "Les pièces jointes multimodales dans le Coach IA sont réservées au plan Pro."
            );
        }

        if (model != null && !model.isBlank() && proOnly.contains("advanced_ai_models")) {
            String normalizedModel = model.trim().toLowerCase(Locale.ROOT);
            boolean allowed = FREE_MODELS.stream().anyMatch(m -> m.equalsIgnoreCase(normalizedModel));
            if (!allowed) {
                throw new FeatureLockedException(
                        "FEATURE_REQUIRES_PRO",
                        "advanced_ai_models",
                        "Le modèle IA sélectionné est réservé au plan Pro. Utilisez un modèle gratuit (gemini-4-hydrogen, gemini-3.5-flash-lite, gpt-4o-mini, claude-haiku-4-5 ou llama-3.3-70b-versatile) en mode Gratuit."
                );
            }
        }
    }

    public static String normalizeFeature(String featureUsed) {
        if (featureUsed == null || featureUsed.isBlank()) {
            return "AI_REQUEST";
        }
        return featureUsed.trim().toUpperCase(Locale.ROOT);
    }
}
