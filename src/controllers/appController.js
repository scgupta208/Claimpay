const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { ensureUserRows } = require('../lib/users');
const { syncUserToAdminSafe } = require('../lib/adminSync');
const { findClaim, loadPublishedClaims } = require('../lib/claims');
const { logoUrl } = require('../lib/media');
const { onboardingView } = require('../lib/onboarding');
const {
  presentClaim,
  searchClaims,
  feedClaims,
  presentTracked,
  trackerStats,
  presentTimeline,
  presentProfile,
  presentPlan,
  presentQuestion,
  presentMessage,
  sessionFromUser,
} = require('../lib/present');
const notify = require('../services/notify');

function signUser(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, guest: Boolean(user.is_guest) },
    process.env.JWT_SECRET || 'claimpay_secret',
    { expiresIn: '30d' },
  );
}

async function loadUser(userId) {
  const result = await db.query('SELECT * FROM users WHERE id = $1 AND is_active = true', [userId]);
  return result.rows[0] || null;
}

async function presentedCatalog() {
  const rows = await loadPublishedClaims();
  return rows.map(({ claim, category }) => presentClaim(claim, category));
}

async function trackerView(userId) {
  await ensureUserRows(userId);
  const profile = await db.query('SELECT tracker_saved FROM user_profiles WHERE user_id = $1', [userId]);
  const rows = await db.query(
    `SELECT uc.*, c.title, c.provider_name, c.deadline, c.payout_amount, c.slug AS claim_slug, c.logo_key
     FROM user_claims uc
     JOIN claims c ON uc.claim_id = c.id
     WHERE uc.user_id = $1
     ORDER BY uc.updated_at DESC`,
    [userId],
  );
  const claims = rows.rows.map(presentTracked);
  const timelines = {};
  await Promise.all(
    rows.rows.map(async (row, index) => {
      const history = await db.query(
        'SELECT * FROM user_claim_status_history WHERE user_claim_id = $1 ORDER BY created_at ASC',
        [row.id],
      );
      timelines[claims[index].id] = presentTimeline(claims[index], history.rows);
    }),
  );
  return {
    saved: Boolean(profile.rows[0] && profile.rows[0].tracker_saved) || claims.length > 0,
    claims,
    stats: trackerStats(claims),
    timelines,
  };
}

async function profileView(userId) {
  await ensureUserRows(userId);
  const user = await loadUser(userId);
  const [profile, addresses, prefs] = await Promise.all([
    db.query('SELECT * FROM user_profiles WHERE user_id = $1', [userId]),
    db.query(
      'SELECT * FROM user_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC',
      [userId],
    ),
    db.query('SELECT * FROM user_notification_preferences WHERE user_id = $1', [userId]),
  ]);
  return presentProfile({
    user,
    profile: profile.rows[0],
    address: addresses.rows[0] || null,
    prefs: prefs.rows[0] || null,
  });
}

function toIsoDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function splitName(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return { first_name: parts[0] || null, last_name: parts.slice(1).join(' ') || null };
}

exports.guest = async (req, res, next) => {
  try {
    const rawDeviceId = req.body?.deviceId ?? req.body?.device_id;
    const deviceId = typeof rawDeviceId === 'string' ? rawDeviceId.trim() : '';
    if (rawDeviceId != null && (!deviceId || deviceId.length > 200)) {
      return res.fail('deviceId must be a non-empty string of at most 200 characters', 400);
    }

    // Older clients do not send a device id, so they keep getting a new guest.
    const deviceKey = deviceId || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const emailKey = deviceId
      ? crypto.createHash('sha256').update(deviceId).digest('hex')
      : deviceKey;
    let user;
    let created = true;
    if (deviceId) {
      const existing = await db.query(
        `SELECT * FROM users
         WHERE auth_provider = 'guest' AND provider_subject = $1`,
        [deviceId],
      );
      if (existing.rows.length) {
        user = existing.rows[0];
        created = false;
        if (!user.is_active) {
          const reactivated = await db.query(
            'UPDATE users SET is_active = true, updated_at = NOW() WHERE id = $1 RETURNING *',
            [user.id],
          );
          user = reactivated.rows[0];
        }
      }
    }

    if (!user) {
      const passwordHash = await bcrypt.hash(`guest-${deviceKey}-${Math.random()}`, 10);
      const inserted = await db.query(
        `INSERT INTO users (email, password_hash, is_guest, auth_provider, provider_subject)
         VALUES ($1, $2, true, 'guest', $3)
         ON CONFLICT (auth_provider, provider_subject) WHERE provider_subject IS NOT NULL
         DO UPDATE SET is_active = true, updated_at = NOW()
         RETURNING *, (xmax = 0) AS inserted`,
        [`guest-${emailKey}@guest.claimpay.local`, passwordHash, deviceId || null],
      );
      const { inserted: wasInserted, ...row } = inserted.rows[0];
      user = row;
      created = Boolean(wasInserted);
    }

    await ensureUserRows(user.id);
    return res.success(
      { token: signUser(user), user, session: sessionFromUser(user) },
      created ? 'Guest session created' : 'Guest session restored',
      created ? 201 : 200,
    );
  } catch (err) {
    next(err);
  }
};

exports.social = async (req, res, next) => {
  try {
    const { provider, userId, email, name } = req.body;
    if (!provider || !userId || !['apple', 'google'].includes(provider)) {
      return res.fail('provider and userId are required', 400);
    }
    const existing = await db.query(
      'SELECT * FROM users WHERE auth_provider = $1 AND provider_subject = $2',
      [provider, userId],
    );
    let user = existing.rows[0];
    if (!user && email) {
      const byEmail = await db.query('SELECT * FROM users WHERE email = $1', [email]);
      user = byEmail.rows[0];
    }
    const names = splitName(name);
    if (user) {
      const updated = await db.query(
        `UPDATE users SET auth_provider = $1, provider_subject = $2, is_guest = false,
           first_name = COALESCE($3, first_name), last_name = COALESCE($4, last_name),
           email = COALESCE($5, email), is_active = true, updated_at = NOW()
         WHERE id = $6 RETURNING *`,
        [provider, userId, names.first_name, names.last_name, email || null, user.id],
      );
      user = updated.rows[0];
    } else {
      const passwordHash = await bcrypt.hash(`social-${provider}-${userId}`, 10);
      const inserted = await db.query(
        `INSERT INTO users (email, password_hash, first_name, last_name, is_guest, auth_provider, provider_subject)
         VALUES ($1, $2, $3, $4, false, $5, $6) RETURNING *`,
        [
          email || `${provider}-${userId}@social.claimpay.local`,
          passwordHash,
          names.first_name,
          names.last_name,
          provider,
          userId,
        ],
      );
      user = inserted.rows[0];
    }
    await ensureUserRows(user.id);
    return res.success({ token: signUser(user), user, session: sessionFromUser(user) }, 'Social sign-in successful');
  } catch (err) {
    next(err);
  }
};

exports.session = async (req, res, next) => {
  try {
    const user = await loadUser(req.user.id);
    if (!user) return res.fail('Session expired', 401);
    return res.success(sessionFromUser(user));
  } catch (err) {
    next(err);
  }
};

exports.listClaims = async (req, res, next) => {
  try {
    return res.success(await presentedCatalog());
  } catch (err) {
    next(err);
  }
};

exports.feed = async (req, res, next) => {
  try {
    const claims = await presentedCatalog();
    const feed = feedClaims(claims, req.query.category);
    const readIds = [];
    if (req.user) {
      const profile = await db.query('SELECT metadata FROM user_profiles WHERE user_id = $1', [req.user.id]);
      const metadata = (profile.rows[0] && profile.rows[0].metadata) || {};
      if (Array.isArray(metadata.readNoticeIds)) readIds.push(...metadata.readNoticeIds);
    }
    const catalogNotices = [...claims]
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .map(item => ({
        id: item.id,
        title: item.title,
        body:
          item.daysLeft <= 30
            ? `Deadline ${item.deadline}. ${item.daysLeft} days left.`
            : 'New claim available. Check your eligibility.',
        time: `${item.daysLeft}d`,
        unread: item.daysLeft <= 30 && !readIds.includes(item.id),
        logoKey: item.logoKey,
        logoUrl: item.logoUrl,
      }));
    let adminNotices = [];
    if (req.user) {
      const rows = await db.query(
        `SELECT id, title, message, is_read, created_at, data
         FROM notifications WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 50`,
        [req.user.id],
      );
      adminNotices = rows.rows
        .filter(row => !row.data || row.data.in_app !== false)
        .map(row => ({
          id: row.id,
          title: row.title,
          body: row.message,
          time: new Date(row.created_at).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          }),
          unread: !row.is_read && !readIds.includes(row.id),
          logoKey: (row.data && row.data.logo_key) || null,
          logoUrl: (row.data && (row.data.logo_url || logoUrl(row.data.logo_key))) || null,
        }));
    }
    return res.success({ ...feed, notices: [...adminNotices, ...catalogNotices] });
  } catch (err) {
    next(err);
  }
};

exports.search = async (req, res, next) => {
  try {
    const claims = await presentedCatalog();
    return res.success(searchClaims(claims, req.query));
  } catch (err) {
    next(err);
  }
};

exports.questions = async (req, res, next) => {
  try {
    const claim = await findClaim(req.params.claimId);
    if (!claim) return res.fail('Claim not found', 404);
    const result = await db.query(
      `SELECT id, question_text, question_type, options, display_order, is_required
       FROM eligibility_questions WHERE claim_id = $1 AND is_active = true ORDER BY display_order ASC`,
      [claim.id],
    );
    return res.success(result.rows.map(presentQuestion));
  } catch (err) {
    next(err);
  }
};

exports.plans = async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT * FROM plans WHERE is_active = true ORDER BY display_order ASC',
    );
    return res.success(result.rows.map(presentPlan));
  } catch (err) {
    next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    return res.success(await profileView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const patch = req.body || {};
    const names = patch.name != null ? splitName(patch.name) : {};
    await db.query(
      `UPDATE users SET
         first_name = COALESCE($1, first_name),
         last_name = COALESCE($2, last_name),
         phone_number = COALESCE($3, phone_number),
         updated_at = NOW()
       WHERE id = $4`,
      [names.first_name, names.last_name, patch.phone, req.user.id],
    );
    await db.query(
      `UPDATE user_profiles SET
         date_of_birth = COALESCE($1, date_of_birth),
         gender = COALESCE($2, gender),
         age_range = COALESCE($3, age_range),
         marital_status = COALESCE($4, marital_status),
         children = COALESCE($5, children),
         child_count = COALESCE($6, child_count),
         child_bands = COALESCE($7::jsonb, child_bands),
         income = COALESCE($8, income),
         home_status = COALESCE($9, home_status),
         updated_at = NOW()
       WHERE user_id = $10`,
      [
        patch.dob ? toIsoDate(patch.dob) : null,
        patch.gender,
        patch.ageRange,
        patch.marital,
        patch.children,
        patch.childCount,
        patch.bands ? JSON.stringify(patch.bands) : null,
        patch.income,
        patch.home,
        req.user.id,
      ],
    );
    if (patch.street && patch.city && patch.stateName && patch.zip) {
      const existing = await db.query(
        'SELECT id FROM user_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC LIMIT 1',
        [req.user.id],
      );
      if (existing.rows.length) {
        await db.query(
          `UPDATE user_addresses SET address_line1 = $1, address_line2 = $2, city = $3, state = $4, postal_code = $5, is_default = true, updated_at = NOW()
           WHERE id = $6`,
          [patch.street, patch.apt || null, patch.city, patch.stateName, patch.zip, existing.rows[0].id],
        );
      } else {
        await db.query(
          `INSERT INTO user_addresses (user_id, address_line1, address_line2, city, state, postal_code, country, is_default)
           VALUES ($1, $2, $3, $4, $5, $6, 'USA', true)`,
          [req.user.id, patch.street, patch.apt || null, patch.city, patch.stateName, patch.zip],
        );
      }
    }
    await syncUserToAdminSafe(req.user.id);
    return res.success((await profileView(req.user.id)).form, 'Profile updated');
  } catch (err) {
    next(err);
  }
};

exports.setNotice = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const { key, value } = req.body;
    const column = {
      claimUpdates: 'claim_updates_email',
      payments: 'payments_email',
      opportunities: 'opportunities_email',
      reminders: 'reminders_email',
      pushClaims: 'push_claims',
      pushPayments: 'push_payments',
      pushOpps: 'push_opportunities',
      pushTips: 'push_tips',
    }[key];
    if (!column) return res.fail('Unknown notice.', 400);
    await db.query(
      `UPDATE user_notification_preferences SET ${column} = $1, updated_at = NOW() WHERE user_id = $2`,
      [Boolean(value), req.user.id],
    );
    const prefs = await db.query('SELECT * FROM user_notification_preferences WHERE user_id = $1', [req.user.id]);
    const row = prefs.rows[0];
    await db.query(
      `UPDATE user_notification_preferences SET
         claim_updates = $1,
         deadline_reminders = $2,
         marketing_enabled = $3,
         email_enabled = $4,
         push_enabled = $5,
         updated_at = NOW()
       WHERE user_id = $6`,
      [
        row.claim_updates_email,
        row.reminders_email,
        row.opportunities_email,
        row.payments_email,
        row.push_claims || row.push_payments || row.push_opportunities || row.push_tips,
        req.user.id,
      ],
    );
    return res.success(Boolean(value));
  } catch (err) {
    next(err);
  }
};

exports.setPlan = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const planId = req.body.plan;
    const plan = await db.query('SELECT id FROM plans WHERE id = $1 AND is_active = true', [planId]);
    if (!plan.rows.length) return res.fail('Unknown plan', 400);
    await db.query('UPDATE user_profiles SET plan_id = $1, updated_at = NOW() WHERE user_id = $2', [
      planId,
      req.user.id,
    ]);
    return res.success(planId);
  } catch (err) {
    next(err);
  }
};

exports.setFaceId = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const faceId = Boolean(req.body.faceId);
    await db.query('UPDATE user_profiles SET face_id = $1, updated_at = NOW() WHERE user_id = $2', [
      faceId,
      req.user.id,
    ]);
    return res.success(faceId);
  } catch (err) {
    next(err);
  }
};

exports.getOnboarding = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    return res.success(await onboardingView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.setReceipt = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    await db.query(
      'UPDATE user_onboarding SET lost_receipt = $1, updated_at = NOW() WHERE user_id = $2',
      [req.body.answer, req.user.id],
    );
    return res.success(await onboardingView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.setGoal = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    await db.query(
      'UPDATE user_onboarding SET extra_money_goal = $1, updated_at = NOW() WHERE user_id = $2',
      [req.body.goal, req.user.id],
    );
    return res.success(await onboardingView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.toggleBrand = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const current = await db.query('SELECT selected_brands FROM user_onboarding WHERE user_id = $1', [
      req.user.id,
    ]);
    const selected = Array.isArray(current.rows[0]?.selected_brands)
      ? current.rows[0].selected_brands
      : [];
    const brand = req.body.brand;
    const nextBrands = selected.includes(brand)
      ? selected.filter(item => item !== brand)
      : [...selected, brand];
    await db.query(
      'UPDATE user_onboarding SET selected_brands = $1::jsonb, updated_at = NOW() WHERE user_id = $2',
      [JSON.stringify(nextBrands), req.user.id],
    );
    return res.success(await onboardingView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.completeOnboarding = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    await db.query(
      'UPDATE user_onboarding SET completed = true, updated_at = NOW() WHERE user_id = $1',
      [req.user.id],
    );
    return res.success(await onboardingView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.unlockAssist = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const profile = await db.query('SELECT plan_id FROM user_profiles WHERE user_id = $1', [req.user.id]);
    const planId = (profile.rows[0] && profile.rows[0].plan_id) || 'monthly';
    await db.query(
      'UPDATE user_onboarding SET is_assist_member = true, completed = true, updated_at = NOW() WHERE user_id = $1',
      [req.user.id],
    );
    await db.query(
      `INSERT INTO subscriptions (user_id, provider, product_id, transaction_id, status, started_at, expires_at)
       VALUES ($1, 'STRIPE', $2, $3, 'ACTIVE', NOW(), NOW() + INTERVAL '30 days')
       ON CONFLICT (transaction_id) DO UPDATE SET status = 'ACTIVE', updated_at = NOW()`,
      [req.user.id, planId, `local-${req.user.id}-${planId}`],
    );
    return res.success(await onboardingView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.getTracker = async (req, res, next) => {
  try {
    return res.success(await trackerView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.saveTracker = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    await db.query(
      'UPDATE user_profiles SET tracker_saved = true, updated_at = NOW() WHERE user_id = $1',
      [req.user.id],
    );
    return res.success(true);
  } catch (err) {
    next(err);
  }
};

exports.trackClaim = async (req, res, next) => {
  try {
    const claim = await findClaim(req.body.claimId || req.body.claim_id);
    if (!claim) return res.fail('Claim not found', 404);
    const result = await db.query(
      `INSERT INTO user_claims (user_id, claim_id, reference_number, notes, status)
       VALUES ($1, $2, $3, $4, 'FILED')
       ON CONFLICT (user_id, claim_id) DO UPDATE SET updated_at = NOW()
       RETURNING *`,
      [req.user.id, claim.id, req.body.reference_number || null, req.body.notes || null],
    );
    await db.query(
      `INSERT INTO user_claim_status_history (user_claim_id, new_status, changed_by, notes)
       VALUES ($1, 'FILED', $2, 'Claim tracking initiated')`,
      [result.rows[0].id, req.user.id],
    );
    return res.success(await trackerView(req.user.id), 'Claim tracking initiated', 201);
  } catch (err) {
    next(err);
  }
};

async function setTrackedStatus(req, res, next, status, notes) {
  try {
    const existing = await db.query(
      'SELECT * FROM user_claims WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id],
    );
    if (!existing.rows.length) return res.fail('Tracked claim not found', 404);
    await db.query(
      `UPDATE user_claims
       SET status = $1::varchar,
           updated_at = NOW(),
           completed_at = CASE WHEN $1::varchar IN ('PAID', 'REJECTED') THEN NOW() ELSE completed_at END
       WHERE id = $2`,
      [status, req.params.id],
    );
    await db.query(
      `INSERT INTO user_claim_status_history (user_claim_id, old_status, new_status, changed_by, notes)
       VALUES ($1, $2, $3, $4, $5)`,
      [req.params.id, existing.rows[0].status, status, req.user.id, notes],
    );
    return res.success(await trackerView(req.user.id));
  } catch (err) {
    next(err);
  }
}

exports.markPaid = (req, res, next) => setTrackedStatus(req, res, next, 'PAID', 'Marked as paid');
exports.markDenied = (req, res, next) => setTrackedStatus(req, res, next, 'REJECTED', 'Marked as denied');

exports.removeTracked = async (req, res, next) => {
  try {
    await db.query('DELETE FROM user_claims WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user.id,
    ]);
    return res.success(await trackerView(req.user.id));
  } catch (err) {
    next(err);
  }
};

exports.listChat = async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT * FROM chat_messages WHERE user_id = $1 ORDER BY created_at ASC',
      [req.user.id],
    );
    return res.success(result.rows.map(presentMessage));
  } catch (err) {
    next(err);
  }
};

exports.sendChat = async (req, res, next) => {
  try {
    const text = String(req.body.text || '').trim();
    if (!text) return res.fail('Message text required', 400);
    const inserted = await db.query(
      `INSERT INTO chat_messages (user_id, sender, body) VALUES ($1, 'user', $2) RETURNING *`,
      [req.user.id, text],
    );
    return res.success(presentMessage(inserted.rows[0]), 'Message sent', 201);
  } catch (err) {
    next(err);
  }
};

exports.deleteChat = async (req, res, next) => {
  try {
    await db.query('DELETE FROM chat_messages WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user.id,
    ]);
    return res.success(req.params.id);
  } catch (err) {
    next(err);
  }
};

exports.getInbox = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const profile = await db.query('SELECT metadata FROM user_profiles WHERE user_id = $1', [req.user.id]);
    const metadata = (profile.rows[0] && profile.rows[0].metadata) || {};
    const readIds = Array.isArray(metadata.readNoticeIds) ? [...metadata.readNoticeIds] : [];
    const readNotes = await db.query(
      'SELECT id FROM notifications WHERE user_id = $1 AND is_read = true',
      [req.user.id],
    );
    readNotes.rows.forEach(row => {
      if (!readIds.includes(row.id)) readIds.push(row.id);
    });
    return res.success({ readIds });
  } catch (err) {
    next(err);
  }
};

exports.listPendingPush = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    res.set('Cache-Control', 'no-store');
    const result = await db.query(
      `SELECT id, title, message, data, created_at
       FROM notifications
       WHERE user_id = $1 AND push_pending = true AND push_delivered_at IS NULL
       ORDER BY created_at ASC
       LIMIT 20`,
      [req.user.id],
    );
    return res.success(await notify.pendingPushAllowed(req.user.id, result.rows));
  } catch (err) {
    next(err);
  }
};

exports.markPushDelivered = async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    if (ids.length) {
      await db.query(
        `UPDATE notifications
         SET push_pending = false, push_delivered_at = NOW()
         WHERE user_id = $1 AND id::text = ANY($2::text[])`,
        [req.user.id, ids],
      );
    }
    return res.success(ids);
  } catch (err) {
    next(err);
  }
};

exports.markInboxRead = async (req, res, next) => {
  try {
    await ensureUserRows(req.user.id);
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    const profile = await db.query('SELECT metadata FROM user_profiles WHERE user_id = $1', [req.user.id]);
    const metadata = (profile.rows[0] && profile.rows[0].metadata) || {};
    const readNoticeIds = [...new Set([...(metadata.readNoticeIds || []), ...ids])];
    await db.query(
      `UPDATE user_profiles SET metadata = COALESCE(metadata, '{}'::jsonb) || $1::jsonb, updated_at = NOW() WHERE user_id = $2`,
      [JSON.stringify({ ...metadata, readNoticeIds }), req.user.id],
    );
    if (ids.length) {
      await db.query(
        `UPDATE notifications SET is_read = true
         WHERE user_id = $1 AND id::text = ANY($2::text[])`,
        [req.user.id, ids],
      );
    }
    return res.success(readNoticeIds);
  } catch (err) {
    next(err);
  }
};

exports.getRecords = async (req, res, next) => {
  try {
    const results = await db.query(
      `SELECT r.eligible, r.answers_snapshot, c.slug, c.id
       FROM user_eligibility_results r
       JOIN claims c ON c.id = r.claim_id
       WHERE r.user_id = $1
       ORDER BY r.evaluated_at ASC`,
      [req.user.id],
    );
    const eligibility = {};
    const qualifies = {};
    results.rows.forEach(row => {
      const key = row.slug || row.id;
      const snapshot = Array.isArray(row.answers_snapshot) ? row.answers_snapshot : [];
      eligibility[key] = snapshot.map(item =>
        item && typeof item === 'object' ? item.value : item,
      );
      qualifies[key] = Boolean(row.eligible);
    });
    return res.success({ eligibility, qualifies, password: '' });
  } catch (err) {
    next(err);
  }
};

exports.saveEligibility = async (req, res, next) => {
  try {
    const claim = await findClaim(req.body.claimId);
    if (!claim) return res.fail('Claim not found', 404);
    const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
    const questions = await db.query(
      'SELECT * FROM eligibility_questions WHERE claim_id = $1 AND is_active = true ORDER BY display_order ASC',
      [claim.id],
    );
    await db.query('DELETE FROM user_eligibility_answers WHERE user_id = $1 AND claim_id = $2', [
      req.user.id,
      claim.id,
    ]);
    const snapshot = [];
    for (let index = 0; index < questions.rows.length; index += 1) {
      const question = questions.rows[index];
      const value = answers[index] ?? 'unsure';
      snapshot.push({ questionId: question.id, value });
      await db.query(
        `INSERT INTO user_eligibility_answers (user_id, claim_id, question_id, answer_value)
         VALUES ($1, $2, $3, $4::jsonb)`,
        [req.user.id, claim.id, question.id, JSON.stringify(value)],
      );
    }
    const qualifies = questions.rows.every((question, index) => {
      const options = question.options && !Array.isArray(question.options) ? question.options : {};
      const disqualify = options.disqualify || (index === 2 ? 'yes' : 'no');
      return answers[index] !== disqualify;
    });
    await db.query(
      `INSERT INTO user_eligibility_results (user_id, claim_id, eligible, reason, answers_snapshot)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [
        req.user.id,
        claim.id,
        qualifies,
        qualifies ? 'Criteria satisfied.' : 'Answers did not match eligibility.',
        JSON.stringify(snapshot),
      ],
    );
    if (qualifies) {
      await db.query(
        `INSERT INTO user_claims (user_id, claim_id, status)
         VALUES ($1, $2, 'FILED')
         ON CONFLICT (user_id, claim_id) DO NOTHING`,
        [req.user.id, claim.id],
      );
    }
    return res.success({
      claimId: claim.slug || claim.id,
      answers,
      qualifies,
    });
  } catch (err) {
    next(err);
  }
};

exports.updatePassword = async (req, res, next) => {
  try {
    const password = String(req.body.password || '');
    const currentPassword = req.body.currentPassword;
    if (!password) return res.fail('Password required', 400);
    const user = await loadUser(req.user.id);
    if (!user) return res.fail('User not found', 404);
    if (user.is_guest) return res.fail('Create an account before setting a password', 400);
    if (currentPassword) {
      const match = await bcrypt.compare(currentPassword, user.password_hash);
      if (!match) return res.fail('Current password is incorrect', 401);
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await db.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      passwordHash,
      req.user.id,
    ]);
    await syncUserToAdminSafe(req.user.id);
    return res.success(true, 'Password updated');
  } catch (err) {
    next(err);
  }
};

exports.deleteAccount = async (req, res, next) => {
  try {
    await db.query('UPDATE users SET is_active = false, updated_at = NOW() WHERE id = $1', [req.user.id]);
    await syncUserToAdminSafe(req.user.id);
    return res.success(true, 'User account deactivated successfully');
  } catch (err) {
    next(err);
  }
};
