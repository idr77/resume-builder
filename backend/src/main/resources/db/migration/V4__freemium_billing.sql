-- =============================================================================
-- V3__freemium_billing.sql
-- Freemium plan entitlements, Admin complimentary Pro & Stripe billing schema
-- Compatible with PostgreSQL 17 and H2 (MODE=PostgreSQL)
-- =============================================================================

ALTER TABLE user_tokens_quota
    ADD COLUMN plan_tier VARCHAR(30) NOT NULL DEFAULT 'FREE';

ALTER TABLE user_tokens_quota
    ADD COLUMN billing_cycle VARCHAR(30) NOT NULL DEFAULT 'NONE';

ALTER TABLE user_tokens_quota
    ADD COLUMN monthly_token_limit INTEGER NOT NULL DEFAULT 30000;

ALTER TABLE user_tokens_quota
    ADD COLUMN quota_reset_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE user_tokens_quota
    ADD COLUMN stripe_customer_id VARCHAR(255);

ALTER TABLE user_tokens_quota
    ADD COLUMN stripe_subscription_id VARCHAR(255);

ALTER TABLE user_tokens_quota
    ADD COLUMN cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE user_tokens_quota
    ADD COLUMN granted_by_admin BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX idx_user_tokens_quota_stripe_customer
    ON user_tokens_quota (stripe_customer_id);

CREATE UNIQUE INDEX idx_user_tokens_quota_stripe_sub
    ON user_tokens_quota (stripe_subscription_id);

CREATE TABLE stripe_webhook_events (
    event_id     VARCHAR(255) PRIMARY KEY,
    event_type   VARCHAR(100) NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_token_usage_logs_user_created
    ON token_usage_logs (user_id, created_at);

CREATE INDEX idx_token_usage_logs_created
    ON token_usage_logs (created_at);
