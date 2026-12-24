const db = require('../config/db');
const eligibility = require('../services/eligibility');
const notify = require('../services/notify');

const TRACKED_STATUSES = ['READY_TO_FILE', 'FILED', 'UNDER_REVIEW', 'PROCESSING', 'PAID'];
const YES_NO_ANSWERS = ['Yes', 'No', 'Unsure'];

// Settlement fields staff can set; JSON ones are stored as JSONB.
const CLAIM_FIELDS = [
  'category_id', 'title', 'description', 'provider_name', 'deadline', 'payout_amount', 'external_url',
  'eligibility_required', 'content', 'listing_type', 'summary', 'qualify_points', 'company_website',
  'settlement_website', 'administrator_name', 'case_filed_date', 'case_number'
];
const JSON_FIELDS = ['content', 'qualify_points'];
const toColumnValue = (field, value) => (JSON_FIELDS.includes(field) && value != null ? JSON.stringify(value) : value === '' ? null : value);

const activeQuestions = async (claimIds) => {
  const result = await db.query(
    'SELECT claim_id, question_type, qualifying_answers FROM eligibility_questions WHERE claim_id = ANY($1::uuid[]) AND is_active',
    [claimIds]
  );
  const byClaim = new Map(claimIds.map((id) => [id, []]));
  result.rows.forEach((q) => byClaim.get(q.claim_id).push(q));
  return byClaim;
};

const blockersFor = async (claim) => eligibility.publishBlockers(claim, (await activeQuestions([claim.id])).get(claim.id));

exports.getDashboard = async (req, res, next) => {
  try {
    const usersCount = await db.query("SELECT COUNT(*) FROM users WHERE role = 'USER'");
    const claimsCount = await db.query('SELECT COUNT(*) FROM claims');
    const trackedCount = await db.query('SELECT COUNT(*) FROM user_claims');
    const activeSubs = await db.query("SELECT COUNT(*) FROM subscriptions WHERE status = 'ACTIVE'");

    const upcoming = await db.query(
      `SELECT id, title, provider_name, deadline FROM claims
       WHERE status = 'PUBLISHED' AND deadline >= NOW()
       ORDER BY deadline ASC LIMIT 5`
    );

    return res.success({
      totalUsers: parseInt(usersCount.rows[0].count, 10),
      totalClaims: parseInt(claimsCount.rows[0].count, 10),
      trackedClaims: parseInt(trackedCount.rows[0].count, 10),
      activeSubscriptions: parseInt(activeSubs.rows[0].count, 10),
      upcomingDeadlines: upcoming.rows
    });
  } catch (err) {
    next(err);
  }
};

exports.createClaim = async (req, res, next) => {
  try {
    const fields = CLAIM_FIELDS.filter((f) => req.body[f] !== undefined);
    const values = fields.map((f) => toColumnValue(f, req.body[f]));
    // New settlements start as drafts; publishing checks that setup is complete.
    const result = await db.query(
      `INSERT INTO claims (${fields.join(', ')}, status)
       VALUES (${fields.map((_, i) => `$${i + 1}`).join(', ')}, 'DRAFT')
       RETURNING *`,
      values
    );

    await writeAudit(req, 'CREATE_CLAIM', 'claims', result.rows[0].id, null, result.rows[0]);
    return res.success(result.rows[0], 'Claim created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.getClaim = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT c.*, cat.name AS category_name,
              (SELECT COUNT(*)::int FROM user_claims uc WHERE uc.claim_id = c.id) AS tracked_count
       FROM claims c JOIN claim_categories cat ON cat.id = c.category_id
       WHERE c.id = $1`,
      [req.params.id]
    );
    if (!result.rows.length) return res.fail('Claim not found', 404);
    const claim = result.rows[0];
    const lastUpdate = await db.query(
      'SELECT title, message, created_at FROM notification_broadcasts WHERE claim_id = $1 ORDER BY created_at DESC LIMIT 1',
      [claim.id]
    );
    return res.success({ ...claim, setup_missing: await blockersFor(claim), last_update: lastUpdate.rows[0] || null });
  } catch (err) {
    next(err);
  }
};

exports.updateClaimStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const existing = await db.query('SELECT * FROM claims WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) return res.fail('Claim not found', 404);

    if (status === 'PUBLISHED') {
      const missing = await blockersFor(existing.rows[0]);
      if (missing.length) return res.fail(`Complete before publishing: ${missing.join(', ')}`, 400);
    }

    const result = await db.query(
      'UPDATE claims SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );

    await writeAudit(req, 'UPDATE_CLAIM_STATUS', 'claims', req.params.id,
      { title: existing.rows[0].title, status: existing.rows[0].status }, { title: existing.rows[0].title, status });

    return res.success(result.rows[0], 'Claim status updated');
  } catch (err) {
    next(err);
  }
};

exports.markClaimChecked = async (req, res, next) => {
  try {
    const result = await db.query(
      'UPDATE claims SET last_checked_at = NOW() WHERE id = $1 RETURNING id, title, last_checked_at',
      [req.params.id]
    );
    if (!result.rows.length) return res.fail('Claim not found', 404);
    await writeAudit(req, 'RECORD_NEWS_CHECK', 'claims', req.params.id, null, { title: result.rows[0].title });
    return res.success(result.rows[0], 'Check recorded');
  } catch (err) {
    next(err);
  }
};

exports.updateUserClaimStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!TRACKED_STATUSES.includes(status)) return res.fail('Invalid status', 400);

    const existing = await db.query(
      `SELECT uc.user_id, uc.claim_id, uc.status, uc.reference_number, c.title, u.first_name, u.last_name, u.email
       FROM user_claims uc JOIN claims c ON c.id = uc.claim_id JOIN users u ON u.id = uc.user_id
       WHERE uc.id = $1`,
      [req.params.id]
    );
    if (!existing.rows.length) return res.fail('Tracked claim not found', 404);
    const before = existing.rows[0];
    if (before.status === status) return res.fail('Claim is already in this stage', 400);

    const result = await db.query(
      `UPDATE user_claims SET status = $1::varchar, status_updated_at = NOW(), updated_at = NOW(),
         submitted_at = CASE WHEN $1::varchar <> 'READY_TO_FILE' THEN COALESCE(submitted_at, NOW()) END
       WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );

    await db.query(
      `INSERT INTO user_claim_status_history (user_claim_id, old_status, new_status, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [req.params.id, before.status, status, req.user.id]
    );

    const label = { claim: before.title, reference: before.reference_number, customer: [before.first_name, before.last_name].filter(Boolean).join(' ') || before.email };
    await writeAudit(req, 'UPDATE_TRACKED_STATUS', 'user_claims', req.params.id, { ...label, status: before.status }, { ...label, status });
    await notify.notifyClaimStatus({
      userId: before.user_id,
      claimTitle: before.title,
      newStatus: status,
      userClaimId: req.params.id,
      claimId: before.claim_id,
    });

    return res.success(result.rows[0], 'User claim status changed');
  } catch (err) {
    next(err);
  }
};

exports.listUserClaimNotes = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT n.id, n.body, n.created_at, u.first_name, u.last_name, u.email
       FROM user_claim_notes n LEFT JOIN users u ON u.id = n.author_id
       WHERE n.user_claim_id = $1 ORDER BY n.created_at DESC`,
      [req.params.id]
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.addUserClaimNote = async (req, res, next) => {
  try {
    const body = (req.body.body || '').trim();
    if (!body) return res.fail('Note text required', 400);
    const exists = await db.query('SELECT 1 FROM user_claims WHERE id = $1', [req.params.id]);
    if (!exists.rows.length) return res.fail('Tracked claim not found', 404);
    const result = await db.query(
      `INSERT INTO user_claim_notes (user_claim_id, author_id, body) VALUES ($1, $2, $3)
       RETURNING id, body, created_at`,
      [req.params.id, req.user.id, body]
    );
    return res.success(result.rows[0], 'Note saved', 201);
  } catch (err) {
    next(err);
  }
};

exports.getAuditLogs = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT a.*, u.email AS user_email, u.first_name AS user_first_name, u.last_name AS user_last_name
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT 100`
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

const writeAudit = (req, action, entityType, entityId, oldData, newData) =>
  db.query(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_data, new_data, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      req.user.id, action, entityType, entityId,
      oldData == null ? null : JSON.stringify(oldData),
      newData == null ? null : JSON.stringify(newData),
      req.ip, req.headers['user-agent'] || null
    ]
  );

// ---------- Claims (settlements) ----------

exports.listAllClaims = async (req, res, next) => {
  try {
    const { status, category, search } = req.query;
    const params = [];
    const where = [];

    if (status) {
      params.push(status);
      where.push(`c.status = $${params.length}`);
    }
    if (category) {
      params.push(category);
      where.push(`c.category_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(c.title ILIKE $${params.length} OR c.provider_name ILIKE $${params.length})`);
    }

    const result = await db.query(
      `SELECT c.*, cat.name AS category_name,
              (SELECT COUNT(*)::int FROM user_claims uc WHERE uc.claim_id = c.id) AS tracked_count
       FROM claims c
       JOIN claim_categories cat ON cat.id = c.category_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY c.updated_at DESC`,
      params
    );
    const questions = await activeQuestions(result.rows.map((c) => c.id));
    return res.success(result.rows.map((c) => ({ ...c, setup_missing: eligibility.publishBlockers(c, questions.get(c.id)) })));
  } catch (err) {
    next(err);
  }
};

exports.updateClaim = async (req, res, next) => {
  try {
    const existing = await db.query('SELECT * FROM claims WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) return res.fail('Claim not found', 404);

    const fields = CLAIM_FIELDS.filter((f) => req.body[f] !== undefined);
    if (!fields.length) return res.success(existing.rows[0], 'Nothing to update');
    const values = fields.map((f) => toColumnValue(f, req.body[f]));

    // Edits to a published settlement may not remove something it needs
    if (existing.rows[0].status === 'PUBLISHED') {
      const merged = { ...existing.rows[0], ...Object.fromEntries(fields.map((f, i) => [f, values[i]])) };
      const before = await blockersFor(existing.rows[0]);
      const missing = (await blockersFor(merged)).filter((m) => !before.includes(m));
      if (missing.length) return res.fail(`A published settlement needs: ${missing.join(', ')}`, 400);
    }

    const result = await db.query(
      `UPDATE claims SET ${fields.map((f, i) => `${f} = $${i + 1}`).join(', ')}, updated_at = NOW()
       WHERE id = $${fields.length + 1} RETURNING *`,
      [...values, req.params.id]
    );

    await writeAudit(req, 'UPDATE_CLAIM', 'claims', req.params.id, existing.rows[0], result.rows[0]);
    return res.success(result.rows[0], 'Claim updated');
  } catch (err) {
    next(err);
  }
};

// ---------- Categories ----------

exports.listAllCategories = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT cat.*, (SELECT COUNT(*)::int FROM claims c WHERE c.category_id = cat.id) AS claim_count
       FROM claim_categories cat ORDER BY cat.name ASC`
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.createCategory = async (req, res, next) => {
  try {
    const { name, description, icon_url } = req.body;
    if (!name) return res.fail('Category name required', 400);
    const result = await db.query(
      'INSERT INTO claim_categories (name, description, icon_url) VALUES ($1, $2, $3) RETURNING *',
      [name, description, icon_url]
    );
    await writeAudit(req, 'CREATE_CATEGORY', 'claim_categories', result.rows[0].id, null, result.rows[0]);
    return res.success(result.rows[0], 'Category created', 201);
  } catch (err) {
    next(err);
  }
};

exports.updateCategory = async (req, res, next) => {
  try {
    const { name, description, icon_url, is_active } = req.body;
    const existing = await db.query('SELECT * FROM claim_categories WHERE id = $1', [req.params.id]);
    const result = await db.query(
      `UPDATE claim_categories SET
         name = COALESCE($1, name), description = COALESCE($2, description),
         icon_url = COALESCE($3, icon_url), is_active = COALESCE($4, is_active), updated_at = NOW()
       WHERE id = $5 RETURNING *`,
      [name, description, icon_url, is_active, req.params.id]
    );
    if (!result.rows.length) return res.fail('Category not found', 404);
    await writeAudit(req, 'UPDATE_CATEGORY', 'claim_categories', req.params.id, existing.rows[0], result.rows[0]);
    return res.success(result.rows[0], 'Category updated');
  } catch (err) {
    next(err);
  }
};

// ---------- Eligibility questions & rules ----------

exports.listQuestions = async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT * FROM eligibility_questions WHERE claim_id = $1 ORDER BY display_order ASC, created_at ASC',
      [req.params.id]
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

// Qualifying answers must be answers the user can actually pick.
const invalidQualifying = (type, options, qualifying) => {
  if (!qualifying || !qualifying.length) return null;
  if (!eligibility.SCORED_TYPES.includes(type)) return 'Text and date questions cannot have a qualifying answer';
  const allowed = type === 'YES_NO' ? YES_NO_ANSWERS : options || [];
  const bad = qualifying.filter((a) => !allowed.includes(a));
  return bad.length ? `Not an answer option: ${bad.join(', ')}` : null;
};

exports.createQuestion = async (req, res, next) => {
  try {
    const { question_text, question_type, options, display_order, is_required, qualifying_answers } = req.body;
    const invalid = invalidQualifying(question_type, options, qualifying_answers);
    if (invalid) return res.fail(invalid, 400);
    const result = await db.query(
      `INSERT INTO eligibility_questions (claim_id, question_text, question_type, options, display_order, is_required, qualifying_answers)
       VALUES ($1, $2, $3, COALESCE($4::jsonb, '[]'::jsonb), COALESCE($5, 0), COALESCE($6, true), COALESCE($7::jsonb, '[]'::jsonb))
       RETURNING *`,
      [req.params.id, question_text, question_type, options == null ? null : JSON.stringify(options), display_order, is_required,
        qualifying_answers == null ? null : JSON.stringify(qualifying_answers)]
    );
    await writeAudit(req, 'CREATE_QUESTION', 'eligibility_questions', result.rows[0].id, null, result.rows[0]);
    return res.success(result.rows[0], 'Question created', 201);
  } catch (err) {
    next(err);
  }
};

exports.updateQuestion = async (req, res, next) => {
  try {
    const { question_text, question_type, options, display_order, is_required, is_active, qualifying_answers } = req.body;
    const existing = await db.query('SELECT * FROM eligibility_questions WHERE id = $1', [req.params.questionId]);
    if (!existing.rows.length) return res.fail('Question not found', 404);
    const invalid = invalidQualifying(question_type || existing.rows[0].question_type, options || existing.rows[0].options, qualifying_answers);
    if (invalid) return res.fail(invalid, 400);
    const result = await db.query(
      `UPDATE eligibility_questions SET
         question_text = COALESCE($1, question_text), question_type = COALESCE($2, question_type),
         options = COALESCE($3::jsonb, options), display_order = COALESCE($4, display_order),
         is_required = COALESCE($5, is_required), is_active = COALESCE($6, is_active),
         qualifying_answers = COALESCE($7::jsonb, qualifying_answers), updated_at = NOW()
       WHERE id = $8 RETURNING *`,
      [question_text, question_type, options == null ? null : JSON.stringify(options), display_order, is_required, is_active,
        qualifying_answers == null ? null : JSON.stringify(qualifying_answers), req.params.questionId]
    );
    await writeAudit(req, 'UPDATE_QUESTION', 'eligibility_questions', req.params.questionId, existing.rows[0], result.rows[0]);
    return res.success(result.rows[0], 'Question updated');
  } catch (err) {
    next(err);
  }
};

exports.deleteQuestion = async (req, res, next) => {
  try {
    const result = await db.query('DELETE FROM eligibility_questions WHERE id = $1 RETURNING *', [req.params.questionId]);
    if (!result.rows.length) return res.fail('Question not found', 404);
    await writeAudit(req, 'DELETE_QUESTION', 'eligibility_questions', req.params.questionId, result.rows[0], null);
    return res.success(null, 'Question deleted');
  } catch (err) {
    next(err);
  }
};

exports.listRules = async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT * FROM eligibility_rules WHERE claim_id = $1 ORDER BY priority ASC, created_at ASC',
      [req.params.id]
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.createRule = async (req, res, next) => {
  try {
    const { rule_name, definition, result: ruleResult, priority } = req.body;
    const result = await db.query(
      `INSERT INTO eligibility_rules (claim_id, rule_name, definition, result, priority)
       VALUES ($1, $2, COALESCE($3::jsonb, '{}'::jsonb), $4, COALESCE($5, 1))
       RETURNING *`,
      [req.params.id, rule_name, definition == null ? null : JSON.stringify(definition), ruleResult, priority]
    );
    await writeAudit(req, 'CREATE_RULE', 'eligibility_rules', result.rows[0].id, null, result.rows[0]);
    return res.success(result.rows[0], 'Rule created', 201);
  } catch (err) {
    next(err);
  }
};

exports.updateRule = async (req, res, next) => {
  try {
    const { rule_name, definition, result: ruleResult, priority, is_active } = req.body;
    const result = await db.query(
      `UPDATE eligibility_rules SET
         rule_name = COALESCE($1, rule_name), definition = COALESCE($2::jsonb, definition),
         result = COALESCE($3, result), priority = COALESCE($4, priority),
         is_active = COALESCE($5, is_active), updated_at = NOW()
       WHERE id = $6 RETURNING *`,
      [rule_name, definition == null ? null : JSON.stringify(definition), ruleResult, priority, is_active, req.params.ruleId]
    );
    if (!result.rows.length) return res.fail('Rule not found', 404);
    await writeAudit(req, 'UPDATE_RULE', 'eligibility_rules', req.params.ruleId, null, result.rows[0]);
    return res.success(result.rows[0], 'Rule updated');
  } catch (err) {
    next(err);
  }
};

exports.deleteRule = async (req, res, next) => {
  try {
    const result = await db.query('DELETE FROM eligibility_rules WHERE id = $1 RETURNING *', [req.params.ruleId]);
    if (!result.rows.length) return res.fail('Rule not found', 404);
    await writeAudit(req, 'DELETE_RULE', 'eligibility_rules', req.params.ruleId, result.rows[0], null);
    return res.success(null, 'Rule deleted');
  } catch (err) {
    next(err);
  }
};

// ---------- Tracked user claims ----------

exports.listUserClaims = async (req, res, next) => {
  try {
    const { status, search, sort } = req.query;
    const params = [];
    const where = [];

    if (status) {
      params.push(status);
      where.push(`uc.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(u.email ILIKE $${params.length} OR (u.first_name || ' ' || u.last_name) ILIKE $${params.length}
        OR c.title ILIKE $${params.length} OR uc.reference_number ILIKE $${params.length})`);
    }
    const order = sort === 'oldest' ? 'uc.status_updated_at ASC NULLS FIRST' : 'uc.status_updated_at DESC NULLS LAST';

    const result = await db.query(
      `SELECT uc.*, c.title AS claim_title, c.provider_name, c.payout_amount,
              u.email AS user_email, u.first_name, u.last_name
       FROM user_claims uc
       JOIN claims c ON c.id = uc.claim_id
       JOIN users u ON u.id = uc.user_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY ${order}, uc.created_at DESC
       LIMIT 500`,
      params
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.getUserClaimHistory = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT h.*, u.email AS changed_by_email, u.first_name AS changed_by_first_name,
              u.last_name AS changed_by_last_name, u.role AS changed_by_role
       FROM user_claim_status_history h
       LEFT JOIN users u ON h.changed_by = u.id
       WHERE h.user_claim_id = $1 ORDER BY h.created_at ASC`,
      [req.params.id]
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

// ---------- Users ----------

exports.listUsers = async (req, res, next) => {
  try {
    const { search, role } = req.query;
    const params = [];
    const where = [];

    if (role) {
      params.push(role);
      where.push(`u.role = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(u.email ILIKE $${params.length} OR u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length})`);
    }

    const result = await db.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.phone_number, u.role, u.is_active, u.created_at,
              (SELECT COUNT(*)::int FROM user_claims uc WHERE uc.user_id = u.id) AS tracked_count,
              EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.status IN ('ACTIVE', 'GRACE_PERIOD')) AS is_subscribed
       FROM users u
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY u.created_at DESC
       LIMIT 500`,
      params
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.getUser = async (req, res, next) => {
  try {
    const user = await db.query(
      `SELECT id, email, first_name, last_name, phone_number, role, is_active, created_at FROM users WHERE id = $1`,
      [req.params.id]
    );
    if (!user.rows.length) return res.fail('User not found', 404);

    const [address, subscription, devices, claims] = await Promise.all([
      db.query(
        `SELECT address_line1, address_line2, city, state, postal_code, country FROM user_addresses
         WHERE user_id = $1 ORDER BY is_default DESC, created_at ASC LIMIT 1`,
        [req.params.id]
      ),
      db.query(
        `SELECT provider, product_id, status, started_at, expires_at, auto_renew FROM subscriptions
         WHERE user_id = $1 ORDER BY (status IN ('ACTIVE', 'GRACE_PERIOD')) DESC, started_at DESC LIMIT 1`,
        [req.params.id]
      ),
      db.query('SELECT DISTINCT platform FROM user_devices WHERE user_id = $1 AND is_active', [req.params.id]),
      db.query(
        `SELECT uc.id, uc.status, uc.reference_number, uc.submitted_at, c.title
         FROM user_claims uc JOIN claims c ON c.id = uc.claim_id
         WHERE uc.user_id = $1 ORDER BY uc.created_at DESC`,
        [req.params.id]
      )
    ]);

    const sub = subscription.rows[0] || null;
    return res.success({
      ...user.rows[0],
      address: address.rows[0] || null,
      plan: sub && ['ACTIVE', 'GRACE_PERIOD'].includes(sub.status) ? 'PAID' : 'FREE',
      subscription: sub,
      platforms: devices.rows.map((d) => d.platform),
      tracked_claims: claims.rows
    });
  } catch (err) {
    next(err);
  }
};

exports.updateUser = async (req, res, next) => {
  try {
    const { is_active, role } = req.body;
    if (req.params.id === req.user.id) return res.fail('You cannot modify your own account here', 400);
    if (role !== undefined && req.user.role !== 'SUPER_ADMIN') return res.fail('Only SUPER_ADMIN can change roles', 403);

    const existing = await db.query('SELECT id, role, is_active FROM users WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) return res.fail('User not found', 404);
    if (existing.rows[0].role === 'SUPER_ADMIN' && req.user.role !== 'SUPER_ADMIN') {
      return res.fail('Only SUPER_ADMIN can modify a SUPER_ADMIN', 403);
    }

    const result = await db.query(
      `UPDATE users SET is_active = COALESCE($1, is_active), role = COALESCE($2, role), updated_at = NOW()
       WHERE id = $3 RETURNING id, email, first_name, last_name, role, is_active, created_at`,
      [is_active, role, req.params.id]
    );
    await writeAudit(req, 'UPDATE_USER', 'users', req.params.id, existing.rows[0], { is_active: result.rows[0].is_active, role: result.rows[0].role });
    return res.success(result.rows[0], 'User updated');
  } catch (err) {
    next(err);
  }
};

// ---------- Notifications ----------

const AUDIENCES = ['ALL', 'SETTLEMENT', 'CUSTOM'];

/** Active app users matching the chosen audience. */
const audienceIds = async ({ audience, claim_id, stages }) => {
  if (audience === 'ALL') {
    const r = await db.query("SELECT id FROM users WHERE role = 'USER' AND is_active");
    return r.rows.map((x) => x.id);
  }
  const params = [];
  const where = ["u.role = 'USER'", 'u.is_active'];
  if (claim_id) {
    params.push(claim_id);
    where.push(`uc.claim_id = $${params.length}`);
  }
  if (audience === 'CUSTOM' && stages?.length) {
    params.push(stages);
    where.push(`uc.status = ANY($${params.length})`);
  }
  const r = await db.query(
    `SELECT DISTINCT u.id FROM user_claims uc JOIN users u ON u.id = uc.user_id WHERE ${where.join(' AND ')}`,
    params
  );
  return r.rows.map((x) => x.id);
};

const audienceError = ({ audience, claim_id, stages }) => {
  if (!AUDIENCES.includes(audience)) return 'Choose an audience';
  if (audience === 'SETTLEMENT' && !claim_id) return 'Choose a settlement';
  if (audience === 'CUSTOM' && !claim_id && !stages?.length) return 'Choose a settlement or a tracking stage';
  if (stages?.some((s) => !TRACKED_STATUSES.includes(s))) return 'Invalid tracking stage';
  return null;
};

exports.previewAudience = async (req, res, next) => {
  try {
    const audience = { audience: req.query.audience, claim_id: req.query.claim_id || null, stages: req.query.stages ? req.query.stages.split(',') : [] };
    const invalid = audienceError(audience);
    if (invalid) return res.fail(invalid, 400);
    return res.success({ count: (await audienceIds(audience)).length });
  } catch (err) {
    next(err);
  }
};

exports.listBroadcasts = async (req, res, next) => {
  try {
    const params = [];
    let where = '';
    if (req.query.claim_id) {
      params.push(req.query.claim_id);
      where = 'WHERE b.claim_id = $1';
    }
    const result = await db.query(
      `SELECT b.*, c.title AS claim_title, u.first_name AS sent_by_first_name, u.last_name AS sent_by_last_name, u.email AS sent_by_email
       FROM notification_broadcasts b
       LEFT JOIN claims c ON c.id = b.claim_id
       LEFT JOIN users u ON u.id = b.sent_by
       ${where} ORDER BY b.created_at DESC LIMIT 100`,
      params
    );
    return res.success({ broadcasts: result.rows, providers: { push: notify.pushConfigured(), email: notify.emailConfigured() } });
  } catch (err) {
    next(err);
  }
};

exports.sendBroadcast = async (req, res, next) => {
  try {
    const { title, message, audience, claim_id = null, stages = [], channels = [], topic = null } = req.body;
    if (!title?.trim() || !message?.trim()) return res.fail('Title and message are required', 400);
    const invalid = audienceError({ audience, claim_id, stages });
    if (invalid) return res.fail(invalid, 400);
    if (!channels.length || channels.some((c) => !notify.CHANNELS.includes(c))) return res.fail('Choose at least one delivery channel', 400);
    const preference = notify.resolvePreference(topic, { audience, claim_id });
    if (!preference) return res.fail('Choose which app push preference this message matches', 400);

    const recipients = await audienceIds({ audience, claim_id, stages });
    if (!recipients.length) return res.fail('Nobody matches this audience yet', 400);

    const broadcast = await db.query(
      `INSERT INTO notification_broadcasts (title, message, audience, claim_id, stages, channels, recipient_count, sent_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [title.trim(), message.trim(), audience, claim_id, JSON.stringify(stages), JSON.stringify(channels), recipients.length, req.user.id]
    );
    const b = broadcast.rows[0];
    const delivery = await notify.deliver(
      recipients,
      { title: b.title, message: b.message, data: { broadcast_id: b.id, claim_id, scope: claim_id ? 'SETTLEMENT' : 'GENERAL', preference } },
      channels
    );

    await writeAudit(req, 'SEND_NOTIFICATION', 'notification_broadcasts', b.id, null,
      { title: b.title, audience, recipients: recipients.length, channels });
    return res.success({ ...b, delivery }, `Sent to ${recipients.length} customer${recipients.length === 1 ? '' : 's'}`, 201);
  } catch (err) {
    next(err);
  }
};
