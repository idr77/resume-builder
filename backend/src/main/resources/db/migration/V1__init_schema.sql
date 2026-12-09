-- =============================================================================
-- V1__init_schema.sql
-- Initial relational schema for ResumeBuilder (PostgreSQL 17 & H2 MODE=PostgreSQL)
-- =============================================================================

CREATE TABLE users (
    id            UUID PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(255) NOT NULL DEFAULT 'ROLE_USER',
    created_at    TIMESTAMP WITH TIME ZONE,
    updated_at    TIMESTAMP WITH TIME ZONE
);

CREATE TABLE resumes (
    id             UUID PRIMARY KEY,
    user_id        UUID NOT NULL REFERENCES users(id),
    title          VARCHAR(100) NOT NULL,
    language       VARCHAR(10) NOT NULL DEFAULT 'fr',
    photo_url      TEXT,
    style_settings JSONB NOT NULL,
    created_at     TIMESTAMP WITH TIME ZONE,
    updated_at     TIMESTAMP WITH TIME ZONE
);

CREATE TABLE resume_versions (
    id           UUID PRIMARY KEY,
    resume_id    UUID NOT NULL REFERENCES resumes(id),
    version_name VARCHAR(255) NOT NULL,
    resume_data  JSONB NOT NULL,
    is_locked    BOOLEAN DEFAULT FALSE,
    created_at   TIMESTAMP WITH TIME ZONE
);

CREATE TABLE applications (
    id                        UUID PRIMARY KEY,
    user_id                   UUID NOT NULL REFERENCES users(id),
    company_name              VARCHAR(255) NOT NULL,
    role_title                VARCHAR(255) NOT NULL,
    job_description           TEXT,
    applied_date              VARCHAR(100) NOT NULL,
    status                    VARCHAR(50) NOT NULL DEFAULT 'draft',
    skills_dossier_file_name  VARCHAR(255),
    skills_dossier_text       TEXT,
    resume_data_used          JSONB,
    resume_version_id         VARCHAR(100),
    notes                     TEXT,
    cover_letter_text         TEXT,
    company_type              VARCHAR(50),
    location                  VARCHAR(255),
    contract_type             VARCHAR(50),
    salary_expectation        DOUBLE PRECISION,
    salary_offer              DOUBLE PRECISION,
    tjm_expectation           DOUBLE PRECISION,
    tjm_offer                 DOUBLE PRECISION,
    salary_estimate_ai_result TEXT,
    created_at                TIMESTAMP WITH TIME ZONE,
    updated_at                TIMESTAMP WITH TIME ZONE
);

CREATE TABLE interview_steps (
    id             UUID PRIMARY KEY,
    application_id UUID NOT NULL REFERENCES applications(id),
    title          VARCHAR(150) NOT NULL,
    status         VARCHAR(50) NOT NULL DEFAULT 'pending',
    notes          TEXT,
    ai_prep        TEXT,
    date           VARCHAR(50),
    created_at     TIMESTAMP WITH TIME ZONE,
    updated_at     TIMESTAMP WITH TIME ZONE
);

CREATE TABLE user_api_keys (
    id                UUID PRIMARY KEY,
    user_id           UUID NOT NULL REFERENCES users(id),
    provider          VARCHAR(50) NOT NULL,
    encrypted_api_key TEXT NOT NULL,
    encryption_iv     VARCHAR(50) NOT NULL,
    created_at        TIMESTAMP WITH TIME ZONE,
    updated_at        TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uk_user_api_keys_user_provider UNIQUE (user_id, provider)
);

CREATE TABLE user_tokens_quota (
    user_id              UUID PRIMARY KEY REFERENCES users(id),
    token_balance        INTEGER NOT NULL DEFAULT 50000,
    subscription_status  VARCHAR(50) NOT NULL DEFAULT 'FREE',
    subscription_ends_at TIMESTAMP WITH TIME ZONE,
    updated_at           TIMESTAMP WITH TIME ZONE
);

CREATE TABLE token_usage_logs (
    id              UUID PRIMARY KEY,
    user_id         UUID NOT NULL REFERENCES users(id),
    feature_used    VARCHAR(100) NOT NULL,
    provider        VARCHAR(50) NOT NULL,
    tokens_consumed INTEGER NOT NULL,
    created_at      TIMESTAMP WITH TIME ZONE
);
