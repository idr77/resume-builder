package com.resumebuilder.service;

import com.resumebuilder.dto.AdminUserUsageRow;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.TokenUsageLogRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Journal d'usage IA administrateur par utilisateur (lot 16).
 *
 * <p>Les agrégats sont calculés en base via des requêtes JPQL {@code GROUP BY} par utilisateur :
 * une requête pour les quotas, une par date de début de période de quota distincte (généralement
 * une seule : minuit UTC du mois courant, ou le début de la période Pro), une pour le jour courant
 * et une pour la dernière activité. Aucun log n'est chargé en mémoire et aucun N+1 n'est introduit.</p>
 */
@Service
public class AdminUsageService {

    /** Plafond du nombre de lignes renvoyées par l'endpoint admin. */
    public static final int MAX_LIMIT = 100;

    private final UserRepository userRepository;
    private final UserTokensQuotaRepository quotaRepository;
    private final TokenUsageLogRepository tokenUsageLogRepository;
    private final PlanEntitlementsService entitlementsService;

    public AdminUsageService(UserRepository userRepository,
                             UserTokensQuotaRepository quotaRepository,
                             TokenUsageLogRepository tokenUsageLogRepository,
                             PlanEntitlementsService entitlementsService) {
        this.userRepository = userRepository;
        this.quotaRepository = quotaRepository;
        this.tokenUsageLogRepository = tokenUsageLogRepository;
        this.entitlementsService = entitlementsService;
    }

    /**
     * Construit le résumé d'usage IA par utilisateur, trié par consommation mensuelle décroissante.
     *
     * @param query recherche optionnelle sur l'email (insensible à la casse)
     * @param limit nombre maximal de lignes (plafonné à {@link #MAX_LIMIT})
     */
    @Transactional(readOnly = true)
    public List<AdminUserUsageRow> getUserUsageReport(String query, int limit) {
        int effectiveLimit = Math.max(1, Math.min(MAX_LIMIT, limit));
        String trimmedQuery = query != null ? query.trim() : "";
        List<User> users = trimmedQuery.isEmpty()
                ? userRepository.findAll()
                : userRepository.findByEmailContainingIgnoreCase(trimmedQuery);
        if (users.isEmpty()) {
            return List.of();
        }

        List<UUID> userIds = new ArrayList<>(users.size());
        for (User user : users) {
            userIds.add(user.getId());
        }

        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime startOfDayUtc = now.withOffsetSameInstant(ZoneOffset.UTC)
                .toLocalDate()
                .atStartOfDay()
                .atOffset(ZoneOffset.UTC);
        OffsetDateTime startOfMonthUtc = startOfDayUtc.withDayOfMonth(1);

        Map<UUID, UserTokensQuota> quotas = new HashMap<>();
        for (UserTokensQuota quota : quotaRepository.findByUserIdIn(userIds)) {
            quotas.put(quota.getUserId(), quota);
        }

        // Regroupe les utilisateurs par début de période de quota pour borner les agrégats mensuels.
        Map<OffsetDateTime, List<UUID>> usersByPeriodStart = new LinkedHashMap<>();
        for (User user : users) {
            OffsetDateTime periodStart = resolveQuotaPeriodStart(quotas.get(user.getId()), now, startOfMonthUtc);
            usersByPeriodStart.computeIfAbsent(periodStart, key -> new ArrayList<>()).add(user.getId());
        }

        Map<UUID, long[]> monthAggregates = new HashMap<>();
        for (Map.Entry<OffsetDateTime, List<UUID>> entry : usersByPeriodStart.entrySet()) {
            List<Object[]> rows = tokenUsageLogRepository.aggregateUsageByUsersSince(entry.getValue(), entry.getKey());
            if (rows == null) {
                continue;
            }
            for (Object[] row : rows) {
                UUID userId = (UUID) row[0];
                long[] aggregate = monthAggregates.computeIfAbsent(userId, key -> new long[]{0L, 0L});
                aggregate[0] += toLong(row[1]);
                aggregate[1] += toLong(row[2]);
            }
        }

        Map<UUID, Long> todayTokens = new HashMap<>();
        List<Object[]> todayRows = tokenUsageLogRepository.sumTokensByUsersSince(userIds, startOfDayUtc);
        if (todayRows != null) {
            for (Object[] row : todayRows) {
                todayTokens.put((UUID) row[0], toLong(row[1]));
            }
        }

        Map<UUID, OffsetDateTime> lastActivity = new HashMap<>();
        List<Object[]> activityRows = tokenUsageLogRepository.findLastActivityByUsers(userIds);
        if (activityRows != null) {
            for (Object[] row : activityRows) {
                lastActivity.put((UUID) row[0], (OffsetDateTime) row[1]);
            }
        }

        int freeAllowance = entitlementsService.getFreeTokenAllowance();
        List<AdminUserUsageRow> result = new ArrayList<>(users.size());
        for (User user : users) {
            UserTokensQuota quota = quotas.get(user.getId());
            boolean effectivePro = quota != null && quota.isEffectivePro(now);
            int monthlyLimit = quota != null && quota.getMonthlyTokenLimit() != null
                    ? quota.getMonthlyTokenLimit()
                    : freeAllowance;
            int balance = quota != null && quota.getTokenBalance() != null
                    ? quota.getTokenBalance()
                    : freeAllowance;
            long[] aggregate = monthAggregates.getOrDefault(user.getId(), new long[]{0L, 0L});

            result.add(new AdminUserUsageRow(
                    user.getId().toString(),
                    user.getEmail(),
                    user.getRole(),
                    effectivePro ? "PRO" : "FREE",
                    todayTokens.getOrDefault(user.getId(), 0L),
                    aggregate[0],
                    aggregate[1],
                    lastActivity.get(user.getId()),
                    monthlyLimit,
                    balance,
                    quota != null ? quota.getQuotaResetAt() : null
            ));
        }

        result.sort(Comparator.comparingLong(AdminUserUsageRow::tokensUsedMonth).reversed()
                .thenComparing(AdminUserUsageRow::email, Comparator.nullsLast(String::compareToIgnoreCase)));

        if (result.size() > effectiveLimit) {
            return new ArrayList<>(result.subList(0, effectiveLimit));
        }
        return result;
    }

    /**
     * Début de la période de quota applicable : début du cycle Pro ({@code quotaResetAt - 1 mois})
     * s'il est défini et à venir, sinon le premier jour du mois courant en UTC.
     */
    public static OffsetDateTime resolveQuotaPeriodStart(UserTokensQuota quota,
                                                         OffsetDateTime now,
                                                         OffsetDateTime startOfMonthUtc) {
        if (quota != null && quota.getQuotaResetAt() != null && quota.getQuotaResetAt().isAfter(now)) {
            return quota.getQuotaResetAt().minusMonths(1);
        }
        return startOfMonthUtc;
    }

    private static long toLong(Object value) {
        return value instanceof Number number ? number.longValue() : 0L;
    }
}
