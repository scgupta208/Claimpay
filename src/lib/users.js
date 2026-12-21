const db = require('../config/db');
const { syncUserToAdminSafe } = require('./adminSync');

async function ensureUserRows(userId) {
  await db.query(
    `INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
  await db.query(
    `INSERT INTO user_notification_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
  await db.query(
    `INSERT INTO user_onboarding (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
  await syncUserToAdminSafe(userId);
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    role: user.role,
    is_guest: Boolean(user.is_guest),
    auth_provider: user.auth_provider || 'email',
  };
}

module.exports = { ensureUserRows, publicUser };
