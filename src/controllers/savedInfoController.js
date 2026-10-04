const db = require('../config/db');

exports.getSavedInfo = async (req, res, next) => {
  try {
    const addresses = await db.query('SELECT * FROM user_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC', [req.user.id]);
    const profile = await db.query('SELECT * FROM user_profiles WHERE user_id = $1', [req.user.id]);
    return res.success({
      profile: profile.rows[0] || null,
      addresses: addresses.rows
    });
  } catch (err) {
    next(err);
  }
};

exports.listAddresses = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM user_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC', [req.user.id]);
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.addAddress = async (req, res, next) => {
  try {
    const { address_line1, address_line2, city, state, postal_code, country, is_default } = req.body;
    if (is_default) {
      await db.query('UPDATE user_addresses SET is_default = false WHERE user_id = $1', [req.user.id]);
    }
    const result = await db.query(
      `INSERT INTO user_addresses (user_id, address_line1, address_line2, city, state, postal_code, country, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'USA'), COALESCE($8, false))
       RETURNING *`,
      [req.user.id, address_line1, address_line2, city, state, postal_code, country, is_default]
    );
    return res.success(result.rows[0], 'Address created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.deleteAddress = async (req, res, next) => {
  try {
    const result = await db.query('DELETE FROM user_addresses WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.user.id]);
    if (!result.rows.length) return res.fail('Address not found', 404);
    return res.success(null, 'Address deleted successfully');
  } catch (err) {
    next(err);
  }
};
