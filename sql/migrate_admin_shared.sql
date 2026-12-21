-- Bring the app database up to the admin console schema so both can share it.

ALTER TABLE claims ADD COLUMN IF NOT EXISTS listing_type VARCHAR(50);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS qualify_points JSONB NOT NULL DEFAULT '[]';
ALTER TABLE claims ADD COLUMN IF NOT EXISTS company_website TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS settlement_website TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS administrator_name VARCHAR(255);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS case_filed_date DATE;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS case_number VARCHAR(100);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS slug VARCHAR(80);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS logo_key VARCHAR(80);

ALTER TABLE eligibility_questions ADD COLUMN IF NOT EXISTS qualifying_answers JSONB NOT NULL DEFAULT '[]';

ALTER TABLE user_claims ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMPTZ;
ALTER TABLE user_claims ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12, 2);
ALTER TABLE user_claims ADD COLUMN IF NOT EXISTS paid_reported_at TIMESTAMPTZ;

ALTER TABLE user_claims DROP CONSTRAINT IF EXISTS user_claims_status_check;
ALTER TABLE user_claims ADD CONSTRAINT user_claims_status_check
  CHECK (status IN (
    'READY_TO_FILE', 'FILED', 'UNDER_REVIEW', 'PROCESSING', 'PAID',
    'APPROVED', 'REJECTED', 'COMPLETED'
  ));

CREATE TABLE IF NOT EXISTS user_claim_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_claim_id UUID NOT NULL REFERENCES user_claims(id) ON DELETE CASCADE,
    author_id UUID REFERENCES users(id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_claim_notes_claim ON user_claim_notes(user_claim_id);

CREATE TABLE IF NOT EXISTS notification_broadcasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    audience VARCHAR(20) NOT NULL CHECK (audience IN ('ALL', 'SETTLEMENT', 'CUSTOM')),
    claim_id UUID REFERENCES claims(id) ON DELETE SET NULL,
    stages JSONB NOT NULL DEFAULT '[]',
    channels JSONB NOT NULL DEFAULT '[]',
    recipient_count INT NOT NULL DEFAULT 0,
    sent_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notification_broadcasts_claim ON notification_broadcasts(claim_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_claims_slug_unique ON claims(slug) WHERE slug IS NOT NULL;

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS push_pending BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS push_delivered_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_notifications_push_pending ON notifications(user_id, push_pending) WHERE push_pending = true;
