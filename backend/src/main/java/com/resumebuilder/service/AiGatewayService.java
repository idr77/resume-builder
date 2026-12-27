package com.resumebuilder.service;

import com.resumebuilder.entity.*;
import com.resumebuilder.exception.QuotaLimitExceededException;
import com.resumebuilder.repository.*;
import com.resumebuilder.service.llm.LlmAttachment;
import com.resumebuilder.service.llm.LlmClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class AiGatewayService {

    private final ApplicationContext context;
    private final UserApiKeyRepository apiKeyRepository;
    private final UserTokensQuotaRepository quotaRepository;
    private final TokenUsageLogRepository logRepository;
    private final UserRepository userRepository;
    private final EncryptionService encryptionService;
    private final PlanEntitlementsService entitlementsService;
    private final RateLimitService rateLimitService;
    private final TransactionTemplate transactionTemplate;

    private static final java.util.Set<String> SUPPORTED_PROVIDERS = java.util.Set.of(
            "GEMINI", "OPENAI", "ANTHROPIC", "GROQ"
    );

    @Value("${app.security.global-gemini-key:}")
    private String globalGeminiKey;

    @Value("${app.security.global-openai-key:}")
    private String globalOpenAiKey;

    @Value("${app.security.global-anthropic-key:}")
    private String globalAnthropicKey;

    @Value("${app.security.global-groq-key:}")
    private String globalGroqKey;

    @Value("${app.ai.server-provider:GEMINI}")
    private String serverProvider = "GEMINI";

    @Value("${app.ai.gemini-free-server-model:gemini-3.5-flash-lite}")
    private String geminiFreeServerModel = "gemini-3.5-flash-lite";

    private static String normalizeProvider(String provider) {
        if (provider == null || provider.isBlank()) {
            return "GEMINI";
        }
        String normalized = provider.trim().toUpperCase(java.util.Locale.ROOT);
        if (!SUPPORTED_PROVIDERS.contains(normalized)) {
            throw new IllegalArgumentException("Fournisseur IA non supporté : " + provider);
        }
        return normalized;
    }

    private String serverKeyFor(String provider) {
        return switch (provider) {
            case "OPENAI" -> globalOpenAiKey;
            case "ANTHROPIC" -> globalAnthropicKey;
            case "GROQ" -> globalGroqKey;
            default -> globalGeminiKey;
        };
    }

    private ServerTarget resolveServerTarget(String requestedProvider) {
        String configuredProvider;
        try {
            configuredProvider = normalizeProvider(serverProvider);
        } catch (IllegalArgumentException ex) {
            configuredProvider = "GEMINI";
        }
        String configuredKey = serverKeyFor(configuredProvider);
        if (configuredKey != null && !configuredKey.trim().isEmpty()) {
            return new ServerTarget(configuredProvider, configuredKey.trim());
        }

        String requestedKey = serverKeyFor(requestedProvider);
        if (requestedKey != null && !requestedKey.trim().isEmpty()) {
            return new ServerTarget(requestedProvider, requestedKey.trim());
        }

        for (String candidate : new String[]{"GEMINI", "GROQ", "OPENAI", "ANTHROPIC"}) {
            String candidateKey = serverKeyFor(candidate);
            if (candidateKey != null && !candidateKey.trim().isEmpty()) {
                return new ServerTarget(candidate, candidateKey.trim());
            }
        }
        return null;
    }

    public String getActiveServerProvider() {
        ServerTarget target = resolveServerTarget("GEMINI");
        return target != null ? target.provider() : "GEMINI";
    }

    public boolean isServerKeyConfigured() {
        return resolveServerTarget("GEMINI") != null;
    }

    /**
     * Forces a low-cost Flash Lite model when the server-funded Gemini key is
     * used for a Free account, regardless of the model selected client-side.
     * Pro accounts and BYOK calls keep the requested model.
     */
    String resolveServerModel(String provider, String requestedModel, boolean isEffectivePro) {
        if ("GEMINI".equals(provider) && !isEffectivePro) {
            String configured = geminiFreeServerModel != null ? geminiFreeServerModel.trim() : "";
            return configured.isEmpty() ? "gemini-3.5-flash-lite" : configured;
        }
        return requestedModel;
    }

    private record ServerTarget(String provider, String apiKey) {
    }

    public AiGatewayService(ApplicationContext context,
                            UserApiKeyRepository apiKeyRepository,
                            UserTokensQuotaRepository quotaRepository,
                            TokenUsageLogRepository logRepository,
                            UserRepository userRepository,
                            EncryptionService encryptionService,
                            PlanEntitlementsService entitlementsService,
                            RateLimitService rateLimitService,
                            TransactionTemplate transactionTemplate) {
        this.context = context;
        this.apiKeyRepository = apiKeyRepository;
        this.quotaRepository = quotaRepository;
        this.logRepository = logRepository;
        this.userRepository = userRepository;
        this.encryptionService = encryptionService;
        this.entitlementsService = entitlementsService;
        this.rateLimitService = rateLimitService;
        this.transactionTemplate = transactionTemplate;
    }

    @Transactional
    public void saveUserApiKey(UUID userId, String provider, String plainApiKey) {
        if (plainApiKey == null || plainApiKey.trim().isEmpty()) {
            return;
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));
        String normProvider = normalizeProvider(provider);
        try {
            EncryptionService.EncryptionResult enc = encryptionService.encrypt(plainApiKey.trim());
            UserApiKey entity = apiKeyRepository.findByUserIdAndProvider(userId, normProvider)
                    .orElseGet(() -> {
                        UserApiKey k = new UserApiKey();
                        k.setUser(user);
                        k.setProvider(normProvider);
                        return k;
                    });
            entity.setEncryptedApiKey(enc.encryptedData());
            entity.setEncryptionIv(enc.iv());
            entity.setUpdatedAt(OffsetDateTime.now());
            apiKeyRepository.save(entity);
        } catch (Exception ex) {
            throw new RuntimeException("Erreur lors du chiffrement de la clé API : " + ex.getMessage(), ex);
        }
    }

    public String requestAiService(UUID userId, String systemPrompt, String userPrompt, String preferredProvider) {
        return requestAiService(userId, systemPrompt, userPrompt, preferredProvider, null, Collections.emptyList(), "AI_REQUEST");
    }

    public String requestAiService(UUID userId, String systemPrompt, String userPrompt, String preferredProvider, String model) {
        return requestAiService(userId, systemPrompt, userPrompt, preferredProvider, model, Collections.emptyList(), "AI_REQUEST");
    }

    public String requestAiService(
            UUID userId,
            String systemPrompt,
            String userPrompt,
            String preferredProvider,
            String model,
            List<LlmAttachment> attachments
    ) {
        return requestAiService(userId, systemPrompt, userPrompt, preferredProvider, model, attachments, "AI_REQUEST");
    }

    /**
     * Executes an AI request without holding a DB transaction open during external HTTP I/O (AGENTS.md).
     */
    public String requestAiService(
            UUID userId,
            String systemPrompt,
            String userPrompt,
            String preferredProvider,
            String model,
            List<LlmAttachment> attachments,
            String featureUsed
    ) {
        List<LlmAttachment> safeAttachments = attachments != null ? attachments : Collections.emptyList();
        String normalizedFeature = PlanEntitlementsService.normalizeFeature(featureUsed);
        String requestedProvider = normalizeProvider(preferredProvider);

        // 1. Per-user rate limit & Option A feature/model/attachment entitlement check
        rateLimitService.checkLlmRateLimit(userId);
        entitlementsService.assertCanUseAiFeature(userId, normalizedFeature, model, !safeAttachments.isEmpty());

        // 2. Check if user has a personal API key (BYOK) for this provider
        Optional<String> decryptedUserKey = resolveUserPersonalKey(userId, requestedProvider);
        if (decryptedUserKey.isPresent()) {
            LlmClient client = (LlmClient) context.getBean(requestedProvider);
            return client.generateResponse(systemPrompt, userPrompt, decryptedUserKey.get(), model, safeAttachments);
        }

        // 3. Otherwise use global server key with strict budget & quota safeguards
        ServerTarget serverTarget = resolveServerTarget(requestedProvider);
        if (serverTarget == null) {
            throw new IllegalArgumentException(
                    "Aucune clé API personnelle configurée, et le serveur ne possède pas de clé globale active."
            );
        }

        int sysLen = systemPrompt != null ? systemPrompt.length() : 0;
        int usrLen = userPrompt != null ? userPrompt.length() : 0;
        int attachmentCost = safeAttachments.size() * 258;
        int estimatedCost = Math.max(1, ((sysLen + usrLen) / 4) + attachmentCost);

        // Short DB transaction: verify global daily cap, verify user quota, and pre-deduct preventatively
        boolean[] effectiveProHolder = {false};
        transactionTemplate.executeWithoutResult(status -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));
            UserTokensQuota quota = entitlementsService.getOrCreateQuota(user);
            boolean isEffectivePro = quota.isEffectivePro(OffsetDateTime.now());
            effectiveProHolder[0] = isEffectivePro;

            if (entitlementsService.isFreemiumEnabled() && !isEffectivePro && !entitlementsService.isFreeGlobalAiEnabled()) {
                throw new QuotaLimitExceededException(
                        "FREE_AI_KEY_REQUIRED",
                        "L'IA financée par le serveur est désactivée pour le plan Gratuit. Ajoutez votre clé API personnelle (Gemini, OpenAI, Anthropic ou Groq) dans les paramètres ou passez à Pro."
                );
            }

            // Global daily cap protects the host's paid Gemini key
            rateLimitService.checkGlobalDailyTokenCap();

            int currentBalance = quota.getTokenBalance() != null ? quota.getTokenBalance() : 0;
            if (currentBalance <= 0) {
                String msg = isEffectivePro
                        ? "Votre quota mensuel Pro de jetons IA est atteint. Il sera renouvelé automatiquement à la prochaine échéance ou utilisez votre clé API personnelle."
                        : "Votre solde de jetons gratuits est épuisé. Passez à Pro ou configurez votre clé API personnelle dans les paramètres.";
                throw new QuotaLimitExceededException("QUOTA_EXCEEDED", msg);
            }

            quota.setTokenBalance(Math.max(0, currentBalance - estimatedCost));
            quota.setUpdatedAt(OffsetDateTime.now());
            quotaRepository.save(quota);
        });

        // External HTTP call strictly OUTSIDE any DB transaction
        LlmClient defaultClient = (LlmClient) context.getBean(serverTarget.provider());
        String serverModel = resolveServerModel(
                serverTarget.provider(),
                model,
                effectiveProHolder[0]
        );
        String response;
        try {
            response = defaultClient.generateResponse(
                    systemPrompt,
                    userPrompt,
                    serverTarget.apiKey(),
                    serverModel,
                    safeAttachments
            );
        } catch (RuntimeException ex) {
            // Refund pre-deducted tokens if the upstream LLM call failed
            transactionTemplate.executeWithoutResult(status -> quotaRepository.findByUserId(userId).ifPresent(q -> {
                int current = q.getTokenBalance() != null ? q.getTokenBalance() : 0;
                q.setTokenBalance(current + estimatedCost);
                q.setUpdatedAt(OffsetDateTime.now());
                quotaRepository.save(q);
            }));
            throw ex;
        }

        int realCost = Math.max(1, defaultClient.estimateTokenCost(
                (systemPrompt != null ? systemPrompt : "") + (userPrompt != null ? userPrompt : ""),
                response
        ) + attachmentCost);

        // Short DB transaction: adjust exact balance and persist audit log
        transactionTemplate.executeWithoutResult(status -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));
            quotaRepository.findByUserId(userId).ifPresent(quota -> {
                int adjustment = estimatedCost - realCost;
                int current = quota.getTokenBalance() != null ? quota.getTokenBalance() : 0;
                quota.setTokenBalance(Math.max(0, current + adjustment));
                quota.setUpdatedAt(OffsetDateTime.now());
                quotaRepository.save(quota);
            });
            logRepository.save(new TokenUsageLog(user, normalizedFeature, "SYSTEM_" + serverTarget.provider(), realCost));
        });

        return response;
    }

    /**
     * Dynamically fetches the available models for a provider using the user's
     * personal API key if present, or the server's configured key for that provider.
     * Executed strictly outside any DB transaction.
     */
    public List<com.resumebuilder.service.llm.LlmModelInfo> listAvailableModels(UUID userId, String preferredProvider) {
        String provider = normalizeProvider(preferredProvider);
        rateLimitService.checkLlmRateLimit(userId);

        Optional<String> userKey = resolveUserPersonalKey(userId, provider);
        String apiKey = userKey.orElseGet(() -> {
            String serverKey = serverKeyFor(provider);
            return (serverKey != null && !serverKey.trim().isEmpty()) ? serverKey.trim() : null;
        });

        if (apiKey == null || apiKey.isBlank()) {
            return List.of();
        }

        LlmClient client = (LlmClient) context.getBean(provider);
        return client.listModels(apiKey);
    }

    private Optional<String> resolveUserPersonalKey(UUID userId, String preferredProvider) {
        Optional<UserApiKey> userKeyOpt = apiKeyRepository.findByUserIdAndProvider(userId, preferredProvider);
        if (userKeyOpt.isEmpty()) {
            return Optional.empty();
        }
        UserApiKey apiKeyEntity = userKeyOpt.get();
        try {
            return Optional.of(encryptionService.decrypt(
                    apiKeyEntity.getEncryptedApiKey(),
                    apiKeyEntity.getEncryptionIv()
            ));
        } catch (Exception ex) {
            throw new RuntimeException("Échec du déchiffrement de votre clé d'API personnelle : " + ex.getMessage(), ex);
        }
    }
}
