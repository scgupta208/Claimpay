// Eligibility scoring and settlement publish checks.

// Question types that can have a qualifying answer. TEXT and DATE questions
// are collected for the record but don't affect the result.
const SCORED_TYPES = ['YES_NO', 'SINGLE_CHOICE', 'MULTI_CHOICE'];
const REQUIRED_QUESTIONS = 3;

const isScored = (q) => SCORED_TYPES.includes(q.question_type);
const isConfigured = (q) => Array.isArray(q.qualifying_answers) && q.qualifying_answers.length > 0;

/** A single answer qualifies when it (or, for multi-choice, any selected option) is a qualifying answer. */
const answerQualifies = (question, value) => {
  const picked = Array.isArray(value) ? value : [value];
  return picked.some((v) => question.qualifying_answers.includes(v));
};

/**
 * Evaluates a user's answers against a settlement's active questions.
 * Returns { result: 'ELIGIBLE' | 'INELIGIBLE' | 'UNAVAILABLE', matched, total }.
 * The check is unavailable until every scored question has a qualifying answer.
 */
const evaluate = (questions, answers) => {
  const scored = questions.filter(isScored);
  if (!scored.length || !scored.every(isConfigured)) {
    return { result: 'UNAVAILABLE', matched: 0, total: scored.length };
  }
  const byQuestion = new Map(answers.map((a) => [a.questionId, a.value]));
  const matched = scored.filter((q) => byQuestion.has(q.id) && answerQualifies(q, byQuestion.get(q.id))).length;
  return { result: matched === scored.length ? 'ELIGIBLE' : 'INELIGIBLE', matched, total: scored.length };
};

/** What still has to be filled in before a settlement can be published. */
const publishBlockers = (claim, activeQuestions) => {
  const missing = [];
  if (!claim.description) missing.push('Full description');
  if (!claim.deadline) missing.push('Official filing deadline');
  if (!claim.external_url) missing.push('Official filing link');
  if (claim.eligibility_required) {
    const scored = activeQuestions.filter(isScored);
    if (scored.length < REQUIRED_QUESTIONS) missing.push('Eligibility questions');
    else if (!scored.every(isConfigured)) missing.push('Qualifying answers');
  }
  return missing;
};

module.exports = { SCORED_TYPES, REQUIRED_QUESTIONS, evaluate, publishBlockers };
