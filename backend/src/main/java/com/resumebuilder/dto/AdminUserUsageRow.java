package com.resumebuilder.dto;

import java.time.OffsetDateTime;

/**
 * Ligne du journal d'usage IA par utilisateur retournée par {@code GET /api/admin/usage/users}.
 *
 * @param userId             identifiant de l'utilisateur
 * @param email              email du compte
 * @param role               rôle Spring Security (ex. ROLE_USER, ROLE_ADMIN)
 * @param planTier           plan effectif au moment de la requête (PRO ou FREE)
 * @param tokensUsedToday    tokens consommés depuis minuit UTC
 * @param tokensUsedMonth    tokens consommés sur la période de quota courante
 * @param requestCount       nombre de requêtes IA sur la période de quota courante
 * @param lastActivity       date de la dernière requête IA (toutes périodes), null si aucune
 * @param monthlyTokenLimit  plafond mensuel du quota (ou allocation Free par défaut)
 * @param tokenBalance       solde de tokens restant
 * @param quotaResetAt       date de réinitialisation du quota, null si aucun cycle
 */
public record AdminUserUsageRow(
        String userId,
        String email,
        String role,
        String planTier,
        long tokensUsedToday,
        long tokensUsedMonth,
        long requestCount,
        OffsetDateTime lastActivity,
        int monthlyTokenLimit,
        int tokenBalance,
        OffsetDateTime quotaResetAt
) {
}
