const db = require('../config/db');

exports.registerDevice = async (req, res, next) => {
  try {
    const { device_token, platform, app_version } = req.body;
    if (!device_token || !platform) return res.fail('device_token and platform required', 400);

    const result = await db.query(
      `INSERT INTO user_devices (user_id, device_token, platform, app_version, is_active)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (device_token) DO UPDATE SET user_id = EXCLUDED.user_id, app_version = EXCLUDED.app_version, is_active = true, updated_at = NOW()
       RETURNING *`,
      [req.user.id, device_token, platform, app_version]
    );
    return res.success(result.rows[0], 'Device registered for notifications', 201);
  } catch (err) {
    next(err);
  }
};

exports.removeDevice = async (req, res, next) => {
  try {
    await db.query('DELETE FROM user_devices WHERE device_token = $1 AND user_id = $2', [req.params.token, req.user.id]);
    return res.success(null, 'Device token removed');
  } catch (err) {
    next(err);
  }
};

exports.listNotifications = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [req.user.id]);
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.markRead = async (req, res, next) => {
  try {
    await db.query('UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    return res.success(null, 'Notification marked as read');
  } catch (err) {
    next(err);
  }
};

exports.getPreferences = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM user_notification_preferences WHERE user_id = $1', [req.user.id]);
    return res.success(result.rows[0] || null);
  } catch (err) {
    next(err);
  }
};

exports.updatePreferences = async (req, res, next) => {
  try {
    const { push_enabled, email_enabled, claim_updates, deadline_reminders, marketing_enabled } = req.body;
    const result = await db.query(
      `UPDATE user_notification_preferences
       SET push_enabled = COALESCE($1, push_enabled),
           email_enabled = COALESCE($2, email_enabled),
           claim_updates = COALESCE($3, claim_updates),
           deadline_reminders = COALESCE($4, deadline_reminders),
           marketing_enabled = COALESCE($5, marketing_enabled),
           updated_at = NOW()
       WHERE user_id = $6 RETURNING *`,
      [push_enabled, email_enabled, claim_updates, deadline_reminders, marketing_enabled, req.user.id]
    );
    return res.success(result.rows[0], 'Preferences updated');
  } catch (err) {
    next(err);
  }
};
