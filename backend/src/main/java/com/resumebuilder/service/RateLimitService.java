package com.resumebuilder.service;

import com.resumebuilder.exception.QuotaLimitExceededException;
import com.resumebuilder.exception.RateLimitExceededException;
import com.resumebuilder.repository.TokenUsageLogRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class RateLimitService {

    private static final int SIGNUP_MAX_PER_HOUR = 8;
    private static final long SIGNUP_WINDOW_SECONDS = 3600;
    private static final int LLM_MAX_PER_MINUTE = 15;
    private static final long LLM_WINDOW_SECONDS = 60;
    private static final int JOB_EXTRACT_MAX_PER_MINUTE = 10;
    private static final long JOB_EXTRACT_WINDOW_SECONDS = 60;
    private static final int PUBLIC_SHARE_MAX_PER_MINUTE = 60;
    private static final long PUBLIC_SHARE_WINDOW_SECONDS = 60;

    private final TokenUsageLogRepository tokenUsageLogRepository;
    private final FreemiumSettingsService settingsService;
    private final ConcurrentHashMap<String, Deque<Instant>> signupBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, Deque<Instant>> llmBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Deque<Instant>> jobExtractBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Deque<Instant>> publicShareBuckets = new ConcurrentHashMap<>();

    @Value("${app.freemium.global-daily-token-cap:500000}")
    private long globalDailyTokenCap;

    public RateLimitService(TokenUsageLogRepository tokenUsageLogRepository,
                            FreemiumSettingsService settingsService) {
        this.tokenUsageLogRepository = tokenUsageLogRepository;
        this.settingsService = settingsService;
    }

    public void checkSignupRateLimit(String clientIp) {
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        Deque<Instant> timestamps = signupBuckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        enforceWindow(timestamps, SIGNUP_MAX_PER_HOUR, SIGNUP_WINDOW_SECONDS,
                "Trop de tentatives d'inscription depuis cette adresse IP. Veuillez réessayer plus tard.");
    }

    public void checkJobExtractRateLimit(String clientKey) {
        String key = (clientKey == null || clientKey.isBlank()) ? "unknown" : clientKey.trim();
        Deque<Instant> timestamps = jobExtractBuckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        enforceWindow(timestamps, JOB_EXTRACT_MAX_PER_MINUTE, JOB_EXTRACT_WINDOW_SECONDS,
                "Trop d'imports d'offres par URL en peu de temps. Veuillez patienter quelques secondes.");
    }

    public void checkPublicShareRateLimit(String clientKey) {
        String key = (clientKey == null || clientKey.isBlank()) ? "unknown" : clientKey.trim();
        Deque<Instant> timestamps = publicShareBuckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        enforceWindow(timestamps, PUBLIC_SHARE_MAX_PER_MINUTE, PUBLIC_SHARE_WINDOW_SECONDS,
                "Trop de consultations de liens partagés depuis cette adresse IP. Veuillez réessayer dans un instant.");
    }

    public void checkLlmRateLimit(UUID userId) {
        Deque<Instant> timestamps = llmBuckets.computeIfAbsent(userId, k -> new ArrayDeque<>());
        enforceWindow(timestamps, LLM_MAX_PER_MINUTE, LLM_WINDOW_SECONDS,
                "Trop de requêtes IA en peu de temps. Veuillez patienter quelques secondes.");
    }

    public void checkGlobalDailyTokenCap() {
        long effectiveCap = getGlobalDailyTokenCap();
        if (effectiveCap <= 0) {
            return;
        }
        long consumedToday = getGlobalTokensConsumedToday();
        if (consumedToday >= effectiveCap) {
            throw new QuotaLimitExceededException(
                    "GLOBAL_AI_CAP_REACHED",
                    "Le plafond quotidien global d'IA du serveur a été atteint. Ajoutez votre clé API personnelle dans les paramètres ou réessayez demain."
            );
        }
    }

    public long getGlobalTokensConsumedToday() {
        OffsetDateTime startOfDayUtc = OffsetDateTime.now(ZoneOffset.UTC)
                .toLocalDate()
                .atStartOfDay()
                .atOffset(ZoneOffset.UTC);
        return tokenUsageLogRepository.sumTokensConsumedSince(startOfDayUtc);
    }

    public long getGlobalDailyTokenCap() {
        if (settingsService != null) {
            Long liveCap = settingsService.getSettings().getGlobalDailyTokenCap();
            if (liveCap != null) {
                return liveCap;
            }
        }
        return globalDailyTokenCap;
    }

    private void enforceWindow(Deque<Instant> deque, int maxRequests, long windowSeconds, String errorMessage) {
        Instant now = Instant.now();
        Instant cutoff = now.minusSeconds(windowSeconds);
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst().isBefore(cutoff)) {
                deque.pollFirst();
            }
            if (deque.size() >= maxRequests) {
                throw new RateLimitExceededException(errorMessage);
            }
            deque.addLast(now);
        }
    }
}
