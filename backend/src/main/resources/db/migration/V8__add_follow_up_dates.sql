ALTER TABLE applications ADD COLUMN IF NOT EXISTS next_follow_up_date VARCHAR(100);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS last_contact_date VARCHAR(100);
