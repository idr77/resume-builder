CREATE TABLE IF NOT EXISTS career_tracking_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    career_tracking JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
