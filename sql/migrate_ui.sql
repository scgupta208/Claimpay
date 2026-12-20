-- Additive migration for existing ClaimPay databases.

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_guest BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(20) NOT NULL DEFAULT 'email';
ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_subject TEXT;

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(50);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS age_range VARCHAR(50);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS marital_status VARCHAR(50);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS children VARCHAR(30);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS child_count VARCHAR(20);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS child_bands JSONB NOT NULL DEFAULT '[]';
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS income VARCHAR(50);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS home_status VARCHAR(50);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS face_id BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS plan_id VARCHAR(40) NOT NULL DEFAULT 'monthly';
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS tracker_saved BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE claim_categories ADD COLUMN IF NOT EXISTS slug VARCHAR(40);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS slug VARCHAR(80);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS logo_key VARCHAR(80);

ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS claim_updates_email BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS payments_email BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS opportunities_email BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS reminders_email BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS push_claims BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS push_payments BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS push_opportunities BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE user_notification_preferences ADD COLUMN IF NOT EXISTS push_tips BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS plans (
    id VARCHAR(40) PRIMARY KEY,
    title VARCHAR(80) NOT NULL,
    price_label VARCHAR(80) NOT NULL,
    badge VARCHAR(80) NOT NULL,
    tone VARCHAR(20) NOT NULL CHECK (tone IN ('blue', 'green', 'best')),
    save_label VARCHAR(40),
    amount_cents INT NOT NULL,
    interval_label VARCHAR(40) NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS catalog_brands (
    id VARCHAR(80) PRIMARY KEY,
    label VARCHAR(80) NOT NULL,
    payout_value INT NOT NULL DEFAULT 350,
    display_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS catalog_money_goals (
    id VARCHAR(80) PRIMARY KEY,
    label VARCHAR(80) NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS user_onboarding (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    completed BOOLEAN NOT NULL DEFAULT false,
    is_assist_member BOOLEAN NOT NULL DEFAULT false,
    lost_receipt VARCHAR(20) NOT NULL DEFAULT 'Not sure',
    selected_brands JSONB NOT NULL DEFAULT '["Facebook"]',
    extra_money_goal VARCHAR(80) NOT NULL DEFAULT 'Paying Bills',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender VARCHAR(20) NOT NULL CHECK (sender IN ('user', 'agent')),
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_claim_categories_slug ON claim_categories(slug) WHERE slug IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_claims_slug_unique ON claims(slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_chat_messages_user ON chat_messages(user_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_subject ON users(auth_provider, provider_subject) WHERE provider_subject IS NOT NULL;
