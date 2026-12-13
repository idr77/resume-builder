package com.resumebuilder.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public record EntitlementsResponse(
        String planTier,
        String subscriptionStatus,
        String billingCycle,
        boolean effectivePro,
        boolean admin,
        boolean freemiumEnabled,
        boolean freeGlobalAiEnabled,
        boolean stripeConfigured,
        boolean hasPersonalApiKey,
        boolean grantedByAdmin,
        boolean cancelAtPeriodEnd,
        int tokenBalance,
        int monthlyTokenLimit,
        OffsetDateTime quotaResetAt,
        OffsetDateTime subscriptionEndsAt,
        int maxVersions,
        int maxApplications,
        List<String> allowedTemplates,
        List<String> allowedColors,
        List<String> allowedModels,
        Map<String, Boolean> features
) {}
