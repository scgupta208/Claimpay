const db = require('../config/db');

exports.listClaims = async (req, res, next) => {
  try {
    const { category, search, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let queryText = 'SELECT * FROM claims WHERE status = $1';
    const params = ['PUBLISHED'];

    if (category) {
      params.push(category);
      queryText += ` AND category_id = $${params.length}`;
    }

    if (search) {
      params.push(`%${search}%`);
      queryText += ` AND (title ILIKE $${params.length} OR provider_name ILIKE $${params.length})`;
    }

    params.push(limit, offset);
    queryText += ` ORDER BY deadline ASC NULLS LAST LIMIT $${params.length - 1} OFFSET $${params.length}`;

    const result = await db.query(queryText, params);
    return res.success({ claims: result.rows, page: Number(page), limit: Number(limit) });
  } catch (err) {
    next(err);
  }
};

exports.getClaimById = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM claims WHERE id = $1', [req.params.id]);
    if (!result.rows.length) return res.fail('Claim not found', 404);
    return res.success(result.rows[0]);
  } catch (err) {
    next(err);
  }
};

exports.listCategories = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM claim_categories WHERE is_active = true ORDER BY name ASC');
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.getEligibilityQuestions = async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT id, question_text, question_type, options, display_order, is_required FROM eligibility_questions WHERE claim_id = $1 AND is_active = true ORDER BY display_order ASC',
      [req.params.claimId]
    );
    return res.success(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.evaluateEligibility = async (req, res, next) => {
  try {
    const { claimId } = req.params;
    const { answers } = req.body;
    const userId = req.user.id;

    if (!Array.isArray(answers)) return res.fail('Answers array required', 400);

    for (const ans of answers) {
      await db.query(
        `INSERT INTO user_eligibility_answers (user_id, claim_id, question_id, answer_value)
         VALUES ($1, $2, $3, $4)`,
        [userId, claimId, ans.questionId, JSON.stringify(ans.value)]
      );
    }

    const rules = await db.query(
      'SELECT * FROM eligibility_rules WHERE claim_id = $1 AND is_active = true ORDER BY priority ASC',
      [claimId]
    );

    let isEligible = true;
    let reason = 'Criteria satisfied.';
    if (rules.rows.length > 0) {
      const topRule = rules.rows[0];
      isEligible = topRule.result === 'ELIGIBLE';
      reason = topRule.rule_name;
    }

    const evalResult = await db.query(
      `INSERT INTO user_eligibility_results (user_id, claim_id, eligible, reason, answers_snapshot)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, eligible, reason, evaluated_at`,
      [userId, claimId, isEligible, reason, JSON.stringify(answers)]
    );

    return res.success({
      eligible: isEligible,
      reason,
      nextStep: isEligible ? 'TRACK_CLAIM' : 'EXPLORE_OTHER_CLAIMS',
      evaluation: evalResult.rows[0]
    }, 'Eligibility evaluated successfully');
  } catch (err) {
    next(err);
  }
};
