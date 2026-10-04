const express = require('express');
const router = express.Router();
const claimsController = require('../controllers/claimsController');
const { authenticate } = require('../middlewares/auth');

/**
 * @swagger
 * tags:
 *   name: Claims & Eligibility
 *   description: Browse settlements, query details, and evaluate eligibility
 */

/**
 * @swagger
 * /claims:
 *   get:
 *     summary: List claims with pagination and filtering
 *     tags: [Claims & Eligibility]
 *     parameters:
 *       - in: query
 *         name: category
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: List of claims
 */
router.get('/', claimsController.listClaims);

/**
 * @swagger
 * /claims/categories:
 *   get:
 *     summary: List active claim categories
 *     tags: [Claims & Eligibility]
 *     responses:
 *       200:
 *         description: Active categories
 */
router.get('/categories', claimsController.listCategories);

/**
 * @swagger
 * /claims/{id}:
 *   get:
 *     summary: Get claim detail
 *     tags: [Claims & Eligibility]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Claim detail
 */
router.get('/:id', claimsController.getClaimById);

/**
 * @swagger
 * /claims/{claimId}/eligibility/questions:
 *   get:
 *     summary: Get eligibility questions for a claim
 *     tags: [Claims & Eligibility]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: claimId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: List of questions
 */
router.get('/:claimId/eligibility/questions', authenticate, claimsController.getEligibilityQuestions);

/**
 * @swagger
 * /claims/{claimId}/eligibility/evaluate:
 *   post:
 *     summary: Submit answers and evaluate eligibility
 *     tags: [Claims & Eligibility]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: claimId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/EligibilityEvaluationRequest'
 *     responses:
 *       200:
 *         description: Evaluation result
 */
router.post('/:claimId/eligibility/evaluate', authenticate, claimsController.evaluateEligibility);

module.exports = router;
