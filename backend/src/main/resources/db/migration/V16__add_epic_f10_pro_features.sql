-- =============================================================================
-- V16__add_epic_f10_pro_features.sql
-- Idempotently enables EPIC-F10 Pro feature flags on existing freemium_settings
-- Compatible with PostgreSQL 17 and H2 (MODE=PostgreSQL)
-- =============================================================================

UPDATE freemium_settings
SET pro_features_csv = CASE
        WHEN TRIM(pro_features_csv) = '' THEN 'toolkit_cloud_sync'
        ELSE pro_features_csv || ',toolkit_cloud_sync'
    END,
    updated_at = CURRENT_TIMESTAMP
WHERE id = 1
  AND pro_features_csv NOT LIKE '%toolkit_cloud_sync%';

UPDATE freemium_settings
SET pro_features_csv = CASE
        WHEN TRIM(pro_features_csv) = '' THEN 'skill_gap_analysis'
        ELSE pro_features_csv || ',skill_gap_analysis'
    END,
    updated_at = CURRENT_TIMESTAMP
WHERE id = 1
  AND pro_features_csv NOT LIKE '%skill_gap_analysis%';
