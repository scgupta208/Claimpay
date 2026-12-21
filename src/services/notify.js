// Delivers admin-composed notifications. The in-app inbox is stored in the
// database; push and email go through providers that are not connected yet
// (Firebase Cloud Messaging and an email service), so they are only counted.
const db = require('../config/db');

const CHANNELS = ['IN_APP', 'PUSH', 'EMAIL'];

const pushConfigured = () => Boolean(process.env.FCM_SERVICE_ACCOUNT);
const emailConfigured = () => Boolean(process.env.EMAIL_API_KEY);

/**
 * Sends one notification to every recipient through the chosen channels,
 * honouring each user's push/email preferences. Returns per-channel counts.
 */
async function deliver(recipientIds, { title, message, data }, channels) {
  const counts = { IN_APP: 0, PUSH: 0, EMAIL: 0 };
  if (!recipientIds.length) return { counts, pending: [] };

  if (channels.includes('IN_APP')) {
    const result = await db.query(
      `INSERT INTO notifications (user_id, title, message, data, sent_at)
       SELECT id, $2, $3, $4, NOW() FROM UNNEST($1::uuid[]) AS id`,
      [recipientIds, title, message, JSON.stringify(data || {})]
    );
    counts.IN_APP = result.rowCount;
  }

  const prefs = await db.query(
    `SELECT u.id,
            COALESCE(p.push_enabled, true) AS push_enabled,
            COALESCE(p.email_enabled, true) AS email_enabled
     FROM users u LEFT JOIN user_notification_preferences p ON p.user_id = u.id
     WHERE u.id = ANY($1::uuid[])`,
    [recipientIds]
  );
  if (channels.includes('PUSH')) counts.PUSH = prefs.rows.filter((r) => r.push_enabled).length;
  if (channels.includes('EMAIL')) counts.EMAIL = prefs.rows.filter((r) => r.email_enabled).length;

  // Provider hand-off goes here once FCM / the email service are connected.
  const pending = [];
  if (counts.PUSH && !pushConfigured()) pending.push('PUSH');
  if (counts.EMAIL && !emailConfigured()) pending.push('EMAIL');
  return { counts, pending };
}

module.exports = { CHANNELS, deliver, pushConfigured, emailConfigured };
