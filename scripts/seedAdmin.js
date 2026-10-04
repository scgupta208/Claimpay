const bcrypt = require('bcrypt');
require('dotenv').config();
const db = require('../src/config/db');

const run = async () => {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await db.query(
    `INSERT INTO users (email, password_hash, first_name, last_name, role)
     VALUES ($1, $2, 'Admin', 'User', 'SUPER_ADMIN')
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'SUPER_ADMIN', is_active = true, updated_at = NOW()
     RETURNING id, email, role`,
    [email, passwordHash]
  );

  const user = result.rows[0];
  await db.query('INSERT INTO user_profiles (user_id) SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM user_profiles WHERE user_id = $1)', [user.id]);
  await db.query('INSERT INTO user_notification_preferences (user_id) SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM user_notification_preferences WHERE user_id = $1)', [user.id]);

  console.log(`Admin ready: ${user.email} (${user.role})`);
};

run()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
