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

module.exports = router;
