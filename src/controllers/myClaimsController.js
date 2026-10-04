const db = require('../config/db');

exports.listUserClaims = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT uc.*, c.title, c.provider_name, c.deadline, c.payout_amount
       FROM user_claims uc
       JOIN claims c ON uc.claim_id = c.id
       WHERE uc.user_id = $1
       ORDER BY uc.updated_at DESC`,
      [req.user.id]
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.trackClaim = async (req, res, next) => {
  try {
    const { claim_id, reference_number, notes } = req.body;
    const result = await db.query(
      `INSERT INTO user_claims (user_id, claim_id, reference_number, notes, status)
       VALUES ($1, $2, $3, $4, 'FILED')
       ON CONFLICT (user_id, claim_id) DO UPDATE SET notes = EXCLUDED.notes, reference_number = COALESCE(EXCLUDED.reference_number, user_claims.reference_number), updated_at = NOW()
       RETURNING *`,
      [req.user.id, claim_id, reference_number, notes]
    );

    await db.query(
      `INSERT INTO user_claim_status_history (user_claim_id, new_status, changed_by, notes)
       VALUES ($1, 'FILED', $2, 'Claim tracking initiated')`,
      [result.rows[0].id, req.user.id]
    );

    return res.success(result.rows[0], 'Claim tracking initiated', 201);
  } catch (err) {
    next(err);
  }
};

exports.getUserClaimById = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT uc.*, c.title, c.description, c.provider_name, c.deadline, c.payout_amount, c.external_url
       FROM user_claims uc
       JOIN claims c ON uc.claim_id = c.id
       WHERE uc.id = $1 AND uc.user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (!result.rows.length) return res.fail('Tracked claim not found', 404);
    return res.success(result.rows[0]);
  } catch (err) {
    next(err);
  }
};

exports.updateUserClaim = async (req, res, next) => {
  try {
    const { reference_number, notes } = req.body;
    const result = await db.query(
      `UPDATE user_claims
       SET reference_number = COALESCE($1, reference_number), notes = COALESCE($2, notes), updated_at = NOW()
       WHERE id = $3 AND user_id = $4 RETURNING *`,
      [reference_number, notes, req.params.id, req.user.id]
    );
    if (!result.rows.length) return res.fail('Tracked claim not found', 404);
    return res.success(result.rows[0], 'Tracked claim updated');
  } catch (err) {
    next(err);
  }
};

exports.deleteUserClaim = async (req, res, next) => {
  try {
    const result = await db.query(
      'DELETE FROM user_claims WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (!result.rows.length) return res.fail('Tracked claim not found', 404);
    return res.success(null, 'Claim tracking removed');
  } catch (err) {
    next(err);
  }
};

exports.getStatusHistory = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT h.*, u.first_name, u.last_name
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
