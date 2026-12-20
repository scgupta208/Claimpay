const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

function deadlineFromDays(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

function claimCode(id) {
  let value = 0;
  for (const char of id) {
    value = (value * 33 + char.charCodeAt(0)) % 1679616;
  }
  return `CP-${value.toString(36).toUpperCase().padStart(4, '0')}`;
}

function formatDeadline(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const EQUIFAX_FACTS = {
  company: 'Equifax Inc.',
  payout: '$125',
  about:
    'In 2017, Equifax suffered a data breach exposing the personal information of 147 million people. This settlement provides cash payments and identity protection services to eligible consumers.',
  aboutMore:
    'Eligible people may receive a cash payment or free credit monitoring. The settlement is administered separately from ClaimPay.',
  description:
    'The settlement administrator reviews claims for people whose personal information was compromised in the 2017 Equifax data breach.',
  qualify: [
    'You were a U.S. resident whose personal information was compromised in the 2017 Equifax data breach.',
    'You did not already receive a payment or credit monitoring through a previous settlement for this breach.',
  ],
};

function factsFor(item, deadlineIso) {
  const deadline = formatDeadline(deadlineIso);
  if (item.slug === 'equifax') {
    return {
      ...EQUIFAX_FACTS,
      payout: item.payout,
      deadline,
      daysLeft: item.daysLeft,
      filed: 'Not filed',
      claimCode: '24-12345',
    };
  }
  const company = item.title.replace(/ Settlement| Lawsuit| Claims/g, '').trim();
  return {
    company,
    payout: item.payout,
    deadline,
    daysLeft: item.daysLeft,
    filed: 'Not filed',
    claimCode: claimCode(item.slug),
    about: `This ${item.tag.toLowerCase()} may pay people who qualify. Review the deadline and proof requirements before you file.`,
    aboutMore:
      'Payouts depend on eligibility, the number of valid claims, and the settlement administrator’s review.',
    description: item.needsProof
      ? 'You may need a receipt, account record, or other proof of purchase before this claim can be submitted.'
      : 'Many people can file this claim without a receipt. Confirm that your name or account is part of the settlement.',
    qualify: [
      `You may be included in the ${item.tag.toLowerCase()} described above.`,
      item.needsProof
        ? 'You can provide the proof this settlement asks for.'
        : 'You have not already received a payment for this settlement.',
    ],
  };
}

const CATEGORIES = [
  { slug: 'class', name: 'Class Action', description: 'Class action settlements' },
  { slug: 'torts', name: 'Mass Tort', description: 'Mass tort lawsuits' },
  { slug: 'recalls', name: 'Product Recall', description: 'Product recall claims' },
  { slug: 'breaches', name: 'Data Breach', description: 'Data breach settlements' },
];

const CLAIMS = [
  { slug: 'tmobile', title: 'T-Mobile Data Breach Settlement', payout: '$100', payoutValue: 100, daysLeft: 12, category: 'class', tag: 'Class Action', needsProof: false, provider: 'T-Mobile' },
  { slug: 'amazon', title: 'Amazon Prime Settlement', payout: '$100', payoutValue: 100, daysLeft: 12, category: 'class', tag: 'Class Action', needsProof: false, provider: 'Amazon' },
  { slug: 'equifax', title: 'Equifax Data Breach Settlement', payout: '$125', payoutValue: 125, daysLeft: 12, category: 'class', tag: 'Class Action', needsProof: false, provider: 'Equifax Inc.' },
  { slug: 'roblox', title: 'Roblox & Discord Abuse Claims', payout: '$125', payoutValue: 125, daysLeft: 9, category: 'class', tag: 'Class Action', needsProof: false, provider: 'Roblox' },
  { slug: 'amazon-tort', title: 'Amazon Prime Settlement', payout: '$25', payoutValue: 25, daysLeft: 16, category: 'torts', tag: 'Mass Tort', needsProof: true, provider: 'Amazon' },
  { slug: 'roundup', title: 'Roundup Weed Killer Lawsuit', payout: '$5,000+', payoutValue: 5000, daysLeft: 87, category: 'torts', tag: 'Mass Tort', needsProof: true, provider: 'Roundup' },
  { slug: 'three-m', title: '3M Defective Transmission', payout: '$2,500+', payoutValue: 2500, daysLeft: 9, category: 'torts', tag: 'Mass Tort', needsProof: true, provider: '3M' },
  { slug: 'frontier', title: 'Frontier Airlines Refund Settlement', payout: '$75', payoutValue: 75, daysLeft: 15, category: 'recalls', tag: 'Product Recall', needsProof: false, provider: 'Frontier Airlines' },
  { slug: 'facebook', title: 'Facebook Privacy Settlement', payout: '$30', payoutValue: 30, daysLeft: 40, category: 'breaches', tag: 'Data Breach', needsProof: false, provider: 'Facebook' },
];

const PLANS = [
  { id: 'monthly', title: 'Monthly', price: '$9.99 / month', badge: 'Current Plan', tone: 'blue', amount: 999, interval: 'month', order: 1 },
  { id: 'quarterly', title: 'Quarterly', price: '$24.99 / 3 months', badge: 'Save 17%', tone: 'green', amount: 2499, interval: 'quarter', order: 2 },
  { id: 'yearly', title: 'Annual', price: '$59.99 / year', badge: 'Best Value', save: 'Save 50%', tone: 'best', amount: 5999, interval: 'year', order: 3 },
];

const BRANDS = [
  ['Amazon', 800],
  ['Apple', 700],
  ['Meta', 500],
  ['Instagram', 450],
  ['Facebook', 2000],
  ['Youtube', 500],
  ['T-Mobile', 100],
  ['Cash App', 250],
  ['Tiktok', 400],
];

const GOALS = [
  'Paying Bills',
  'Groceries',
  'Savings',
  'Paying off debt',
  'Vacation & Fun',
];

function questionsFor(item) {
  const company = (item.slug === 'equifax' ? 'Equifax' : item.provider).replace(/ Inc\.?$/, '');
  return [
    {
      text: `Were you affected by the ${company} data breach?`,
      before: 'Were you affected by the ',
      highlight: company,
      after: ' data breach?',
      disqualify: 'no',
    },
    {
      text: 'Did you live in United States during the eligible period?',
      before: 'Did you live in ',
      highlight: 'United States',
      after: ' during the eligible period?',
      disqualify: 'no',
    },
    {
      text: 'Have you already received compensation for this claim?',
      before: 'Have you already received ',
      highlight: 'compensation',
      after: ' for this claim?',
      disqualify: 'yes',
    },
  ];
}

async function upsertCategory(client, category) {
  const existing = await client.query(
    'SELECT id FROM claim_categories WHERE slug = $1 OR name = $2 LIMIT 1',
    [category.slug, category.name],
  );
  if (existing.rows.length) {
    await client.query(
      'UPDATE claim_categories SET slug = $1, name = $2, description = $3, is_active = true, updated_at = NOW() WHERE id = $4',
      [category.slug, category.name, category.description, existing.rows[0].id],
    );
    return existing.rows[0].id;
  }
  const inserted = await client.query(
    `INSERT INTO claim_categories (name, slug, description) VALUES ($1, $2, $3) RETURNING id`,
    [category.name, category.slug, category.description],
  );
  return inserted.rows[0].id;
}

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const categoryIds = {};
    for (const category of CATEGORIES) {
      categoryIds[category.slug] = await upsertCategory(client, category);
    }

    for (const item of CLAIMS) {
      const deadline = deadlineFromDays(item.daysLeft);
      const content = {
        payoutValue: item.payoutValue,
        needsProof: item.needsProof,
        filingMinutes: item.needsProof ? 5 : 3,
        facts: factsFor(item, deadline),
      };
      const existing = await client.query('SELECT id FROM claims WHERE slug = $1', [item.slug]);
      let claimId;
      if (existing.rows.length) {
        claimId = existing.rows[0].id;
        await client.query(
          `UPDATE claims SET category_id = $1, logo_key = $2, title = $3, description = $4, provider_name = $5,
             deadline = $6, payout_amount = $7, status = 'PUBLISHED', eligibility_required = true, content = $8::jsonb, updated_at = NOW()
           WHERE id = $9`,
          [
            categoryIds[item.category],
            item.slug,
            item.title,
            content.facts.about,
            item.provider,
            deadline,
            item.payout,
            JSON.stringify(content),
            claimId,
          ],
        );
      } else {
        const inserted = await client.query(
          `INSERT INTO claims (category_id, slug, logo_key, title, description, provider_name, deadline, payout_amount, status, eligibility_required, content)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PUBLISHED', true, $9::jsonb) RETURNING id`,
          [
            categoryIds[item.category],
            item.slug,
            item.slug,
            item.title,
            content.facts.about,
            item.provider,
            deadline,
            item.payout,
            JSON.stringify(content),
          ],
        );
        claimId = inserted.rows[0].id;
      }

      await client.query('DELETE FROM eligibility_rules WHERE claim_id = $1', [claimId]);
      await client.query('DELETE FROM eligibility_questions WHERE claim_id = $1', [claimId]);
      const questions = questionsFor(item);
      for (let index = 0; index < questions.length; index += 1) {
        const question = questions[index];
        await client.query(
          `INSERT INTO eligibility_questions (claim_id, question_text, question_type, options, display_order)
           VALUES ($1, $2, 'YES_NO', $3::jsonb, $4)`,
          [
            claimId,
            question.text,
            JSON.stringify({
              before: question.before,
              highlight: question.highlight,
              after: question.after,
              disqualify: question.disqualify,
            }),
            index,
          ],
        );
      }
      await client.query(
        `INSERT INTO eligibility_rules (claim_id, rule_name, definition, result, priority)
         VALUES ($1, $2, $3::jsonb, 'INELIGIBLE', 1)`,
        [
          claimId,
          'UI eligibility answers',
          JSON.stringify({ type: 'ui_yes_no', answers: questions.map(q => q.disqualify) }),
        ],
      );
    }

    for (const plan of PLANS) {
      await client.query(
        `INSERT INTO plans (id, title, price_label, badge, tone, save_label, amount_cents, interval_label, display_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, price_label = EXCLUDED.price_label, badge = EXCLUDED.badge,
           tone = EXCLUDED.tone, save_label = EXCLUDED.save_label, amount_cents = EXCLUDED.amount_cents,
           interval_label = EXCLUDED.interval_label, display_order = EXCLUDED.display_order, is_active = true`,
        [plan.id, plan.title, plan.price, plan.badge, plan.tone, plan.save || null, plan.amount, plan.interval, plan.order],
      );
    }

    for (let index = 0; index < BRANDS.length; index += 1) {
      const [label, payout] = BRANDS[index];
      await client.query(
        `INSERT INTO catalog_brands (id, label, payout_value, display_order)
         VALUES ($1, $1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label, payout_value = EXCLUDED.payout_value, display_order = EXCLUDED.display_order, is_active = true`,
        [label, payout, index],
      );
    }

    for (let index = 0; index < GOALS.length; index += 1) {
      const label = GOALS[index];
      await client.query(
        `INSERT INTO catalog_money_goals (id, label, display_order)
         VALUES ($1, $1, $2)
         ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label, display_order = EXCLUDED.display_order, is_active = true`,
        [label, index],
      );
    }

    await client.query(
      `UPDATE claims SET status = 'ARCHIVED', updated_at = NOW()
       WHERE slug IS NULL AND title = 'Example Breach Settlement'`,
    );

    await client.query('COMMIT');
    console.log(`Seeded ${CLAIMS.length} claims, ${PLANS.length} plans, ${BRANDS.length} brands.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch(err => {
  console.error(err);
  process.exit(1);
});
