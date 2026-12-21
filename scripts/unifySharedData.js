const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

const MEDIA_DIR = path.join(__dirname, '..', 'media');
const APP_ASSETS = path.join(__dirname, '..', '..', 'ClaimPay', 'src', 'assets');

const LOGOS = {
  tmobile: path.join(APP_ASSETS, 'icons/home/logo-tmobile.png'),
  amazon: path.join(APP_ASSETS, 'icons/brands/amazon.png'),
  'amazon-tort': path.join(APP_ASSETS, 'icons/brands/amazon.png'),
  equifax: path.join(APP_ASSETS, 'icons/home/logo-equifax.png'),
  roblox: path.join(APP_ASSETS, 'icons/home/logo-roblox.png'),
  roundup: path.join(APP_ASSETS, 'icons/roundup.png'),
  'three-m': path.join(APP_ASSETS, 'icons/three-m.png'),
  frontier: path.join(APP_ASSETS, 'icons/home/logo-frontier.png'),
  facebook: path.join(APP_ASSETS, 'icons/home/logo-facebook.png'),
  ticketmaster: path.join(APP_ASSETS, 'images/tracker/logo-tm.png'),
  jj: path.join(APP_ASSETS, 'images/tracker/logo-jj.png'),
  capital: path.join(APP_ASSETS, 'images/tracker/logo-capital.png'),
};

const BRANDS = {
  amazon: path.join(APP_ASSETS, 'icons/brands/amazon.png'),
  apple: path.join(APP_ASSETS, 'icons/brands/apple.png'),
  meta: path.join(APP_ASSETS, 'icons/brands/meta.png'),
  instagram: path.join(APP_ASSETS, 'icons/brands/instagram.png'),
  facebook: path.join(APP_ASSETS, 'icons/brands/facebook.png'),
  youtube: path.join(APP_ASSETS, 'icons/brands/youtube.png'),
  't-mobile': path.join(APP_ASSETS, 'icons/brands/t-mobile.png'),
  cashapp: path.join(APP_ASSETS, 'icons/brands/cashapp.png'),
  tiktok: path.join(APP_ASSETS, 'icons/brands/tiktok.png'),
};

function copyFiles(map, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const [name, source] of Object.entries(map)) {
    if (!fs.existsSync(source)) {
      throw new Error(`Missing image ${source}`);
    }
    fs.copyFileSync(source, path.join(destDir, `${name}.png`));
  }
}

async function applySql(client, file) {
  await client.query(fs.readFileSync(file, 'utf8'));
}

async function copyAdminClaimFields(app, admin) {
  const claims = await admin.query(
    `SELECT id, listing_type, summary, qualify_points, company_website, settlement_website,
            administrator_name, case_filed_date, case_number, last_checked_at, slug, logo_key
     FROM claims`,
  );
  for (const row of claims.rows) {
    await app.query(
      `UPDATE claims SET
         listing_type = COALESCE($2, listing_type),
         summary = COALESCE($3, summary),
         qualify_points = CASE WHEN $4::jsonb <> '[]'::jsonb THEN $4::jsonb ELSE qualify_points END,
         company_website = COALESCE($5, company_website),
         settlement_website = COALESCE($6, settlement_website),
         administrator_name = COALESCE($7, administrator_name),
         case_filed_date = COALESCE($8, case_filed_date),
         case_number = COALESCE($9, case_number),
         last_checked_at = COALESCE($10, last_checked_at),
         slug = COALESCE(slug, $11),
         logo_key = COALESCE(logo_key, $12),
         updated_at = NOW()
       WHERE id = $1`,
      [
        row.id,
        row.listing_type,
        row.summary,
        JSON.stringify(row.qualify_points || []),
        row.company_website,
        row.settlement_website,
        row.administrator_name,
        row.case_filed_date,
        row.case_number,
        row.last_checked_at,
        row.slug,
        row.logo_key,
      ],
    );
  }

  const questions = await admin.query(
    'SELECT id, qualifying_answers FROM eligibility_questions',
  );
  for (const row of questions.rows) {
    await app.query(
      `UPDATE eligibility_questions
       SET qualifying_answers = CASE
         WHEN $2::jsonb <> '[]'::jsonb THEN $2::jsonb
         ELSE qualifying_answers
       END
       WHERE id = $1`,
      [row.id, JSON.stringify(row.qualifying_answers || [])],
    );
  }
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');

  copyFiles(LOGOS, path.join(MEDIA_DIR, 'logos'));
  copyFiles(BRANDS, path.join(MEDIA_DIR, 'brands'));

  const app = new Client({ connectionString: process.env.DATABASE_URL });
  await app.connect();
  await applySql(app, path.join(__dirname, '..', 'sql', 'migrate_admin_shared.sql'));

  if (process.env.ADMIN_DATABASE_URL && process.env.ADMIN_DATABASE_URL !== process.env.DATABASE_URL) {
    const admin = new Client({ connectionString: process.env.ADMIN_DATABASE_URL });
    await admin.connect();
    await copyAdminClaimFields(app, admin);
    await admin.end();
  }

  await app.end();
  console.log('Shared schema, listing fields, and central images are ready');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
