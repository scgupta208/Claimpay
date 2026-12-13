const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate, authorize } = require('../middlewares/auth');

/**
 * @swagger
 * tags:
 *   name: Admin Management
 *   description: Administrative dashboard, claim moderation, and audit logs
 */

/**
 * @swagger
 * /admin/dashboard:
 *   get:
 *     summary: Get dashboard summary metrics
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Summary metrics
 */
router.get('/dashboard', authenticate, authorize('ADMIN', 'SUPER_ADMIN'), adminController.getDashboard);

/**
 * @swagger
 * /admin/claims:
 *   post:
 *     summary: Create a new claim / settlement
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Claim'
 *     responses:
 *       201:
 *         description: Claim created
 */
router.post('/claims', authenticate, authorize('ADMIN', 'SUPER_ADMIN'), adminController.createClaim);

/**
 * @swagger
 * /admin/claims/{id}/status:
 *   patch:
 *     summary: Activate, deactivate, or archive claim
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status: { type: string, enum: [PUBLISHED, ARCHIVED, DRAFT] }
 *     responses:
 *       200:
 *         description: Status updated
 */
router.patch('/claims/:id/status', authenticate, authorize('ADMIN', 'SUPER_ADMIN'), adminController.updateClaimStatus);

/**
 * @swagger
 * /admin/my-claims/{id}/status:
 *   patch:
 *     summary: Change user tracked claim status
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [FILED, UNDER_REVIEW, APPROVED, PAID, REJECTED, COMPLETED] }
 *               notes: { type: string }
 *     responses:
 *       200:
 *         description: Status updated
 */
router.patch('/my-claims/:id/status', authenticate, authorize('ADMIN', 'SUPER_ADMIN'), adminController.updateUserClaimStatus);

/**
 * @swagger
 * /admin/audit-logs:
 *   get:
 *     summary: View administrative audit logs
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of audit records
 */
router.get('/audit-logs', authenticate, authorize('ADMIN', 'SUPER_ADMIN'), adminController.getAuditLogs);

const adminOnly = [authenticate, authorize('ADMIN', 'SUPER_ADMIN')];

/**
 * @swagger
 * /admin/claims:
 *   get:
 *     summary: List all claims (any status) with tracked and question counts
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PUBLISHED, ARCHIVED, DRAFT] }
 *       - in: query
 *         name: category
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: List of claims
 */
router.get('/claims', ...adminOnly, adminController.listAllClaims);

/**
 * @swagger
 * /admin/claims/{id}:
 *   patch:
 *     summary: Edit claim / settlement details
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Claim'
 *     responses:
 *       200:
 *         description: Claim updated
 */
router.patch('/claims/:id', ...adminOnly, adminController.updateClaim);

/**
 * @swagger
 * /admin/claims/{id}:
 *   get:
 *     summary: Settlement with what is still missing before publishing and its last update
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Settlement
 */
router.get('/claims/:id', ...adminOnly, adminController.getClaim);

/**
 * @swagger
 * /admin/claims/{id}/checked:
 *   post:
 *     summary: Record that staff checked for news on this settlement (sends nothing)
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Check recorded
 */
router.post('/claims/:id/checked', ...adminOnly, adminController.markClaimChecked);

/**
 * @swagger
 * /admin/claims/{id}/questions:
 *   get:
 *     summary: List eligibility questions for a claim (including inactive)
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: List of questions
 *   post:
 *     summary: Add an eligibility question to a claim
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [question_text, question_type]
 *             properties:
 *               question_text: { type: string }
 *               question_type: { type: string, enum: [YES_NO, SINGLE_CHOICE, MULTI_CHOICE, TEXT, DATE] }
 *               options: { type: array, items: { type: string } }
 *               display_order: { type: integer }
 *               is_required: { type: boolean }
 *     responses:
 *       201:
 *         description: Question created
 */
router.get('/claims/:id/questions', ...adminOnly, adminController.listQuestions);
router.post('/claims/:id/questions', ...adminOnly, adminController.createQuestion);

/**
 * @swagger
 * /admin/questions/{questionId}:
 *   patch:
 *     summary: Update an eligibility question
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Question updated
 *   delete:
 *     summary: Delete an eligibility question
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Question deleted
 */
router.patch('/questions/:questionId', ...adminOnly, adminController.updateQuestion);
router.delete('/questions/:questionId', ...adminOnly, adminController.deleteQuestion);

/**
 * @swagger
 * /admin/claims/{id}/rules:
 *   get:
 *     summary: List eligibility rules for a claim
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: List of rules
 *   post:
 *     summary: Add an eligibility rule to a claim
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [rule_name, result]
 *             properties:
 *               rule_name: { type: string }
 *               definition: { type: object }
 *               result: { type: string, enum: [ELIGIBLE, INELIGIBLE, REVIEW_NEEDED] }
 *               priority: { type: integer }
 *     responses:
 *       201:
 *         description: Rule created
 */
router.get('/claims/:id/rules', ...adminOnly, adminController.listRules);
router.post('/claims/:id/rules', ...adminOnly, adminController.createRule);

/**
 * @swagger
 * /admin/rules/{ruleId}:
 *   patch:
 *     summary: Update an eligibility rule
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ruleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Rule updated
 *   delete:
 *     summary: Delete an eligibility rule
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ruleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Rule deleted
 */
router.patch('/rules/:ruleId', ...adminOnly, adminController.updateRule);
router.delete('/rules/:ruleId', ...adminOnly, adminController.deleteRule);

/**
 * @swagger
 * /admin/categories:
 *   get:
 *     summary: List all categories (including inactive) with claim counts
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of categories
 *   post:
 *     summary: Create a claim category
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *               description: { type: string }
 *               icon_url: { type: string }
 *     responses:
 *       201:
 *         description: Category created
 */
router.get('/categories', ...adminOnly, adminController.listAllCategories);
router.post('/categories', ...adminOnly, adminController.createCategory);

/**
 * @swagger
 * /admin/categories/{id}:
 *   patch:
 *     summary: Update or activate/deactivate a category
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Category updated
 */
router.patch('/categories/:id', ...adminOnly, adminController.updateCategory);

/**
 * @swagger
 * /admin/my-claims:
 *   get:
 *     summary: List all users' tracked claims
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [READY_TO_FILE, FILED, UNDER_REVIEW, PROCESSING, PAID] }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: List of tracked claims
 */
router.get('/my-claims', ...adminOnly, adminController.listUserClaims);

/**
 * @swagger
 * /admin/my-claims/{id}/notes:
 *   get:
 *     summary: Private staff notes on a tracked claim
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Notes, newest first
 *   post:
 *     summary: Save a private note without changing the status
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [body]
 *             properties:
 *               body: { type: string }
 *     responses:
 *       201:
 *         description: Note saved
 */
router.get('/my-claims/:id/notes', ...adminOnly, adminController.listUserClaimNotes);
router.post('/my-claims/:id/notes', ...adminOnly, adminController.addUserClaimNote);

/**
 * @swagger
 * /admin/my-claims/{id}/status-history:
 *   get:
 *     summary: Status history for any tracked claim
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Status history
 */
router.get('/my-claims/:id/status-history', ...adminOnly, adminController.getUserClaimHistory);

/**
 * @swagger
 * /admin/users:
 *   get:
 *     summary: List users
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: role
 *         schema: { type: string, enum: [USER, ADMIN, SUPER_ADMIN] }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: List of users
 */
router.get('/users', ...adminOnly, adminController.listUsers);

/**
 * @swagger
 * /admin/users/{id}:
 *   patch:
 *     summary: Activate/deactivate a user or change role (role change is SUPER_ADMIN only)
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               is_active: { type: boolean }
 *               role: { type: string, enum: [USER, ADMIN, SUPER_ADMIN] }
 *     responses:
 *       200:
 *         description: User updated
 */
router.patch('/users/:id', ...adminOnly, adminController.updateUser);

/**
 * @swagger
 * /admin/users/{id}:
 *   get:
 *     summary: Customer record with address, plan, devices and tracked claims
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Customer record
 */
router.get('/users/:id', ...adminOnly, adminController.getUser);

/**
 * @swagger
 * /admin/notifications:
 *   get:
 *     summary: Sent notifications, newest first
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: claim_id
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Sent notifications and which delivery providers are connected
 *   post:
 *     summary: Send a notification to an audience
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, message, audience, channels]
 *             properties:
 *               title: { type: string }
 *               message: { type: string }
 *               audience: { type: string, enum: [ALL, SETTLEMENT, CUSTOM] }
 *               claim_id: { type: string, format: uuid }
 *               stages: { type: array, items: { type: string, enum: [READY_TO_FILE, FILED, UNDER_REVIEW, PROCESSING, PAID] } }
 *               channels: { type: array, items: { type: string, enum: [IN_APP, PUSH, EMAIL] } }
 *     responses:
 *       201:
 *         description: Sent
 */
router.get('/notifications', ...adminOnly, adminController.listBroadcasts);
router.post('/notifications', ...adminOnly, adminController.sendBroadcast);

/**
 * @swagger
 * /admin/notifications/audience:
 *   get:
 *     summary: How many customers an audience would reach
 *     tags: [Admin Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: audience
 *         required: true
 *         schema: { type: string, enum: [ALL, SETTLEMENT, CUSTOM] }
 *       - in: query
 *         name: claim_id
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: stages
 *         description: Comma-separated tracking stages
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Recipient count
 */
router.get('/notifications/audience', ...adminOnly, adminController.previewAudience);

module.exports = router;
