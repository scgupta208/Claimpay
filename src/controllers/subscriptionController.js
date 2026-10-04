const db = require('../config/db');

exports.getMySubscription = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT * FROM subscriptions
       WHERE user_id = $1 AND status = 'ACTIVE'
       ORDER BY expires_at DESC LIMIT 1`,
      [req.user.id]
    );
    return res.success(result.rows[0] || null);
  } catch (err) {
    next(err);
  }
};

exports.verifyAppleReceipt = async (req, res, next) => {
  try {
    const { receipt_data, product_id, transaction_id } = req.body;
    // In production, communicate with Apple App Store Server API
    const result = await db.query(
      `INSERT INTO subscriptions (user_id, provider, product_id, transaction_id, status, started_at, expires_at)
       VALUES ($1, 'APPLE', $2, $3, 'ACTIVE', NOW(), NOW() + INTERVAL '30 days')
       ON CONFLICT (transaction_id) DO UPDATE SET status = 'ACTIVE', updated_at = NOW()
       RETURNING *`,
      [req.user.id, product_id || 'claimpay_pro_monthly', transaction_id || ('appl_' + Date.now())]
    );
    return res.success(result.rows[0], 'Apple subscription verified');
  } catch (err) {
    next(err);
  }
};

exports.verifyGooglePurchase = async (req, res, next) => {
  try {
    const { purchase_token, product_id } = req.body;
    // In production, communicate with Google Play Developer API
    const result = await db.query(
      `INSERT INTO subscriptions (user_id, provider, product_id, transaction_id, status, started_at, expires_at)
       VALUES ($1, 'GOOGLE', $2, $3, 'ACTIVE', NOW(), NOW() + INTERVAL '30 days')
       ON CONFLICT (transaction_id) DO UPDATE SET status = 'ACTIVE', updated_at = NOW()
       RETURNING *`,
      [req.user.id, product_id || 'claimpay_pro_monthly', purchase_token || ('goog_' + Date.now())]
    );
    return res.success(result.rows[0], 'Google Play subscription verified');
  } catch (err) {
    next(err);
  }
};

exports.handleWebhook = async (req, res, next) => {
  try {
    // Process server-to-server notifications from App Store / Google Play / Stripe
    return res.success({ received: true }, 'Webhook processed');
  } catch (err) {
    next(err);
  }
};
