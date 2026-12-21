const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { ensureUserRows } = require('../lib/users');
const { syncUserToAdminSafe } = require('../lib/adminSync');

exports.register = async (req, res, next) => {
  try {
    const { email, password, first_name, last_name, phone_number } = req.body;
    if (!email || !password) return res.fail('Email and password required', 400);

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) return res.fail('Email already registered', 409);

    const passwordHash = await bcrypt.hash(password, 10);
    const userResult = await db.query(
      `INSERT INTO users (email, password_hash, first_name, last_name, phone_number)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, email, first_name, last_name, role, is_active, created_at`,
      [email, passwordHash, first_name, last_name, phone_number]
    );

    const user = userResult.rows[0];
    await ensureUserRows(user.id);

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET || 'claimpay_secret', { expiresIn: '7d' });
    return res.success({ user, token }, 'User registered successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (!result.rows.length) return res.fail('Invalid credentials', 401);

    const user = result.rows[0];
    if (!user.is_active) return res.fail('User account deactivated', 403);

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.fail('Invalid credentials', 401);

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET || 'claimpay_secret', { expiresIn: '7d' });
    await syncUserToAdminSafe(user.id);
    return res.success({
      token,
      user: { id: user.id, email: user.email, first_name: user.first_name, last_name: user.last_name, role: user.role, is_guest: Boolean(user.is_guest), auth_provider: user.auth_provider || 'email' }
    }, 'Authentication successful');
  } catch (err) {
    next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.phone_number, u.role, p.avatar_url, p.date_of_birth
       FROM users u
       LEFT JOIN user_profiles p ON u.id = p.user_id
       WHERE u.id = $1`,
      [req.user.id]
    );
    return res.success(result.rows[0]);
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { first_name, last_name, phone_number, date_of_birth, avatar_url } = req.body;
    await db.query(
      `UPDATE users SET first_name = COALESCE($1, first_name), last_name = COALESCE($2, last_name), phone_number = COALESCE($3, phone_number), updated_at = NOW() WHERE id = $4`,
      [first_name, last_name, phone_number, req.user.id]
    );

    if (date_of_birth || avatar_url) {
      await db.query(
        `UPDATE user_profiles SET date_of_birth = COALESCE($1, date_of_birth), avatar_url = COALESCE($2, avatar_url), updated_at = NOW() WHERE user_id = $3`,
        [date_of_birth, avatar_url, req.user.id]
      );
    }

    await syncUserToAdminSafe(req.user.id);
    return res.success(null, 'Profile updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.deleteAccount = async (req, res, next) => {
  try {
    await db.query('UPDATE users SET is_active = false, updated_at = NOW() WHERE id = $1', [req.user.id]);
    await syncUserToAdminSafe(req.user.id);
    return res.success(null, 'User account deactivated successfully');
  } catch (err) {
    next(err);
  }
};
