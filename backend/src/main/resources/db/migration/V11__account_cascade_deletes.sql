-- =============================================================================
-- V11__account_cascade_deletes.sql
-- Ensure all user-owned foreign keys cascade on account deletion (Lot 3 RGPD).
-- Explicit cleanup is still performed by AccountService; cascades act as a safety net.
-- Works on PostgreSQL 17 (default constraint names dropped before re-adding).
-- =============================================================================

ALTER TABLE resumes DROP CONSTRAINT IF EXISTS resumes_user_id_fkey;
ALTER TABLE resumes ADD CONSTRAINT fk_resumes_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE resume_versions DROP CONSTRAINT IF EXISTS resume_versions_resume_id_fkey;
ALTER TABLE resume_versions ADD CONSTRAINT fk_resume_versions_resume_id FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE;

ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_user_id_fkey;
ALTER TABLE applications ADD CONSTRAINT fk_applications_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE interview_steps DROP CONSTRAINT IF EXISTS interview_steps_application_id_fkey;
ALTER TABLE interview_steps ADD CONSTRAINT fk_interview_steps_application_id FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE;

ALTER TABLE user_api_keys DROP CONSTRAINT IF EXISTS user_api_keys_user_id_fkey;
ALTER TABLE user_api_keys ADD CONSTRAINT fk_user_api_keys_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE user_tokens_quota DROP CONSTRAINT IF EXISTS user_tokens_quota_user_id_fkey;
ALTER TABLE user_tokens_quota ADD CONSTRAINT fk_user_tokens_quota_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE token_usage_logs DROP CONSTRAINT IF EXISTS token_usage_logs_user_id_fkey;
ALTER TABLE token_usage_logs ADD CONSTRAINT fk_token_usage_logs_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
