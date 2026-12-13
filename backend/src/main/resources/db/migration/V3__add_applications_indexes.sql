-- Indexes to speed up user-scoped job application queries and interview step joins
CREATE INDEX IF NOT EXISTS idx_applications_user_id_created_at
    ON applications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interview_steps_application_id
    ON interview_steps (application_id);
