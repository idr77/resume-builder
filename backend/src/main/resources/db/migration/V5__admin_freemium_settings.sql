-- =============================================================================
-- V5__admin_freemium_settings.sql
-- Runtime-configurable Freemium settings & per-feature Pro toggles for Admin UI
-- Compatible with PostgreSQL 17 and H2 (MODE=PostgreSQL)
-- =============================================================================

CREATE TABLE freemium_settings (
    id                      INTEGER PRIMARY KEY,
    freemium_enabled        BOOLEAN NOT NULL DEFAULT FALSE,
    free_global_ai_enabled  BOOLEAN NOT NULL DEFAULT TRUE,
    free_token_allowance    INTEGER NOT NULL DEFAULT 30000,
    pro_token_allowance     INTEGER NOT NULL DEFAULT 500000,
    global_daily_token_cap  BIGINT NOT NULL DEFAULT 500000,
    free_max_versions       INTEGER NOT NULL DEFAULT 2,
    free_max_applications   INTEGER NOT NULL DEFAULT 5,
    pro_features_csv        TEXT NOT NULL,
    updated_at              TIMESTAMP WITH TIME ZONE NOT NULL
);
