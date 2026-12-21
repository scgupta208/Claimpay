const { logoUrl } = require('./media');

const CATEGORY_FROM_NAME = {
  'class action': 'class',
  'class actions': 'class',
  'mass tort': 'torts',
  'mass torts': 'torts',
  'product recall': 'recalls',
  'product recalls': 'recalls',
  recall: 'recalls',
  recalls: 'recalls',
  'data breach': 'breaches',
  'data breaches': 'breaches',
};

const TAG_FROM_CATEGORY = {
  class: 'Class Action',
  torts: 'Mass Tort',
  recalls: 'Product Recall',
  breaches: 'Data Breach',
};

const CATEGORY_KEYS = ['all', 'class', 'torts', 'recalls', 'breaches'];
const CLOSING_SOON_DAYS = 30;
const WEEK_DAYS = 7;
const PAYOUT_THRESHOLD = 100;
const HOME_LIST_LIMIT = 3;

function categoryKey(name, slug) {
  if (slug && CATEGORY_KEYS.includes(slug) && slug !== 'all') return slug;
  return CATEGORY_FROM_NAME[String(name || '').trim().toLowerCase()] || 'class';
}

function daysLeft(deadline) {
  if (!deadline) return 999;
  const ms = new Date(deadline).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

function formatDay(value) {
  if (!value) return 'No deadline';
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function claimCode(id) {
  return `CP-${String(id).replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

function payoutValue(claim) {
  const fromContent = claim.content && claim.content.payoutValue;
  if (typeof fromContent === 'number') return fromContent;
  const parsed = Number(String(claim.payout_amount || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function presentClaim(claim, category) {
  const categoryName = category ? category.name : 'Class Action';
  const key = categoryKey(categoryName, category && category.slug);
  const payout = claim.payout_amount || 'Varies';
  const deadline = formatDay(claim.deadline);
  const left = daysLeft(claim.deadline);
  const content = claim.content || {};
  const needsProof = Boolean(
    content.needsProof != null ? content.needsProof : claim.eligibility_required,
  );
  const filingMinutes =
    typeof content.filingMinutes === 'number'
      ? content.filingMinutes
      : needsProof
        ? 5
        : 3;
  const qualifyPoints = Array.isArray(claim.qualify_points) ? claim.qualify_points : [];
  const facts = content.facts || {
    company: claim.provider_name,
    payout,
    deadline,
    daysLeft: left,
    filed: 'Not filed',
    claimCode: claimCode(claim.slug || claim.id),
    about: claim.summary || claim.description,
    aboutMore: claim.external_url
      ? `Official details: ${claim.external_url}`
      : 'Payouts depend on eligibility and the settlement administrator’s review.',
    description: claim.description,
    qualify: qualifyPoints.length
      ? qualifyPoints
      : [`You may be included in the ${TAG_FROM_CATEGORY[key].toLowerCase()} described above.`],
  };
  const logoKey = claim.logo_key || claim.slug || claim.id;

  return {
    id: claim.slug || claim.id,
    uuid: claim.id,
    title: claim.title,
    payout,
    payoutValue: payoutValue(claim),
    deadline,
    daysLeft: left,
    category: key,
    tag: claim.listing_type || TAG_FROM_CATEGORY[key],
    logoKey,
    logoUrl: logoUrl(logoKey),
    needsProof,
    facts: {
      ...facts,
      company: claim.provider_name || facts.company,
      payout,
      deadline,
      daysLeft: left,
      about: claim.summary || facts.about,
      description: claim.description || facts.description,
      qualify: qualifyPoints.length ? qualifyPoints : facts.qualify,
    },
    filingMinutes,
  };
}

function categoryCounts(claims) {
  return CATEGORY_KEYS.map(key => ({
    key,
    count:
      key === 'all'
        ? undefined
        : claims.filter(claim => claim.category === key).length,
  }));
}

function searchClaims(claims, query) {
  const q = String(query.q || '')
    .trim()
    .toLowerCase();
  const category = query.category || 'all';
  const deadline = query.deadline || 'any';
  const proof = query.proof || 'any';
  const payout = query.payout || 'any';
  const sort = query.sort || 'newest';
  const next = claims.filter(item => {
    if (category !== 'all' && item.category !== category) return false;
    if (
      q &&
      !item.title.toLowerCase().includes(q) &&
      !String(item.facts.company || '')
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    if (deadline === '7days' && item.daysLeft > WEEK_DAYS) return false;
    if (deadline === '30days' && item.daysLeft > CLOSING_SOON_DAYS) return false;
    if (deadline === 'later' && item.daysLeft <= CLOSING_SOON_DAYS) return false;
    if (proof === 'none' && item.needsProof) return false;
    if (proof === 'required' && !item.needsProof) return false;
    if (payout === 'under100' && item.payoutValue >= PAYOUT_THRESHOLD) return false;
    if (payout === 'over100' && item.payoutValue < PAYOUT_THRESHOLD) return false;
    return true;
  });
  next.sort((a, b) => {
    if (sort === 'ending') return a.daysLeft - b.daysLeft;
    if (sort === 'payout') return b.payoutValue - a.payoutValue;
    if (sort === 'az') return a.title.localeCompare(b.title);
    return b.daysLeft - a.daysLeft;
  });
  return { items: next, categories: categoryCounts(claims) };
}

function feedClaims(claims, queryCategory) {
  const scoped =
    queryCategory && queryCategory !== 'all'
      ? claims.filter(item => item.category === queryCategory)
      : claims;
  const matches = [...scoped]
    .filter(item => !item.needsProof)
    .sort((a, b) => b.payoutValue - a.payoutValue)
    .slice(0, HOME_LIST_LIMIT);
  const closingSoon = [...scoped]
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, HOME_LIST_LIMIT);
  return {
    matches,
    closingSoon,
    categories: categoryCounts(claims),
  };
}

function trackerStatus(status) {
  if (status === 'PAID' || status === 'COMPLETED') {
    return { status: 'paid', badge: 'Paid', done: 4, current: null };
  }
  if (status === 'REJECTED') {
    return { status: 'denied', badge: 'Denied', done: 1, current: null };
  }
  if (status === 'UNDER_REVIEW' || status === 'APPROVED' || status === 'PROCESSING') {
    return { status: 'review', badge: status === 'PROCESSING' ? 'Processing' : 'Under Review', done: status === 'PROCESSING' ? 3 : 1, current: status === 'PROCESSING' ? 3 : 1 };
  }
  return { status: 'filed', badge: 'Filed', done: 1, current: null };
}

function presentTracked(row) {
  const mapped = trackerStatus(row.status);
  const trackedLogoKey = row.logo_key || row.claim_slug || row.claim_id;
  return {
    id: row.id,
    claimId: row.claim_slug || row.claim_id,
    logoKey: trackedLogoKey,
    logoUrl: logoUrl(trackedLogoKey),
    title: row.title,
    filed: formatDay(row.submitted_at),
    payout: row.payout_amount || 'Varies',
    status: mapped.status,
    badge: mapped.badge,
    done: mapped.done,
    current: mapped.current,
    caseNo: row.reference_number || undefined,
    claimCode: row.reference_number || claimCode(row.claim_slug || row.claim_id),
    paymentMethod: 'Check',
  };
}

function trackerStats(claims) {
  const totalValue = claims.reduce((sum, item) => {
    const value = Number(String(item.payout).replace(/[^0-9.]/g, ''));
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);
  return {
    total: totalValue.toLocaleString('en-US', { style: 'currency', currency: 'USD' }),
    count: claims.length,
    filed: claims.filter(item => item.status === 'filed').length,
    review: claims.filter(item => item.status === 'review').length,
    approved: claims.filter(
      item =>
        item.status !== 'paid' &&
        item.status !== 'denied' &&
        item.done >= 3,
    ).length,
    completed: claims.filter(item => item.status === 'paid').length,
  };
}

function presentTimeline(claim, history) {
  const isPaid = claim.status === 'paid';
  const steps = [
    { title: 'Claim Filed', body: 'Your claim was successfully filed.', date: claim.filed, time: '' },
    { title: 'Claim Mailed', body: 'Your claim form was mailed.', date: 'Pending', time: '' },
    { title: 'Claim Under Review', body: 'Your claim is currently being reviewed.', date: 'Pending', time: '' },
    { title: 'Claim Approved', body: isPaid ? 'Your claim was approved.' : 'Pending', date: isPaid ? claim.filed : 'Pending', time: '' },
    { title: 'Payment Sent', body: isPaid ? 'Your payment was sent.' : 'Pending', date: isPaid ? claim.filed : 'Pending', time: '' },
  ];
  if (history && history.length) {
    history.forEach((row, index) => {
      if (!steps[index]) return;
      const date = new Date(row.created_at);
      steps[index] = {
        ...steps[index],
        date: date.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        time: date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        body: row.notes || steps[index].body,
      };
    });
  }
  return steps.map((step, index) => {
    let state = 'todo';
    if (isPaid || index < claim.done) state = 'done';
    else if (
      claim.current === index ||
      (claim.status === 'review' && index === 2)
    ) {
      state = 'current';
    }
    return {
      ...step,
      state,
      date: state === 'todo' ? 'Pending' : step.date,
      body: state === 'todo' && index > 2 ? 'Pending' : step.body,
    };
  });
}

function noticesFromPrefs(prefs) {
  return {
    claimUpdates: prefs ? prefs.claim_updates_email !== false && prefs.claim_updates !== false : true,
    payments: prefs ? prefs.payments_email !== false : true,
    opportunities: prefs ? prefs.opportunities_email !== false : true,
    reminders: prefs ? prefs.reminders_email !== false && prefs.deadline_reminders !== false : true,
    pushClaims: prefs ? prefs.push_claims !== false : true,
    pushPayments: prefs ? prefs.push_payments !== false : true,
    pushOpps: prefs ? prefs.push_opportunities !== false : true,
    pushTips: prefs ? prefs.push_tips !== false : true,
  };
}

function formatDob(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function emptyForm(name, email) {
  return {
    name: name || '',
    dob: '',
    gender: '',
    ageRange: '',
    phone: '',
    email: email || '',
    street: '',
    apt: '',
    city: '',
    stateName: '',
    zip: '',
    marital: '',
    children: 'Prefer not to say',
    childCount: '',
    bands: [],
    income: '',
    home: '',
  };
}

function presentProfile({ user, profile, address, prefs }) {
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const form = {
    ...emptyForm(name, user.is_guest ? '' : user.email),
    name: name || '',
    dob: formatDob(profile && profile.date_of_birth),
    gender: (profile && profile.gender) || '',
    ageRange: (profile && profile.age_range) || '',
    phone: user.phone_number || '',
    email: user.is_guest ? '' : user.email,
    street: (address && address.address_line1) || '',
    apt: (address && address.address_line2) || '',
    city: (address && address.city) || '',
    stateName: (address && address.state) || '',
    zip: (address && address.postal_code) || '',
    marital: (profile && profile.marital_status) || '',
    children: (profile && profile.children) || 'Prefer not to say',
    childCount: (profile && profile.child_count) || '',
    bands: (profile && profile.child_bands) || [],
    income: (profile && profile.income) || '',
    home: (profile && profile.home_status) || '',
  };
  return {
    form,
    notices: noticesFromPrefs(prefs),
    plan: (profile && profile.plan_id) || 'monthly',
    faceId: Boolean(profile && profile.face_id),
  };
}

function presentPlan(row) {
  const plan = {
    id: row.id,
    title: row.title,
    price: row.price_label,
    badge: row.badge,
    tone: row.tone,
  };
  if (row.save_label) plan.save = row.save_label;
  return plan;
}

function presentQuestion(row) {
  const options = row.options && !Array.isArray(row.options) ? row.options : {};
  return {
    id: row.id,
    text: row.question_text,
    before: options.before || row.question_text,
    highlight: options.highlight || '',
    after: options.after || '',
    displayOrder: row.display_order,
  };
}

function formatChatTime(value) {
  return new Date(value).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function presentMessage(row) {
  return {
    id: row.id,
    from: row.sender,
    text: row.body,
    time: formatChatTime(row.created_at),
  };
}

function sessionFromUser(user) {
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  if (user.is_guest || user.auth_provider === 'guest') {
    return { provider: 'guest', userId: user.id };
  }
  return {
    provider: user.auth_provider === 'apple' || user.auth_provider === 'google' ? user.auth_provider : 'email',
    userId: user.id,
    email: user.email,
    name: name || undefined,
  };
}

module.exports = {
  presentClaim,
  categoryCounts,
  searchClaims,
  feedClaims,
  presentTracked,
  trackerStats,
  presentTimeline,
  presentProfile,
  presentPlan,
  presentQuestion,
  presentMessage,
  sessionFromUser,
  emptyForm,
  noticesFromPrefs,
  daysLeft,
};
