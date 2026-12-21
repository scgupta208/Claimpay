const db = require('../config/db');

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function findClaim(idOrSlug) {
  const columns = '*, (deadline IS NULL OR deadline >= NOW()) AS filing_open';
  const sql = UUID_RE.test(idOrSlug)
    ? `SELECT ${columns} FROM claims WHERE id = $1`
    : `SELECT ${columns} FROM claims WHERE slug = $1 OR id::text = $1`;
  const result = await db.query(sql, [idOrSlug]);
  return result.rows[0] || null;
}

async function loadPublishedClaims() {
  const [claims, categories] = await Promise.all([
    db.query(
      `SELECT * FROM claims WHERE status = 'PUBLISHED' ORDER BY deadline ASC NULLS LAST, created_at DESC`,
    ),
    db.query('SELECT * FROM claim_categories WHERE is_active = true'),
  ]);
  const byId = Object.fromEntries(categories.rows.map(row => [row.id, row]));
  return claims.rows.map(claim => ({
    claim,
    category: byId[claim.category_id] || null,
  }));
}

module.exports = { findClaim, loadPublishedClaims, UUID_RE };
