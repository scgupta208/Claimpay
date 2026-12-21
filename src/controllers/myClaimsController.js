const db = require('../config/db');
const { findClaim } = require('../lib/claims');

// What the customer sees of their tracker. Staff-only fields (last staff
// status update, internal notes) are left out on purpose.
const USER_FIELDS = `uc.id, uc.user_id, uc.claim_id, uc.status, uc.reference_number, uc.submitted_at,
  uc.completed_at, uc.notes, uc.paid_amount, uc.paid_reported_at, uc.created_at`;

exports.listUserClaims = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT ${USER_FIELDS}, c.title, c.provider_name, c.deadline, c.payout_amount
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
    const { claim_id, reference_number, notes, status = 'FILED', filed_at } = req.body;
    if (!['READY_TO_FILE', 'FILED'].includes(status)) return res.fail('status must be READY_TO_FILE or FILED', 400);

    const claim = await findClaim(claim_id);
    if (!claim) return res.fail('Claim not found', 404);

    // One tracker entry per user per settlement: tracking again keeps the existing entry.
    const result = await db.query(
      `INSERT INTO user_claims (user_id, claim_id, reference_number, notes, status, submitted_at)
       VALUES ($1, $2, $3, $4, $5::varchar, CASE WHEN $5::varchar = 'FILED' THEN COALESCE($6::timestamptz, NOW()) END)
       ON CONFLICT (user_id, claim_id) DO UPDATE SET
         notes = COALESCE(EXCLUDED.notes, user_claims.notes),
         reference_number = COALESCE(EXCLUDED.reference_number, user_claims.reference_number),
         updated_at = NOW()
       RETURNING *, (xmax = 0) AS inserted`,
      [req.user.id, claim.id, reference_number, notes, status, filed_at || null]
    );
    const { inserted, ...trackedClaim } = result.rows[0];

    if (inserted) {
      await db.query(
        `INSERT INTO user_claim_status_history (user_claim_id, new_status, changed_by, notes)
         VALUES ($1, $2, $3, 'Claim tracking initiated')`,
        [trackedClaim.id, trackedClaim.status, req.user.id]
      );
    }

    return res.success(trackedClaim, inserted ? 'Claim tracking initiated' : 'Claim already tracked', inserted ? 201 : 200);
  } catch (err) {
    next(err);
  }
};

exports.markFiled = async (req, res, next) => {
  try {
    const { filed_at, reference_number } = req.body;
    const existing = await db.query('SELECT status FROM user_claims WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (!existing.rows.length) return res.fail('Tracked claim not found', 404);
    const oldStatus = existing.rows[0].status;
    if (!['READY_TO_FILE', 'FILED'].includes(oldStatus)) return res.fail('This claim is already past filing', 400);

    const result = await db.query(
      `UPDATE user_claims SET status = 'FILED', submitted_at = COALESCE($1::timestamptz, submitted_at, NOW()),
         reference_number = COALESCE($2, reference_number), updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [filed_at || null, reference_number, req.params.id]
    );
    if (oldStatus !== 'FILED') {
      await db.query(
        `INSERT INTO user_claim_status_history (user_claim_id, old_status, new_status, changed_by, notes)
         VALUES ($1, $2, 'FILED', $3, 'Filing confirmed by you')`,
        [req.params.id, oldStatus, req.user.id]
      );
    }
    return res.success(result.rows[0], 'Claim marked as filed');
  } catch (err) {
    next(err);
  }
};

exports.markPaid = async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return res.fail('A positive amount is required', 400);

    const existing = await db.query('SELECT status FROM user_claims WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (!existing.rows.length) return res.fail('Tracked claim not found', 404);
    const oldStatus = existing.rows[0].status;

    const result = await db.query(
      `UPDATE user_claims SET status = 'PAID', paid_amount = $1, paid_reported_at = NOW(), completed_at = NOW(), updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [amount, req.params.id]
    );
    await db.query(
      `INSERT INTO user_claim_status_history (user_claim_id, old_status, new_status, changed_by, notes)
       VALUES ($1, $2, 'PAID', $3, $4)`,
      [req.params.id, oldStatus, req.user.id, `Payment reported by you: $${amount.toFixed(2)}`]
    );
    return res.success(result.rows[0], 'Payment recorded');
  } catch (err) {
    next(err);
  }
};

exports.getUserClaimById = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT ${USER_FIELDS}, c.title, c.description, c.provider_name, c.deadline, c.payout_amount, c.external_url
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

// The customer's own history: entries they made (tracking, filing, payment).
// Staff status changes and their dates are kept admin-only.
exports.getStatusHistory = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT h.id, h.old_status, h.new_status, h.notes, h.created_at
       FROM user_claim_status_history h
       JOIN user_claims uc ON uc.id = h.user_claim_id
       WHERE h.user_claim_id = $1 AND uc.user_id = $2 AND h.changed_by = $2
       ORDER BY h.created_at ASC`,
      [req.params.id, req.user.id]
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};
