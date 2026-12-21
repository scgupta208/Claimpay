const express = require('express');
const router = express.Router();

const authRoutes = require('./authRoutes');
const claimsRoutes = require('./claimsRoutes');
const myClaimsRoutes = require('./myClaimsRoutes');
const savedInfoRoutes = require('./savedInfoRoutes');
const subscriptionRoutes = require('./subscriptionRoutes');
const notificationRoutes = require('./notificationRoutes');
const adminRoutes = require('./adminRoutes');
const appRoutes = require('./appRoutes');

router.use('/auth', authRoutes);
router.use('/users', authRoutes); // user profile endpoints
router.use('/users/saved-info', savedInfoRoutes);
router.use('/claims', claimsRoutes);
router.use('/my-claims', myClaimsRoutes);
router.use('/subscriptions', subscriptionRoutes);
router.use('/', notificationRoutes);
router.use('/admin', adminRoutes);
router.use('/app', appRoutes);

module.exports = router;
