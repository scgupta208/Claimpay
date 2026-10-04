const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const { authenticate } = require('../middlewares/auth');

/**
 * @swagger
 * tags:
 *   name: Devices & Notifications
 *   description: Push token registration, in-app notifications, and preferences
 */

/**
 * @swagger
 * /devices:
 *   post:
 *     summary: Register push notification device token
 *     tags: [Devices & Notifications]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [device_token, platform]
 *             properties:
 *               device_token: { type: string }
 *               platform: { type: string, enum: [IOS, ANDROID, WEB] }
 *               app_version: { type: string }
 *     responses:
 *       201:
 *         description: Device registered
 */
router.post('/devices', authenticate, notificationController.registerDevice);

/**
 * @swagger
 * /devices/{token}:
 *   delete:
 *     summary: Remove push notification device token
 *     tags: [Devices & Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: token
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Token removed
 */
router.delete('/devices/:token', authenticate, notificationController.removeDevice);

/**
 * @swagger
 * /notifications:
 *   get:
 *     summary: List user notifications
 *     tags: [Devices & Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Notifications array
 */
router.get('/notifications', authenticate, notificationController.listNotifications);

/**
 * @swagger
 * /notifications/{id}/read:
 *   patch:
 *     summary: Mark notification as read
 *     tags: [Devices & Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Marked as read
 */
router.patch('/notifications/:id/read', authenticate, notificationController.markRead);

/**
 * @swagger
 * /notifications/preferences:
 *   get:
 *     summary: Get notification preferences
 *     tags: [Devices & Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Notification preferences
 *   patch:
 *     summary: Update notification preferences
 *     tags: [Devices & Notifications]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               push_enabled: { type: boolean }
 *               email_enabled: { type: boolean }
 *               claim_updates: { type: boolean }
 *               deadline_reminders: { type: boolean }
 *               marketing_enabled: { type: boolean }
 *     responses:
 *       200:
 *         description: Preferences updated
 */
router.get('/notifications/preferences', authenticate, notificationController.getPreferences);
router.patch('/notifications/preferences', authenticate, notificationController.updatePreferences);

module.exports = router;
