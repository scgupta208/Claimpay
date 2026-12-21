const db = require('../config/db');
const { daysLeft } = require('./present');

const RECEIPT_POINTS = {
  Yes: 15,
  No: 10,
  'Not sure': 8,
};

const RECEIPT_MULTIPLIER = {
  Yes: 1.3,
  No: 1.1,
  'Not sure': 1.2,
};

function clamp(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

async function loadCatalogLists() {
  const [brands, goals] = await Promise.all([
    db.query(
      'SELECT id, label, payout_value FROM catalog_brands WHERE is_active = true ORDER BY display_order ASC, label ASC',
    ),
    db.query(
      'SELECT id, label FROM catalog_money_goals WHERE is_active = true ORDER BY display_order ASC, label ASC',
    ),
  ]);
  const { brandLogoUrl } = require('./media');
  return {
    brands: brands.rows.map(row => ({ id: row.id, label: row.label, logoUrl: brandLogoUrl(row.id) })),
    brandPayouts: Object.fromEntries(
      brands.rows.map(row => [row.label, row.payout_value]),
    ),
    moneyGoals: goals.rows.map(row => row.label),
  };
}

async function loadOpenClaims() {
  const result = await db.query(
    `SELECT deadline FROM claims WHERE status = 'PUBLISHED'`,
  );
  return result.rows.map(row => ({ daysLeft: daysLeft(row.deadline) }));
}

function scoreFor(onboarding, claims) {
  const brandCount = onboarding.selectedBrands.length;
  const openClaims = claims.length;
  const closingSoon = claims.filter(item => item.daysLeft <= 30).length;
  const value = clamp(
    40 +
      Math.min(brandCount * 10, 40) +
      (RECEIPT_POINTS[onboarding.lostReceipt] ?? 8) +
      Math.min(openClaims * 2, 12) +
      Math.min(closingSoon * 4, 12),
  );
  const band = value >= 75 ? 'High' : value >= 50 ? 'Medium' : 'Low';
  return {
    score: value,
    band,
    headline:
      band === 'High'
        ? 'strong eligibility'
        : band === 'Medium'
          ? 'good eligibility'
          : 'possible eligibility',
    reasons: [
      {
        key: 'brands',
        title: 'Brands You’ve Used',
        subtitle:
          brandCount > 0
            ? `We found potential matches for ${brandCount} brand${brandCount === 1 ? '' : 's'}.`
            : 'Select brands you use so we can find matches.',
      },
      {
        key: 'claims',
        title: 'Active Claims Available',
        subtitle:
          openClaims > 0
            ? `${openClaims} settlement${openClaims === 1 ? '' : 's'} currently open.`
            : 'No active claim matches yet.',
      },
      {
        key: 'deadlines',
        title: 'Open Filing Deadlines',
        subtitle:
          closingSoon > 0
            ? `${closingSoon} claim${closingSoon === 1 ? '' : 's'} close within 30 days.`
            : 'No deadlines are closing in the next 30 days.',
      },
    ],
  };
}

function payoutFor(onboarding, brandPayouts) {
  const brandTotal = onboarding.selectedBrands.reduce(
    (sum, brand) => sum + (brandPayouts[brand] ?? 350),
    0,
  );
  const amount = Math.round(
    brandTotal * (RECEIPT_MULTIPLIER[onboarding.lostReceipt] ?? 1),
  );
  return {
    amount,
    formatted: `$${amount.toLocaleString('en-US')}`,
  };
}

async function onboardingView(userId) {
  const [row, catalog, claims, subscription] = await Promise.all([
    db.query('SELECT * FROM user_onboarding WHERE user_id = $1', [userId]),
    loadCatalogLists(),
    loadOpenClaims(),
    db.query(
      `SELECT status FROM subscriptions WHERE user_id = $1 AND status = 'ACTIVE' ORDER BY expires_at DESC NULLS LAST LIMIT 1`,
      [userId],
    ),
  ]);
  const stored = row.rows[0] || {
    completed: false,
    is_assist_member: false,
    lost_receipt: 'Not sure',
    selected_brands: ['Facebook'],
    extra_money_goal: 'Paying Bills',
  };
  const selectedBrands = Array.isArray(stored.selected_brands)
    ? stored.selected_brands
    : [];
  const onboarding = {
    completed: Boolean(stored.completed),
    isAssistMember: Boolean(stored.is_assist_member) || subscription.rows[0]?.status === 'ACTIVE',
    lostReceipt: stored.lost_receipt,
    selectedBrands,
    extraMoneyGoal: stored.extra_money_goal,
  };
  return {
    ...onboarding,
    brands: catalog.brands,
    moneyGoals: catalog.moneyGoals,
    score: scoreFor(onboarding, claims),
    payout: payoutFor(onboarding, catalog.brandPayouts),
  };
}

module.exports = { onboardingView, loadCatalogLists };
