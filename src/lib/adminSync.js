const { Pool } = require('pg');
const db = require('../config/db');

let adminPool = null;

function adminDb() {
  if (!process.env.ADMIN_DATABASE_URL) return null;
  if (process.env.ADMIN_DATABASE_URL === process.env.DATABASE_URL) return null;
  if (!adminPool) {
    adminPool = new Pool({
      connectionString: process.env.ADMIN_DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    });
  }
  return adminPool;
}

const STATUS_FOR_ADMIN = {
  FILED: 'FILED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  APPROVED: 'PROCESSING',
  PAID: 'PAID',
  REJECTED: 'UNDER_REVIEW',
  COMPLETED: 'PAID',
  READY_TO_FILE: 'READY_TO_FILE',
  PROCESSING: 'PROCESSING',
};

async function copyUser(client, user) {
  await client.query(
    `INSERT INTO users (
       id, email, password_hash, first_name, last_name, phone_number, role, is_active,
       is_guest, auth_provider, provider_subject, created_at, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       password_hash = EXCLUDED.password_hash,
       first_name = EXCLUDED.first_name,
       last_name = EXCLUDED.last_name,
       phone_number = EXCLUDED.phone_number,
       role = CASE
         WHEN users.role IN ('ADMIN', 'SUPER_ADMIN') THEN users.role
         ELSE EXCLUDED.role
       END,
       is_active = EXCLUDED.is_active,
       is_guest = EXCLUDED.is_guest,
       auth_provider = EXCLUDED.auth_provider,
       provider_subject = EXCLUDED.provider_subject,
       updated_at = EXCLUDED.updated_at`,
    [
      user.id,
      user.email,
      user.password_hash,
      user.first_name,
      user.last_name,
      user.phone_number,
      user.role,
      user.is_active,
      Boolean(user.is_guest),
      user.auth_provider || 'email',
      user.provider_subject,
      user.created_at,
      user.updated_at,
    ],
  );
}

async function copyProfile(client, userId) {
  const profile = await db.query('SELECT * FROM user_profiles WHERE user_id = $1', [userId]);
  if (!profile.rows.length) {
    await client.query(
      'INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
      [userId],
    );
    return;
  }
  const row = profile.rows[0];
  await client.query(
    `INSERT INTO user_profiles (
       id, user_id, date_of_birth, avatar_url, gender, age_range, marital_status, children,
       child_count, child_bands, income, home_status, face_id, plan_id, tracker_saved, metadata,
       created_at, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16::jsonb,$17,$18)
     ON CONFLICT (user_id) DO UPDATE SET
       date_of_birth = EXCLUDED.date_of_birth,
       avatar_url = EXCLUDED.avatar_url,
       gender = EXCLUDED.gender,
       age_range = EXCLUDED.age_range,
       marital_status = EXCLUDED.marital_status,
       children = EXCLUDED.children,
       child_count = EXCLUDED.child_count,
       child_bands = EXCLUDED.child_bands,
       income = EXCLUDED.income,
       home_status = EXCLUDED.home_status,
       face_id = EXCLUDED.face_id,
       plan_id = EXCLUDED.plan_id,
       tracker_saved = EXCLUDED.tracker_saved,
       metadata = EXCLUDED.metadata,
       updated_at = EXCLUDED.updated_at`,
    [
      row.id,
      row.user_id,
      row.date_of_birth,
      row.avatar_url,
      row.gender,
      row.age_range,
      row.marital_status,
      row.children,
      row.child_count,
      JSON.stringify(row.child_bands || []),
      row.income,
      row.home_status,
      Boolean(row.face_id),
      row.plan_id || 'monthly',
      Boolean(row.tracker_saved),
      JSON.stringify(row.metadata || {}),
      row.created_at,
      row.updated_at,
    ],
  );
}

async function copyPreferences(client, userId) {
  const prefs = await db.query('SELECT * FROM user_notification_preferences WHERE user_id = $1', [userId]);
  if (!prefs.rows.length) {
    await client.query(
      'INSERT INTO user_notification_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
      [userId],
    );
    return;
  }
  const row = prefs.rows[0];
  await client.query(
    `INSERT INTO user_notification_preferences (
       id, user_id, push_enabled, email_enabled, claim_updates, deadline_reminders, marketing_enabled,
       claim_updates_email, payments_email, opportunities_email, reminders_email,
       push_claims, push_payments, push_opportunities, push_tips, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     ON CONFLICT (user_id) DO UPDATE SET
       push_enabled = EXCLUDED.push_enabled,
       email_enabled = EXCLUDED.email_enabled,
       claim_updates = EXCLUDED.claim_updates,
       deadline_reminders = EXCLUDED.deadline_reminders,
       marketing_enabled = EXCLUDED.marketing_enabled,
       claim_updates_email = EXCLUDED.claim_updates_email,
       payments_email = EXCLUDED.payments_email,
       opportunities_email = EXCLUDED.opportunities_email,
       reminders_email = EXCLUDED.reminders_email,
       push_claims = EXCLUDED.push_claims,
       push_payments = EXCLUDED.push_payments,
       push_opportunities = EXCLUDED.push_opportunities,
       push_tips = EXCLUDED.push_tips,
       updated_at = EXCLUDED.updated_at`,
    [
      row.id,
      row.user_id,
      row.push_enabled,
      row.email_enabled,
      row.claim_updates,
      row.deadline_reminders,
      row.marketing_enabled,
      row.claim_updates_email,
      row.payments_email,
      row.opportunities_email,
      row.reminders_email,
      row.push_claims,
      row.push_payments,
      row.push_opportunities,
      row.push_tips,
      row.updated_at,
    ],
  );
}

async function copyOnboarding(client, userId) {
  const onboarding = await db.query('SELECT * FROM user_onboarding WHERE user_id = $1', [userId]);
  if (!onboarding.rows.length) return;
  const row = onboarding.rows[0];
  await client.query(
    `INSERT INTO user_onboarding (
       user_id, completed, is_assist_member, lost_receipt, selected_brands, extra_money_goal, updated_at
     ) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)
     ON CONFLICT (user_id) DO UPDATE SET
       completed = EXCLUDED.completed,
       is_assist_member = EXCLUDED.is_assist_member,
       lost_receipt = EXCLUDED.lost_receipt,
       selected_brands = EXCLUDED.selected_brands,
       extra_money_goal = EXCLUDED.extra_money_goal,
       updated_at = EXCLUDED.updated_at`,
    [
      row.user_id,
      row.completed,
      row.is_assist_member,
      row.lost_receipt,
      JSON.stringify(row.selected_brands || []),
      row.extra_money_goal,
      row.updated_at,
    ],
  );
}

async function copyAddresses(client, userId) {
  const addresses = await db.query('SELECT * FROM user_addresses WHERE user_id = $1', [userId]);
  for (const row of addresses.rows) {
    await client.query(
      `INSERT INTO user_addresses (
         id, user_id, address_line1, address_line2, city, state, postal_code, country, is_default, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         address_line1 = EXCLUDED.address_line1,
         address_line2 = EXCLUDED.address_line2,
         city = EXCLUDED.city,
         state = EXCLUDED.state,
         postal_code = EXCLUDED.postal_code,
         country = EXCLUDED.country,
         is_default = EXCLUDED.is_default,
         updated_at = EXCLUDED.updated_at`,
      [
        row.id,
        row.user_id,
        row.address_line1,
        row.address_line2,
        row.city,
        row.state,
        row.postal_code,
        row.country,
        row.is_default,
        row.created_at,
        row.updated_at,
      ],
    );
  }
}

async function copyTrackedClaims(client, userId) {
  const claims = await db.query('SELECT * FROM user_claims WHERE user_id = $1', [userId]);
  for (const row of claims.rows) {
    const claimExists = await client.query('SELECT 1 FROM claims WHERE id = $1', [row.claim_id]);
    if (!claimExists.rows.length) continue;
    const status = STATUS_FOR_ADMIN[row.status] || 'FILED';
    await client.query(
      `INSERT INTO user_claims (
         id, user_id, claim_id, status, reference_number, submitted_at, completed_at, notes, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status,
         reference_number = EXCLUDED.reference_number,
         submitted_at = EXCLUDED.submitted_at,
         completed_at = EXCLUDED.completed_at,
         notes = EXCLUDED.notes,
         updated_at = EXCLUDED.updated_at`,
      [
        row.id,
        row.user_id,
        row.claim_id,
        status,
        row.reference_number,
        row.submitted_at,
        row.completed_at,
        row.notes,
        row.created_at,
        row.updated_at,
      ],
    );
  }
}

async function syncUserToAdmin(userId) {
  const pool = adminDb();
  if (!pool || !userId) return;
  const result = await db.query('SELECT * FROM users WHERE id = $1', [userId]);
  if (!result.rows.length) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await copyUser(client, result.rows[0]);
    await copyProfile(client, userId);
    await copyPreferences(client, userId);
    await copyOnboarding(client, userId);
    await copyAddresses(client, userId);
    await copyTrackedClaims(client, userId);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function syncUserToAdminSafe(userId) {
  try {
    await syncUserToAdmin(userId);
  } catch (err) {
    console.error('Admin user sync failed', userId, err.message);
  }
}

async function syncAllUsersToAdmin() {
  const users = await db.query('SELECT id FROM users ORDER BY created_at ASC');
  for (const row of users.rows) {
    await syncUserToAdmin(row.id);
  }
  return users.rows.length;
}

module.exports = { syncUserToAdmin, syncUserToAdminSafe, syncAllUsersToAdmin };
