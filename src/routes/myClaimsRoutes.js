const express = require('express');
const router = express.Router();
const myClaimsController = require('../controllers/myClaimsController');
const { authenticate } = require('../middlewares/auth');

/**
 * @swagger
 * tags:
 *   name: Tracked Claims
 *   description: Manage and track personal claim submissions
 */

/**
 * @swagger
 * /my-claims:
 *   get:
 *     summary: List user's tracked claims
 *     tags: [Tracked Claims]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tracked claims array
 *   post:
 *     summary: Start tracking a claim
 *     tags: [Tracked Claims]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [claim_id]
 *             properties:
 *               claim_id: { type: string, format: uuid }
 *               reference_number: { type: string, description: Official confirmation number }
 *               notes: { type: string }
 *               status: { type: string, enum: [READY_TO_FILE, FILED], default: FILED, description: READY_TO_FILE after a successful autofill }
 *               filed_at: { type: string, format: date-time, description: Date the user actually filed }
 *     responses:
 *       201:
 *         description: Tracked claim created
 */
router.get('/', authenticate, myClaimsController.listUserClaims);
router.post('/', authenticate, myClaimsController.trackClaim);

/**
 * @swagger
 * /my-claims/{id}:
 *   get:
 *     summary: Get tracked claim detail
 *     tags: [Tracked Claims]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Tracked claim details
 *   patch:
 *     summary: Update allowed tracked claim data
 *     tags: [Tracked Claims]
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
 *               reference_number: { type: string }
 *               notes: { type: string }
 *     responses:
 *       200:
 *         description: Tracked claim updated
 *   delete:
 *     summary: Stop tracking claim
 *     tags: [Tracked Claims]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Claim tracking removed
 */
router.get('/:id', authenticate, myClaimsController.getUserClaimById);
router.patch('/:id', authenticate, myClaimsController.updateUserClaim);
router.delete('/:id', authenticate, myClaimsController.deleteUserClaim);

/**
 * @swagger
 * /my-claims/{id}/status-history:
 *   get:
 *     summary: Get claim status timeline
 *     tags: [Tracked Claims]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Status transition timeline
 */
router.get('/:id/status-history', authenticate, myClaimsController.getStatusHistory);

/**
 * @swagger
 * /my-claims/{id}/mark-filed:
 *   post:
 *     summary: Confirm the claim was filed (moves Ready to File → Filed)
 *     tags: [Tracked Claims]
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
 *               filed_at: { type: string, format: date-time }
 *               reference_number: { type: string }
 *     responses:
 *       200:
 *         description: Claim marked as filed
 */
router.post('/:id/mark-filed', authenticate, myClaimsController.markFiled);

/**
 * @swagger
 * /my-claims/{id}/mark-paid:
 *   post:
 *     summary: Report the payment received for a claim
 *     tags: [Tracked Claims]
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
 *             required: [amount]
 *             properties:
 *               amount: { type: number, example: 42.5 }
 *     responses:
 *       200:
 *         description: Payment recorded and claim moved to Paid
 */
router.post('/:id/mark-paid', authenticate, myClaimsController.markPaid);

module.exports = router;
