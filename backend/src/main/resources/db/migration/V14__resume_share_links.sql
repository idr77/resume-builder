-- =============================================================================
-- V14__resume_share_links.sql
-- Public read-only share links for a resume version (Pro feature, lot 15).
-- The clear token is NEVER stored: only its SHA-256 hex digest (CHAR(64)).
-- Links can expire (expires_at) or be revoked (revoked_at); view counters are
-- incremented atomically on each public read.
-- =============================================================================

CREATE TABLE resume_share_links (
    id                UUID PRIMARY KEY,
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resume_version_id UUID NOT NULL REFERENCES resume_versions(id) ON DELETE CASCADE,
    token_hash        CHAR(64) NOT NULL UNIQUE,
    created_at        TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at        TIMESTAMP WITH TIME ZONE,
    revoked_at        TIMESTAMP WITH TIME ZONE,
    view_count        INTEGER NOT NULL DEFAULT 0,
    last_viewed_at    TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_resume_share_links_user_id ON resume_share_links(user_id);
CREATE INDEX idx_resume_share_links_version_id ON resume_share_links(resume_version_id);
