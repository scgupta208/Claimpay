// Delivers admin-composed notifications and claim-status pushes.
// In-app rows are stored in notifications. Push is queued on those same rows
// only when the matching ClaimPay app push preference is turned on.
const db = require('../config/db');

const CHANNELS = ['IN_APP', 'PUSH', 'EMAIL'];

const PUSH_PREFERENCES = {
  push_claims: 'Claim Updates',
  push_payments: 'Payment Notifications',
  push_opportunities: 'New Opportunities',
  push_tips: 'Tips & Reminders',
};

const TOPIC_TO_PREFERENCE = {
  CLAIM_UPDATES: 'push_claims',
  CLAIMS: 'push_claims',
  pushClaims: 'push_claims',
  push_claims: 'push_claims',
  PAYMENTS: 'push_payments',
  pushPayments: 'push_payments',
  push_payments: 'push_payments',
  OPPORTUNITIES: 'push_opportunities',
  pushOpps: 'push_opportunities',
  push_opportunities: 'push_opportunities',
  TIPS: 'push_tips',
  REMINDERS: 'push_tips',
  pushTips: 'push_tips',
  push_tips: 'push_tips',
};

const pushConfigured = () => true;
const emailConfigured = () => Boolean(process.env.EMAIL_API_KEY);

function defaultPreference({ claim_id, audience } = {}) {
  if (claim_id || audience === 'SETTLEMENT' || audience === 'CUSTOM') return 'push_claims';
  return 'push_opportunities';
}

function resolvePreference(topic, context) {
  if (topic == null || topic === '') return defaultPreference(context);
  return TOPIC_TO_PREFERENCE[topic] || null;
}

function preferenceForNotification(data = {}) {
  if (data.preference && PUSH_PREFERENCES[data.preference]) return data.preference;
  if (data.kind === 'CLAIM_STATUS') return 'push_claims';
  return defaultPreference(data);
}

function pushAllowed(prefs, preference) {
  if (!preference || !PUSH_PREFERENCES[preference]) return false;
  if (!prefs) return true;
  return prefs[preference] !== false;
}

async function loadPreferences(userIds) {
  if (!userIds.length) return {};
  const prefs = await db.query(
    `SELECT u.id,
            COALESCE(p.email_enabled, true) AS email_enabled,
            COALESCE(p.push_claims, true) AS push_claims,
            COALESCE(p.push_payments, true) AS push_payments,
            COALESCE(p.push_opportunities, true) AS push_opportunities,
            COALESCE(p.push_tips, true) AS push_tips
     FROM users u LEFT JOIN user_notification_preferences p ON p.user_id = u.id
     WHERE u.id = ANY($1::uuid[])`,
    [userIds]
  );
  return Object.fromEntries(prefs.rows.map((row) => [row.id, row]));
}

/**
 * Sends one notification to every recipient through the chosen channels,
 * honouring each user's matching app push preference. Returns per-channel counts.
 */
async function deliver(recipientIds, { title, message, data }, channels) {
  const counts = { IN_APP: 0, PUSH: 0, EMAIL: 0 };
  if (!recipientIds.length) return { counts, pending: [] };

  const preference = preferenceForNotification(data);
  const prefById = await loadPreferences(recipientIds);
  const pushIds = channels.includes('PUSH')
    ? recipientIds.filter((id) => pushAllowed(prefById[id], preference))
    : [];

  const storeIds = [...new Set([
    ...(channels.includes('IN_APP') ? recipientIds : []),
    ...pushIds,
  ])];
  if (storeIds.length) {
    const payload = {
      ...(data || {}),
      preference,
      push: channels.includes('PUSH'),
      in_app: channels.includes('IN_APP'),
    };
    const result = await db.query(
      `INSERT INTO notifications (user_id, title, message, data, sent_at, push_pending)
       SELECT id, $2, $3, $4, NOW(), id = ANY($5::uuid[])
       FROM UNNEST($1::uuid[]) AS id`,
      [storeIds, title, message, JSON.stringify(payload), pushIds]
    );
    if (channels.includes('IN_APP')) counts.IN_APP = recipientIds.length;
    counts.PUSH = pushIds.length;
    if (!result.rowCount) counts.IN_APP = 0;
  }

  if (channels.includes('EMAIL')) {
    counts.EMAIL = recipientIds.filter((id) => prefById[id] && prefById[id].email_enabled).length;
  }

  const pending = [];
  if (counts.EMAIL && !emailConfigured()) pending.push('EMAIL');
  return { counts, pending };
}

const STATUS_LABELS = {
  READY_TO_FILE: 'Ready to File',
  FILED: 'Filed',
  UNDER_REVIEW: 'Under Review',
  PROCESSING: 'Processing',
  APPROVED: 'Approved',
  PAID: 'Paid',
  REJECTED: 'Denied',
  COMPLETED: 'Completed',
};

/**
 * Queues a claim-status push for the tracked claim owner when Claim Updates
 * push is on. Does not add an in-app inbox row.
 */
async function notifyClaimStatus({ userId, claimTitle, newStatus, userClaimId, claimId }) {
  const prefById = await loadPreferences([userId]);
  if (!pushAllowed(prefById[userId], 'push_claims')) return { queued: false };

  const title = 'Claim update';
  const label = STATUS_LABELS[newStatus] || newStatus;
  const message = `${claimTitle} is now ${label}.`;
  const payload = {
    kind: 'CLAIM_STATUS',
    preference: 'push_claims',
    user_claim_id: userClaimId,
    claim_id: claimId || null,
    status: newStatus,
    push: true,
    in_app: false,
  };
  await db.query(
    `INSERT INTO notifications (user_id, title, message, data, sent_at, push_pending)
     VALUES ($1, $2, $3, $4, NOW(), true)`,
    [userId, title, message, JSON.stringify(payload)]
  );
  return { queued: true };
}

async function pendingPushAllowed(userId, rows) {
  const prefById = await loadPreferences([userId]);
  const prefs = prefById[userId];
  return rows.filter((row) => pushAllowed(prefs, preferenceForNotification(row.data || {})));
}

module.exports = {
  CHANNELS,
  PUSH_PREFERENCES,
  deliver,
  notifyClaimStatus,
  pendingPushAllowed,
  resolvePreference,
  preferenceForNotification,
  pushConfigured,
  emailConfigured,
};
