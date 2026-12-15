-- =============================================================================
-- V6__ai_chat_history.sql
-- Multi-session AI chat history persisted per user
-- =============================================================================

CREATE TABLE ai_chat_sessions (
    id         UUID PRIMARY KEY,
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      VARCHAR(160) NOT NULL DEFAULT 'Nouvelle conversation',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_chat_sessions_user_updated
    ON ai_chat_sessions (user_id, updated_at DESC);

CREATE TABLE ai_chat_messages (
    id         UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
    role       VARCHAR(20) NOT NULL,
    content    TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_chat_messages_session_created
    ON ai_chat_messages (session_id, created_at ASC);
