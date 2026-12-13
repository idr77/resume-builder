package com.resumebuilder.service;

import com.resumebuilder.entity.*;
import com.resumebuilder.repository.*;
import com.resumebuilder.service.llm.LlmAttachment;
import com.resumebuilder.service.llm.LlmClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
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

    @Value("${app.security.global-gemini-key:}") // Fallback to empty if not configured
    private String globalGeminiKey;

    public AiGatewayService(ApplicationContext context, 
                             UserApiKeyRepository apiKeyRepository,
                             UserTokensQuotaRepository quotaRepository,
                             TokenUsageLogRepository logRepository,
                             UserRepository userRepository,
                             EncryptionService encryptionService) {
        this.context = context;
        this.apiKeyRepository = apiKeyRepository;
        this.quotaRepository = quotaRepository;
        this.logRepository = logRepository;
        this.userRepository = userRepository;
        this.encryptionService = encryptionService;
    }

    @Transactional
    public void saveUserApiKey(UUID userId, String provider, String plainApiKey) {
        if (plainApiKey == null || plainApiKey.trim().isEmpty()) {
            return;
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));
        String normProvider = (provider != null && !provider.isBlank()) ? provider.trim().toUpperCase() : "GEMINI";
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
            entity.setUpdatedAt(java.time.OffsetDateTime.now());
            apiKeyRepository.save(entity);
        } catch (Exception ex) {
            throw new RuntimeException("Erreur lors du chiffrement de la clé API : " + ex.getMessage(), ex);
        }
    }

    @Transactional
    public String requestAiService(UUID userId, String systemPrompt, String userPrompt, String preferredProvider) {
        return requestAiService(userId, systemPrompt, userPrompt, preferredProvider, null);
    }

    @Transactional
    public String requestAiService(UUID userId, String systemPrompt, String userPrompt, String preferredProvider, String model) {
        return requestAiService(userId, systemPrompt, userPrompt, preferredProvider, model, Collections.emptyList());
    }

    @Transactional
    public String requestAiService(
            UUID userId,
            String systemPrompt,
            String userPrompt,
            String preferredProvider,
            String model,
            List<LlmAttachment> attachments
    ) {
        List<LlmAttachment> safeAttachments = attachments != null ? attachments : Collections.emptyList();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));

        // 1. Check if the user has their own API key configured for the preferred provider
        Optional<UserApiKey> userKeyOpt = apiKeyRepository.findByUserIdAndProvider(userId, preferredProvider);

        if (userKeyOpt.isPresent()) {
            UserApiKey apiKeyEntity = userKeyOpt.get();
            try {
                // Decrypt user key
                String plainKey = encryptionService.decrypt(
                    apiKeyEntity.getEncryptedApiKey(), 
                    apiKeyEntity.getEncryptionIv()
                );
                
                LlmClient client = (LlmClient) context.getBean(preferredProvider);
                return client.generateResponse(systemPrompt, userPrompt, plainKey, model, safeAttachments);
            } catch (Exception ex) {
                throw new RuntimeException("Échec du déchiffrement de votre clé d'API personnelle : " + ex.getMessage(), ex);
            }
        }

        // 2. Otherwise, use global system key and enforce credit limits
        if (globalGeminiKey == null || globalGeminiKey.trim().isEmpty()) {
            throw new IllegalArgumentException("Aucune clé API personnelle configurée, et le serveur ne possède pas de clé globale active.");
        }

        UserTokensQuota quota = quotaRepository.findByUserId(userId)
            .orElseGet(() -> {
                // Initialize default free tier with 50,000 tokens
                UserTokensQuota newQuota = new UserTokensQuota(user, 50000, "FREE");
                return quotaRepository.save(newQuota);
            });

        // Enforce quota limits for FREE tier
        boolean isPro = "PRO".equals(quota.getSubscriptionStatus());
        if (!isPro && quota.getTokenBalance() <= 0) {
            throw new IllegalStateException("Votre solde de jetons gratuits est épuisé. Veuillez configurer votre clé d'API personnelle dans les paramètres.");
        }

        // Rough pre-estimate cost to lock credit (include ~258 tokens per inline image)
        int sysLen = systemPrompt != null ? systemPrompt.length() : 0;
        int usrLen = userPrompt != null ? userPrompt.length() : 0;
        int attachmentCost = safeAttachments.size() * 258;
        int estimatedCost = ((sysLen + usrLen) / 4) + attachmentCost;
        
        // Deduct preventatively
        if (!isPro) {
            quota.setTokenBalance(Math.max(0, quota.getTokenBalance() - estimatedCost));
            quotaRepository.save(quota);
        }

        // Default global client is Google Gemini
        LlmClient defaultClient = (LlmClient) context.getBean("GEMINI");
        String response = defaultClient.generateResponse(systemPrompt, userPrompt, globalGeminiKey, model, safeAttachments);

        // Adjust real cost after response is completed
        int realCost = defaultClient.estimateTokenCost((systemPrompt != null ? systemPrompt : "") + (userPrompt != null ? userPrompt : ""), response) + attachmentCost;
        
        if (!isPro) {
            int adjustment = estimatedCost - realCost;
            quota.setTokenBalance(Math.max(0, quota.getTokenBalance() + adjustment));
            quotaRepository.save(quota);
        }

        // Log consumption
        logRepository.save(new TokenUsageLog(user, "AI_REQUEST", "SYSTEM_GEMINI", realCost));

        return response;
    }
}
