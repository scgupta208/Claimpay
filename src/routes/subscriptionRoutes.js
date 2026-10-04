const express = require('express');
const router = express.Router();
const subscriptionController = require('../controllers/subscriptionController');
const { authenticate } = require('../middlewares/auth');

/**
 * @swagger
 * tags:
 *   name: Subscriptions
 *   description: In-app purchase verification, entitlements, and webhooks
 */

/**
 * @swagger
 * /subscriptions/me:
 *   get:
 *     summary: Get current subscription status and entitlements
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Active subscription data or null
 */
router.get('/me', authenticate, subscriptionController.getMySubscription);

/**
 * @swagger
 * /subscriptions/apple/verify:
 *   post:
 *     summary: Verify Apple in-app purchase / receipt
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [receipt_data]
 *             properties:
 *               receipt_data: { type: string }
 *               product_id: { type: string }
 *               transaction_id: { type: string }
 *     responses:
 *       200:
 *         description: Verification response
 */
router.post('/apple/verify', authenticate, subscriptionController.verifyAppleReceipt);

/**
 * @swagger
 * /subscriptions/google/verify:
 *   post:
 *     summary: Verify Google Play in-app purchase
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [purchase_token]
 *             properties:
 *               purchase_token: { type: string }
 *               product_id: { type: string }
 *     responses:
 *       200:
 *         description: Verification response
 */
router.post('/google/verify', authenticate, subscriptionController.verifyGooglePurchase);

/**
 * @swagger
 * /subscriptions/webhooks:
 *   post:
 *     summary: Store/server-to-server webhook events
 *     tags: [Subscriptions]
 *     responses:
 *       200:
 *         description: Webhook acknowledged
 */
router.post('/webhooks', subscriptionController.handleWebhook);

module.exports = router;
