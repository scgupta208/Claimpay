-- ==============================================================================
-- ClaimPay PostgreSQL Schema Specification
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone_number VARCHAR(20),
    role VARCHAR(20) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN', 'SUPER_ADMIN')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_guest BOOLEAN NOT NULL DEFAULT false,
    auth_provider VARCHAR(20) NOT NULL DEFAULT 'email' CHECK (auth_provider IN ('email', 'guest', 'apple', 'google')),
    provider_subject TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User Profiles
CREATE TABLE IF NOT EXISTS user_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date_of_birth DATE,
    avatar_url TEXT,
    gender VARCHAR(50),
    age_range VARCHAR(50),
    marital_status VARCHAR(50),
    children VARCHAR(30),
    child_count VARCHAR(20),
    child_bands JSONB NOT NULL DEFAULT '[]',
    income VARCHAR(50),
    home_status VARCHAR(50),
    face_id BOOLEAN NOT NULL DEFAULT false,
    plan_id VARCHAR(40) NOT NULL DEFAULT 'monthly',
    tracker_saved BOOLEAN NOT NULL DEFAULT false,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. User Addresses (Saved Info)
CREATE TABLE IF NOT EXISTS user_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    postal_code VARCHAR(20) NOT NULL,
    country VARCHAR(100) NOT NULL DEFAULT 'USA',
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Claim Categories
CREATE TABLE IF NOT EXISTS claim_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(40) UNIQUE,
    description TEXT,
    icon_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Claims
CREATE TABLE IF NOT EXISTS claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES claim_categories(id) ON DELETE RESTRICT,
    slug VARCHAR(80) UNIQUE,
    logo_key VARCHAR(80),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    provider_name VARCHAR(255) NOT NULL,
    deadline TIMESTAMPTZ,
    payout_amount VARCHAR(100),
    status VARCHAR(50) NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED', 'ARCHIVED', 'DRAFT')),
    eligibility_required BOOLEAN NOT NULL DEFAULT true,
    external_url TEXT, -- official claim form / direct filing link
    content JSONB DEFAULT '{}',
    listing_type VARCHAR(50),
    summary TEXT,
    qualify_points JSONB NOT NULL DEFAULT '[]',
    company_website TEXT,
    settlement_website TEXT,
    administrator_name VARCHAR(255),
    case_filed_date DATE,
    case_number VARCHAR(100),
    last_checked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Eligibility Questions
CREATE TABLE IF NOT EXISTS eligibility_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL,
    question_type VARCHAR(40) NOT NULL CHECK (question_type IN ('YES_NO', 'SINGLE_CHOICE', 'MULTI_CHOICE', 'TEXT', 'DATE')),
    options JSONB DEFAULT '[]',
    qualifying_answers JSONB NOT NULL DEFAULT '[]',
    display_order INT NOT NULL DEFAULT 0,
    is_required BOOLEAN NOT NULL DEFAULT true,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Eligibility Rules
CREATE TABLE IF NOT EXISTS eligibility_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    rule_name VARCHAR(255) NOT NULL,
    definition JSONB NOT NULL,
    result VARCHAR(50) NOT NULL CHECK (result IN ('ELIGIBLE', 'INELIGIBLE', 'REVIEW_NEEDED')),
    priority INT NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. User Eligibility Answers & Results
CREATE TABLE IF NOT EXISTS user_eligibility_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES eligibility_questions(id) ON DELETE CASCADE,
    answer_value JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_eligibility_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    eligible BOOLEAN NOT NULL,
    reason TEXT,
    answers_snapshot JSONB NOT NULL,
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Tracked Claims (user_claims) & Status History
CREATE TABLE IF NOT EXISTS user_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'FILED' CHECK (status IN ('READY_TO_FILE', 'FILED', 'UNDER_REVIEW', 'PROCESSING', 'PAID', 'APPROVED', 'REJECTED', 'COMPLETED')),
    reference_number VARCHAR(100), -- official confirmation number
    submitted_at TIMESTAMPTZ, -- date the user actually filed; created_at is when tracking started
    completed_at TIMESTAMPTZ,
    notes TEXT,
    status_updated_at TIMESTAMPTZ, -- last status change made by staff
    paid_amount NUMERIC(12, 2),
    paid_reported_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, claim_id)
);

CREATE TABLE IF NOT EXISTS user_claim_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_claim_id UUID NOT NULL REFERENCES user_claims(id) ON DELETE CASCADE,
    old_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    changed_by UUID REFERENCES users(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_claim_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_claim_id UUID NOT NULL REFERENCES user_claims(id) ON DELETE CASCADE,
    author_id UUID REFERENCES users(id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Plans & Subscriptions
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

CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(20) NOT NULL CHECK (provider IN ('APPLE', 'GOOGLE', 'STRIPE')),
    product_id VARCHAR(100) NOT NULL,
    transaction_id VARCHAR(255) NOT NULL UNIQUE,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'CANCELLED', 'GRACE_PERIOD')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    auto_renew BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Devices & Notifications
CREATE TABLE IF NOT EXISTS user_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_token TEXT NOT NULL UNIQUE,
    platform VARCHAR(20) NOT NULL CHECK (platform IN ('IOS', 'ANDROID', 'WEB')),
    app_version VARCHAR(20),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    data JSONB DEFAULT '{}',
    scheduled_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    push_enabled BOOLEAN NOT NULL DEFAULT true,
    email_enabled BOOLEAN NOT NULL DEFAULT true,
    claim_updates BOOLEAN NOT NULL DEFAULT true,
    deadline_reminders BOOLEAN NOT NULL DEFAULT true,
    marketing_enabled BOOLEAN NOT NULL DEFAULT true,
    claim_updates_email BOOLEAN NOT NULL DEFAULT true,
    payments_email BOOLEAN NOT NULL DEFAULT true,
    opportunities_email BOOLEAN NOT NULL DEFAULT true,
    reminders_email BOOLEAN NOT NULL DEFAULT true,
    push_claims BOOLEAN NOT NULL DEFAULT true,
    push_payments BOOLEAN NOT NULL DEFAULT true,
    push_opportunities BOOLEAN NOT NULL DEFAULT true,
    push_tips BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- 12. Onboarding catalog and user answers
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

-- 13. Support chat
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender VARCHAR(20) NOT NULL CHECK (sender IN ('user', 'agent')),
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID,
    old_data JSONB,
    new_data JSONB,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_claims_category ON claims(category_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);
CREATE INDEX IF NOT EXISTS idx_claims_slug ON claims(slug);
CREATE INDEX IF NOT EXISTS idx_user_claims_user ON user_claims(user_id);
CREATE INDEX IF NOT EXISTS idx_user_claims_claim ON user_claims(claim_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status ON subscriptions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_user_claim_notes_claim ON user_claim_notes(user_claim_id);
CREATE INDEX IF NOT EXISTS idx_notification_broadcasts_claim ON notification_broadcasts(claim_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_user ON chat_messages(user_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_subject ON users(auth_provider, provider_subject) WHERE provider_subject IS NOT NULL;
