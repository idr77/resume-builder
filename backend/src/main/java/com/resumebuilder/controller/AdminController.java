package com.resumebuilder.controller;

import com.resumebuilder.dto.AdminUserUsageRow;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.TokenUsageLogRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import com.resumebuilder.service.AdminUsageService;
import com.resumebuilder.service.FreemiumSettingsService;
import com.resumebuilder.service.PlanEntitlementsService;
import com.resumebuilder.service.RateLimitService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final UserRepository userRepository;
    private final UserTokensQuotaRepository quotaRepository;
    private final TokenUsageLogRepository tokenUsageLogRepository;
    private final PlanEntitlementsService entitlementsService;
    private final RateLimitService rateLimitService;
    private final FreemiumSettingsService settingsService;
    private final AdminUsageService adminUsageService;

    @Value("${app.security.global-gemini-key:}")
    private String globalGeminiKey;

    @Value("${app.security.global-openai-key:}")
    private String globalOpenAiKey;

    @Value("${app.security.global-anthropic-key:}")
    private String globalAnthropicKey;

    @Value("${app.security.global-groq-key:}")
    private String globalGroqKey;

    @Value("${app.ai.server-provider:GEMINI}")
    private String serverLlmProvider;

    public AdminController(UserRepository userRepository,
                           UserTokensQuotaRepository quotaRepository,
                           TokenUsageLogRepository tokenUsageLogRepository,
                           PlanEntitlementsService entitlementsService,
                           RateLimitService rateLimitService,
                           FreemiumSettingsService settingsService,
                           AdminUsageService adminUsageService) {
        this.userRepository = userRepository;
        this.quotaRepository = quotaRepository;
        this.tokenUsageLogRepository = tokenUsageLogRepository;
        this.entitlementsService = entitlementsService;
        this.rateLimitService = rateLimitService;
        this.settingsService = settingsService;
        this.adminUsageService = adminUsageService;
    }

    @GetMapping("/users")
    public ResponseEntity<List<Map<String, Object>>> listUsers(
            @RequestParam(name = "q", required = false) String query) {
        List<User> users = userRepository.findAll();
        String normQuery = (query != null && !query.isBlank()) ? query.trim().toLowerCase(Locale.ROOT) : null;
        OffsetDateTime startOfDayUtc = OffsetDateTime.now(ZoneOffset.UTC)
                .toLocalDate()
                .atStartOfDay()
                .atOffset(ZoneOffset.UTC);

        List<Map<String, Object>> result = new ArrayList<>();
        for (User user : users) {
            if (normQuery != null && !user.getEmail().toLowerCase(Locale.ROOT).contains(normQuery)) {
                continue;
            }
            UserTokensQuota quota = entitlementsService.getOrCreateQuota(user);
            long consumedToday = tokenUsageLogRepository.sumTokensConsumedByUserSince(user.getId(), startOfDayUtc);

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("userId", user.getId().toString());
            row.put("email", user.getEmail());
            row.put("role", user.getRole());
            row.put("planTier", quota.isEffectivePro(OffsetDateTime.now()) ? "PRO" : "FREE");
            row.put("subscriptionStatus", quota.getSubscriptionStatus());
            row.put("billingCycle", quota.getBillingCycle());
            row.put("grantedByAdmin", Boolean.TRUE.equals(quota.getGrantedByAdmin()));
            row.put("tokenBalance", quota.getTokenBalance());
            row.put("monthlyTokenLimit", quota.getMonthlyTokenLimit());
            row.put("tokensConsumedToday", consumedToday);
            row.put("subscriptionEndsAt", quota.getSubscriptionEndsAt());
            row.put("createdAt", user.getCreatedAt());
            result.add(row);
        }

        result.sort((a, b) -> {
            OffsetDateTime da = (OffsetDateTime) a.get("createdAt");
            OffsetDateTime db = (OffsetDateTime) b.get("createdAt");
            if (da == null && db == null) return 0;
            if (da == null) return 1;
            if (db == null) return -1;
            return db.compareTo(da);
        });

        return ResponseEntity.ok(result);
    }

    @PatchMapping("/users/{userId}/plan")
    public ResponseEntity<?> updateUserPlan(
            @PathVariable UUID userId,
            @RequestBody Map<String, Object> payload) {
        User user = userRepository.findById(userId).orElse(null);
        if (user == null) {
            return ResponseEntity.status(404).body(Map.of("error", "Utilisateur introuvable."));
        }

        UserTokensQuota quota = entitlementsService.getOrCreateQuota(user);
        String targetPlan = payload.get("planTier") instanceof String s ? s.trim().toUpperCase(Locale.ROOT) : null;
        Integer customTokenBalance = payload.get("tokenBalance") instanceof Number n ? n.intValue() : null;

        if ("PRO".equals(targetPlan)) {
            int allowance = customTokenBalance != null
                    ? Math.max(0, customTokenBalance)
                    : entitlementsService.getProTokenAllowance();
            entitlementsService.grantComplimentaryPro(quota, allowance, null);
        } else if ("FREE".equals(targetPlan)) {
            entitlementsService.revokeToFree(quota, customTokenBalance);
        } else if (customTokenBalance != null) {
            quota.setTokenBalance(Math.max(0, customTokenBalance));
            quota.setUpdatedAt(OffsetDateTime.now());
        } else {
            return ResponseEntity.badRequest().body(Map.of("error", "Précisez planTier (FREE ou PRO) ou tokenBalance."));
        }

        quotaRepository.save(quota);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("userId", user.getId().toString());
        response.put("email", user.getEmail());
        response.put("planTier", quota.getPlanTier());
        response.put("billingCycle", quota.getBillingCycle());
        response.put("grantedByAdmin", Boolean.TRUE.equals(quota.getGrantedByAdmin()));
        response.put("tokenBalance", quota.getTokenBalance());
        response.put("monthlyTokenLimit", quota.getMonthlyTokenLimit());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/usage/summary")
    public ResponseEntity<Map<String, Object>> getGlobalUsageSummary() {
        long consumedToday = rateLimitService.getGlobalTokensConsumedToday();
        long dailyCap = rateLimitService.getGlobalDailyTokenCap();
        long totalUsers = userRepository.count();

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("tokensConsumedToday", consumedToday);
        summary.put("globalDailyTokenCap", dailyCap);
        summary.put("freemiumEnabled", entitlementsService.isFreemiumEnabled());
        summary.put("freeGlobalAiEnabled", entitlementsService.isFreeGlobalAiEnabled());
        summary.put("stripeConfigured", entitlementsService.isStripeConfigured());
        summary.put("globalGeminiKeyConfigured", globalGeminiKey != null && !globalGeminiKey.isBlank());
        summary.put("globalOpenAiKeyConfigured", globalOpenAiKey != null && !globalOpenAiKey.isBlank());
        summary.put("globalAnthropicKeyConfigured", globalAnthropicKey != null && !globalAnthropicKey.isBlank());
        summary.put("globalGroqKeyConfigured", globalGroqKey != null && !globalGroqKey.isBlank());
        summary.put("serverLlmProvider", serverLlmProvider != null ? serverLlmProvider.trim().toUpperCase(Locale.ROOT) : "GEMINI");
        summary.put("serverKeyConfigured", hasAnyServerKey());
        summary.put("totalUsers", totalUsers);
        return ResponseEntity.ok(summary);
    }

    /**
     * Journal d'usage IA par utilisateur : tokens du jour, tokens et nombre de requêtes de la
     * période de quota courante, dernière activité, quota mensuel et solde.
     */
    @GetMapping("/usage/users")
    public ResponseEntity<List<AdminUserUsageRow>> getUserUsage(
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(name = "limit", required = false, defaultValue = "100") int limit) {
        return ResponseEntity.ok(adminUsageService.getUserUsageReport(query, limit));
    }

    private boolean hasAnyServerKey() {
        return (globalGeminiKey != null && !globalGeminiKey.isBlank())
                || (globalOpenAiKey != null && !globalOpenAiKey.isBlank())
                || (globalAnthropicKey != null && !globalAnthropicKey.isBlank())
                || (globalGroqKey != null && !globalGroqKey.isBlank());
    }

    @GetMapping("/settings")
    public ResponseEntity<Map<String, Object>> getFreemiumSettings() {
        return ResponseEntity.ok(settingsService.toDto(settingsService.getSettings()));
    }

    @PutMapping("/settings")
    public ResponseEntity<Map<String, Object>> updateFreemiumSettings(@RequestBody Map<String, Object> payload) {
        return ResponseEntity.ok(settingsService.toDto(settingsService.updateSettings(payload)));
    }

    @PostMapping("/settings/reset")
    public ResponseEntity<Map<String, Object>> resetFreemiumSettings() {
        return ResponseEntity.ok(settingsService.toDto(settingsService.resetToDefaults()));
    }
}
