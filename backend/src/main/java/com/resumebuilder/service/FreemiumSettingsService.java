package com.resumebuilder.service;

import com.resumebuilder.entity.FreemiumSettings;
import com.resumebuilder.repository.FreemiumSettingsRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class FreemiumSettingsService {

    public static final List<String> ALL_CONFIGURABLE_FEATURES = List.of(
            "templates_premium",
            "colors_premium",
            "unlimited_versions",
            "version_locking",
            "unlimited_applications",
            "global_optimize",
            "translate_cv",
            "cover_letter",
            "ats_advisor",
            "interview_prep",
            "salary_estimate",
            "skills_dossier",
            "onenote_export",
            "chat_multimodal",
            "advanced_ai_models",
            "public_share",
            "toolkit_cloud_sync",
            "skill_gap_analysis"
    );

    private final FreemiumSettingsRepository repository;

    @Value("${app.freemium.enabled:false}")
    private boolean defaultFreemiumEnabled;

    @Value("${app.freemium.free-global-ai-enabled:true}")
    private boolean defaultFreeGlobalAiEnabled;

    @Value("${app.freemium.free-token-allowance:30000}")
    private int defaultFreeTokenAllowance;

    @Value("${app.freemium.pro-token-allowance:500000}")
    private int defaultProTokenAllowance;

    @Value("${app.freemium.global-daily-token-cap:500000}")
    private long defaultGlobalDailyTokenCap;

    @Value("${app.freemium.free-max-versions:2}")
    private int defaultFreeMaxVersions;

    @Value("${app.freemium.free-max-applications:5}")
    private int defaultFreeMaxApplications;

    public FreemiumSettingsService(FreemiumSettingsRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public FreemiumSettings getSettings() {
        return repository.findById(FreemiumSettings.SINGLETON_ID)
                .orElseGet(() -> repository.save(buildDefaultEntity()));
    }

    @Transactional
    public FreemiumSettings resetToDefaults() {
        FreemiumSettings defaults = buildDefaultEntity();
        defaults.setUpdatedAt(OffsetDateTime.now());
        return repository.save(defaults);
    }

    @Transactional
    public FreemiumSettings updateSettings(Map<String, Object> payload) {
        FreemiumSettings current = getSettings();

        if (payload.get("freemiumEnabled") instanceof Boolean b) {
            current.setFreemiumEnabled(b);
        }
        if (payload.get("freeGlobalAiEnabled") instanceof Boolean b) {
            current.setFreeGlobalAiEnabled(b);
        }
        if (payload.get("freeTokenAllowance") instanceof Number n) {
            current.setFreeTokenAllowance(clampInt(n.intValue(), 0, 10_000_000));
        }
        if (payload.get("proTokenAllowance") instanceof Number n) {
            current.setProTokenAllowance(clampInt(n.intValue(), 1000, 50_000_000));
        }
        if (payload.get("globalDailyTokenCap") instanceof Number n) {
            current.setGlobalDailyTokenCap(Math.max(0L, Math.min(n.longValue(), 100_000_000L)));
        }
        if (payload.get("freeMaxVersions") instanceof Number n) {
            current.setFreeMaxVersions(clampInt(n.intValue(), 1, 100));
        }
        if (payload.get("freeMaxApplications") instanceof Number n) {
            current.setFreeMaxApplications(clampInt(n.intValue(), 1, 500));
        }
        if (payload.get("proFeatures") instanceof List<?> rawList) {
            Set<String> valid = new LinkedHashSet<>();
            for (Object item : rawList) {
                if (item instanceof String key) {
                    String normalized = key.trim().toLowerCase(Locale.ROOT);
                    if (ALL_CONFIGURABLE_FEATURES.contains(normalized)) {
                        valid.add(normalized);
                    }
                }
            }
            current.setProFeaturesCsv(String.join(",", valid));
        }

        current.setUpdatedAt(OffsetDateTime.now());
        return repository.save(current);
    }

    public Set<String> getProOnlyFeatures(FreemiumSettings settings) {
        if (settings == null || settings.getProFeaturesCsv() == null || settings.getProFeaturesCsv().isBlank()) {
            return Collections.emptySet();
        }
        Set<String> result = new LinkedHashSet<>();
        for (String part : settings.getProFeaturesCsv().split(",")) {
            String trimmed = part.trim().toLowerCase(Locale.ROOT);
            if (!trimmed.isEmpty() && ALL_CONFIGURABLE_FEATURES.contains(trimmed)) {
                result.add(trimmed);
            }
        }
        return result;
    }

    public Map<String, Object> toDto(FreemiumSettings s) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("freemiumEnabled", Boolean.TRUE.equals(s.getFreemiumEnabled()));
        map.put("freeGlobalAiEnabled", Boolean.TRUE.equals(s.getFreeGlobalAiEnabled()));
        map.put("freeTokenAllowance", s.getFreeTokenAllowance());
        map.put("proTokenAllowance", s.getProTokenAllowance());
        map.put("globalDailyTokenCap", s.getGlobalDailyTokenCap());
        map.put("freeMaxVersions", s.getFreeMaxVersions());
        map.put("freeMaxApplications", s.getFreeMaxApplications());
        map.put("proFeatures", new ArrayList<>(getProOnlyFeatures(s)));
        map.put("allFeatures", ALL_CONFIGURABLE_FEATURES);
        map.put("updatedAt", s.getUpdatedAt());
        return map;
    }

    private FreemiumSettings buildDefaultEntity() {
        FreemiumSettings entity = new FreemiumSettings();
        entity.setId(FreemiumSettings.SINGLETON_ID);
        entity.setFreemiumEnabled(defaultFreemiumEnabled);
        entity.setFreeGlobalAiEnabled(defaultFreeGlobalAiEnabled);
        entity.setFreeTokenAllowance(defaultFreeTokenAllowance);
        entity.setProTokenAllowance(defaultProTokenAllowance);
        entity.setGlobalDailyTokenCap(defaultGlobalDailyTokenCap);
        entity.setFreeMaxVersions(defaultFreeMaxVersions);
        entity.setFreeMaxApplications(defaultFreeMaxApplications);
        entity.setProFeaturesCsv(String.join(",", ALL_CONFIGURABLE_FEATURES));
        entity.setUpdatedAt(OffsetDateTime.now());
        return entity;
    }

    private static int clampInt(int value, int min, int max) {
        return Math.max(min, Math.min(value, max));
    }
}
