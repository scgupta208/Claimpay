-- ==============================================================================
-- 001 — Admin panel revisions (settlement listing fields, qualifying answers,
-- four-stage tracking, internal notes, settlement-wide notifications)
--
-- Safe to run more than once:
--   psql "$DATABASE_URL" -f sql/migrations/001_admin_revisions.sql
-- ==============================================================================

BEGIN;

-- Settlement listing fields
ALTER TABLE claims ADD COLUMN IF NOT EXISTS listing_type VARCHAR(50);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS qualify_points JSONB NOT NULL DEFAULT '[]';
ALTER TABLE claims ADD COLUMN IF NOT EXISTS company_website TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS settlement_website TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS administrator_name VARCHAR(255);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS case_filed_date DATE;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS case_number VARCHAR(100);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;
COMMENT ON COLUMN claims.external_url IS 'Official claim form / direct filing link';

-- Qualifying answers: a user's answer qualifies when it is one of these values
ALTER TABLE eligibility_questions ADD COLUMN IF NOT EXISTS qualifying_answers JSONB NOT NULL DEFAULT '[]';

-- Carry simple "{question: n, equals: x}" rules over as qualifying answers
UPDATE eligibility_questions q
SET qualifying_answers = jsonb_build_array(r.definition->>'equals')
FROM eligibility_rules r,
     LATERAL (
       SELECT id, ROW_NUMBER() OVER (ORDER BY display_order, created_at) AS n
       FROM eligibility_questions WHERE claim_id = r.claim_id
     ) ordered
WHERE r.claim_id = q.claim_id
  AND r.is_active
  AND r.definition ? 'equals'
  AND ordered.id = q.id
  AND ordered.n = (r.definition->>'question')::int
  AND q.qualifying_answers = '[]'::jsonb;

-- Tracking stages: Ready to File → Filed → Under Review → Processing → Paid
ALTER TABLE user_claims DROP CONSTRAINT IF EXISTS user_claims_status_check;
UPDATE user_claims SET status = CASE status
  WHEN 'APPROVED' THEN 'PROCESSING'
  WHEN 'COMPLETED' THEN 'PAID'
  WHEN 'REJECTED' THEN 'UNDER_REVIEW'
  ELSE status END;
UPDATE user_claim_status_history SET
  old_status = CASE old_status WHEN 'APPROVED' THEN 'PROCESSING' WHEN 'COMPLETED' THEN 'PAID' WHEN 'REJECTED' THEN 'UNDER_REVIEW' ELSE old_status END,
  new_status = CASE new_status WHEN 'APPROVED' THEN 'PROCESSING' WHEN 'COMPLETED' THEN 'PAID' WHEN 'REJECTED' THEN 'UNDER_REVIEW' ELSE new_status END;
ALTER TABLE user_claims ADD CONSTRAINT user_claims_status_check
  CHECK (status IN ('READY_TO_FILE', 'FILED', 'UNDER_REVIEW', 'PROCESSING', 'PAID'));

-- submitted_at is the date the user actually filed (NULL while Ready to File);
-- created_at is when they started tracking in the app.
ALTER TABLE user_claims ALTER COLUMN submitted_at DROP DEFAULT;
ALTER TABLE user_claims ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMPTZ;
ALTER TABLE user_claims ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12, 2);
ALTER TABLE user_claims ADD COLUMN IF NOT EXISTS paid_reported_at TIMESTAMPTZ;

UPDATE user_claims uc SET status_updated_at = (
  SELECT MAX(h.created_at)
  FROM user_claim_status_history h JOIN users u ON u.id = h.changed_by
  WHERE h.user_claim_id = uc.id AND u.role IN ('ADMIN', 'SUPER_ADMIN')
) WHERE status_updated_at IS NULL;

-- Private staff notes on a tracked claim
CREATE TABLE IF NOT EXISTS user_claim_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_claim_id UUID NOT NULL REFERENCES user_claims(id) ON DELETE CASCADE,
    author_id UUID REFERENCES users(id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_claim_notes_claim ON user_claim_notes(user_claim_id);

-- Notifications sent from the admin composer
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

COMMIT;
