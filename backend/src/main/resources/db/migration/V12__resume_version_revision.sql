-- =============================================================================
-- V12__resume_version_revision.sql
-- Optimistic concurrency for resume versions: monotonic revision + reliable
-- last-updated timestamp. Backward compatible: existing rows default to 1 and
-- inherit their created_at timestamp as updated_at.
-- =============================================================================

ALTER TABLE resume_versions ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE resume_versions ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE;

UPDATE resume_versions SET updated_at = created_at WHERE updated_at IS NULL;
