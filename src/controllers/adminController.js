const db = require('../config/db');

exports.getDashboard = async (req, res, next) => {
  try {
    const usersCount = await db.query('SELECT COUNT(*) FROM users');
    const claimsCount = await db.query('SELECT COUNT(*) FROM claims');
    const trackedCount = await db.query('SELECT COUNT(*) FROM user_claims');
    const activeSubs = await db.query("SELECT COUNT(*) FROM subscriptions WHERE status = 'ACTIVE'");

    const byStatus = await db.query('SELECT status, COUNT(*)::int AS count FROM user_claims GROUP BY status');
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
      trackedByStatus: Object.fromEntries(byStatus.rows.map((r) => [r.status, r.count])),
      upcomingDeadlines: upcoming.rows
    });
  } catch (err) {
    next(err);
  }
};

exports.createClaim = async (req, res, next) => {
  try {
    const { category_id, title, description, provider_name, deadline, payout_amount, status, external_url, eligibility_required, content } = req.body;
    const result = await db.query(
      `INSERT INTO claims (category_id, title, description, provider_name, deadline, payout_amount, status, external_url, eligibility_required, content)
       VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'PUBLISHED'), $8, COALESCE($9, true), COALESCE($10::jsonb, '{}'::jsonb))
       RETURNING *`,
      [category_id, title, description, provider_name, deadline, payout_amount, status, external_url, eligibility_required, content == null ? null : JSON.stringify(content)]
    );

    await db.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_data)
       VALUES ($1, 'CREATE_CLAIM', 'claims', $2, $3)`,
      [req.user.id, result.rows[0].id, JSON.stringify(result.rows[0])]
    );

    return res.success(result.rows[0], 'Claim created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.updateClaimStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const result = await db.query(
      'UPDATE claims SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (!result.rows.length) return res.fail('Claim not found', 404);

    await db.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_data)
       VALUES ($1, 'UPDATE_CLAIM_STATUS', 'claims', $2, $3)`,
      [req.user.id, req.params.id, JSON.stringify({ status })]
    );

    return res.success(result.rows[0], 'Claim status updated');
  } catch (err) {
    next(err);
  }
};

exports.updateUserClaimStatus = async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    const existing = await db.query('SELECT status FROM user_claims WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) return res.fail('Tracked claim not found', 404);

    const oldStatus = existing.rows[0].status;
    const result = await db.query(
      'UPDATE user_claims SET status = $1, notes = COALESCE($2, notes), updated_at = NOW() WHERE id = $3 RETURNING *',
      [status, notes, req.params.id]
    );

    await db.query(
      `INSERT INTO user_claim_status_history (user_claim_id, old_status, new_status, changed_by, notes)
       VALUES ($1, $2, $3, $4, $5)`,
      [req.params.id, oldStatus, status, req.user.id, notes]
    );

    return res.success(result.rows[0], 'User claim status changed');
  } catch (err) {
    next(err);
  }
};

exports.getAuditLogs = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT a.*, u.email AS user_email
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
              (SELECT COUNT(*)::int FROM user_claims uc WHERE uc.claim_id = c.id) AS tracked_count,
              (SELECT COUNT(*)::int FROM eligibility_questions q WHERE q.claim_id = c.id AND q.is_active) AS question_count
       FROM claims c
       JOIN claim_categories cat ON cat.id = c.category_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY c.updated_at DESC`,
      params
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.updateClaim = async (req, res, next) => {
  try {
    const existing = await db.query('SELECT * FROM claims WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) return res.fail('Claim not found', 404);

    const { category_id, title, description, provider_name, deadline, payout_amount, status, external_url, eligibility_required, content } = req.body;
    const result = await db.query(
      `UPDATE claims SET
         category_id = COALESCE($1, category_id),
         title = COALESCE($2, title),
         description = COALESCE($3, description),
         provider_name = COALESCE($4, provider_name),
         deadline = CASE WHEN $5::boolean THEN $6::timestamptz ELSE deadline END,
         payout_amount = COALESCE($7, payout_amount),
         status = COALESCE($8, status),
         external_url = COALESCE($9, external_url),
         eligibility_required = COALESCE($10, eligibility_required),
         content = COALESCE($11::jsonb, content),
         updated_at = NOW()
       WHERE id = $12 RETURNING *`,
      [
        category_id, title, description, provider_name,
        deadline !== undefined, deadline || null,
        payout_amount, status, external_url, eligibility_required,
        content == null ? null : JSON.stringify(content),
        req.params.id
      ]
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
    const result = await db.query(
      `UPDATE claim_categories SET
         name = COALESCE($1, name), description = COALESCE($2, description),
         icon_url = COALESCE($3, icon_url), is_active = COALESCE($4, is_active), updated_at = NOW()
       WHERE id = $5 RETURNING *`,
      [name, description, icon_url, is_active, req.params.id]
    );
    if (!result.rows.length) return res.fail('Category not found', 404);
    await writeAudit(req, 'UPDATE_CATEGORY', 'claim_categories', req.params.id, null, result.rows[0]);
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

exports.createQuestion = async (req, res, next) => {
  try {
    const { question_text, question_type, options, display_order, is_required } = req.body;
    const result = await db.query(
      `INSERT INTO eligibility_questions (claim_id, question_text, question_type, options, display_order, is_required)
       VALUES ($1, $2, $3, COALESCE($4::jsonb, '[]'::jsonb), COALESCE($5, 0), COALESCE($6, true))
       RETURNING *`,
      [req.params.id, question_text, question_type, options == null ? null : JSON.stringify(options), display_order, is_required]
    );
    await writeAudit(req, 'CREATE_QUESTION', 'eligibility_questions', result.rows[0].id, null, result.rows[0]);
    return res.success(result.rows[0], 'Question created', 201);
  } catch (err) {
    next(err);
  }
};

exports.updateQuestion = async (req, res, next) => {
  try {
    const { question_text, question_type, options, display_order, is_required, is_active } = req.body;
    const result = await db.query(
      `UPDATE eligibility_questions SET
         question_text = COALESCE($1, question_text), question_type = COALESCE($2, question_type),
         options = COALESCE($3::jsonb, options), display_order = COALESCE($4, display_order),
         is_required = COALESCE($5, is_required), is_active = COALESCE($6, is_active), updated_at = NOW()
       WHERE id = $7 RETURNING *`,
      [question_text, question_type, options == null ? null : JSON.stringify(options), display_order, is_required, is_active, req.params.questionId]
    );
    if (!result.rows.length) return res.fail('Question not found', 404);
    await writeAudit(req, 'UPDATE_QUESTION', 'eligibility_questions', req.params.questionId, null, result.rows[0]);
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
    const { status, search } = req.query;
    const params = [];
    const where = [];

    if (status) {
      params.push(status);
      where.push(`uc.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(u.email ILIKE $${params.length} OR c.title ILIKE $${params.length} OR uc.reference_number ILIKE $${params.length})`);
    }

    const result = await db.query(
      `SELECT uc.*, c.title AS claim_title, c.provider_name, c.payout_amount,
              u.email AS user_email, u.first_name, u.last_name
       FROM user_claims uc
       JOIN claims c ON c.id = uc.claim_id
       JOIN users u ON u.id = uc.user_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY uc.updated_at DESC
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
      `SELECT h.*, u.email AS changed_by_email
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
              EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'ACTIVE') AS is_subscribed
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
