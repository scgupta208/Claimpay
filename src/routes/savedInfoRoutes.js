const express = require('express');
const router = express.Router();
const savedInfoController = require('../controllers/savedInfoController');
const { authenticate } = require('../middlewares/auth');

/**
 * @swagger
 * tags:
 *   name: Saved Info
 *   description: Manage reusable profile information and addresses for claim auto-fill
 */

/**
 * @swagger
 * /users/saved-info:
 *   get:
 *     summary: Get reusable saved information (profile & addresses)
 *     tags: [Saved Info]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Saved info payload
 */
router.get('/', authenticate, savedInfoController.getSavedInfo);

/**
 * @swagger
 * /users/saved-info/addresses:
 *   get:
 *     summary: List user addresses
 *     tags: [Saved Info]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Array of addresses
 *   post:
 *     summary: Add new address
 *     tags: [Saved Info]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Address'
 *     responses:
 *       201:
 *         description: Address created
 */
router.get('/addresses', authenticate, savedInfoController.listAddresses);
router.post('/addresses', authenticate, savedInfoController.addAddress);

/**
 * @swagger
 * /users/saved-info/addresses/{id}:
 *   delete:
 *     summary: Delete address
 *     tags: [Saved Info]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Address deleted
 */
router.delete('/addresses/:id', authenticate, savedInfoController.deleteAddress);

module.exports = router;
