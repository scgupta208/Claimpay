const db = require('../config/db');

exports.getDashboard = async (req, res, next) => {
  try {
    const usersCount = await db.query('SELECT COUNT(*) FROM users');
    const claimsCount = await db.query('SELECT COUNT(*) FROM claims');
    const trackedCount = await db.query('SELECT COUNT(*) FROM user_claims');
    const activeSubs = await db.query("SELECT COUNT(*) FROM subscriptions WHERE status = 'ACTIVE'");

    return res.success({
      totalUsers: parseInt(usersCount.rows[0].count, 10),
      totalClaims: parseInt(claimsCount.rows[0].count, 10),
      trackedClaims: parseInt(trackedCount.rows[0].count, 10),
      activeSubscriptions: parseInt(activeSubs.rows[0].count, 10)
    });
  } catch (err) {
    next(err);
  }
};

exports.createClaim = async (req, res, next) => {
  try {
    const { category_id, title, description, provider_name, deadline, payout_amount, status, external_url, content } = req.body;
    const result = await db.query(
      `INSERT INTO claims (category_id, title, description, provider_name, deadline, payout_amount, status, external_url, content)
       VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'PUBLISHED'), $8, COALESCE($9::jsonb, '{}'::jsonb))
       RETURNING *`,
      [category_id, title, description, provider_name, deadline, payout_amount, status, external_url, content == null ? null : JSON.stringify(content)]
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
    const result = await db.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};
