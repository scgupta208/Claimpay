const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

async function ensureDatabase() {
  const url = new URL(process.env.DATABASE_URL);
  const dbName = url.pathname.replace(/^\//, '') || 'claimpay';
  const adminUrl = new URL(process.env.DATABASE_URL);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (!exists.rows.length) {
    await admin.query(`CREATE DATABASE ${dbName}`);
    console.log(`Created database ${dbName}`);
  }
  await admin.end();
}

async function applySql(file) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const sql = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  await client.query(sql);
  await client.end();
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required');
  }
  await ensureDatabase();
  await applySql('sql/schema.sql');
  await applySql('sql/migrate_ui.sql');
  await applySql('sql/migrate_admin_shared.sql');
  console.log('Schema is ready');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
