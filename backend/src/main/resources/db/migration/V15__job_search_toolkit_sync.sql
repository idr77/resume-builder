-- =============================================================================
-- V15__job_search_toolkit_sync.sql
-- Cloud sync tables for EPIC-F9 job search toolkit modules (US-F65):
--   - wishlist offers (saved job offers)
--   - CRM contacts
--   - message templates (FR / EN)
--   - interview simulator sessions
-- Compatible with both PostgreSQL 17 and H2 MODE=PostgreSQL (no ::jsonb casts).
-- =============================================================================

CREATE TABLE IF NOT EXISTS user_wishlist_offers (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    offers JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_crm_contacts (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    contacts JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_message_templates (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    templates_fr JSONB NOT NULL,
    templates_en JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_interview_simulator_sessions (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    sessions JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
