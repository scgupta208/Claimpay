const express = require('express');
const router = express.Router();
const appController = require('../controllers/appController');
const { authenticate, optionalAuthenticate } = require('../middlewares/auth');

router.post('/guest', appController.guest);
router.post('/social', appController.social);
router.get('/session', authenticate, appController.session);

router.get('/claims', appController.listClaims);
router.get('/claims/feed', optionalAuthenticate, appController.feed);
router.get('/claims/search', appController.search);
router.get('/claims/:claimId/questions', appController.questions);

router.get('/plans', appController.plans);

router.get('/profile', authenticate, appController.getProfile);
router.patch('/profile', authenticate, appController.updateProfile);
router.patch('/profile/notice', authenticate, appController.setNotice);
router.patch('/profile/plan', authenticate, appController.setPlan);
router.patch('/profile/face-id', authenticate, appController.setFaceId);

router.get('/onboarding', authenticate, appController.getOnboarding);
router.patch('/onboarding/receipt', authenticate, appController.setReceipt);
router.patch('/onboarding/goal', authenticate, appController.setGoal);
router.post('/onboarding/brands', authenticate, appController.toggleBrand);
router.post('/onboarding/complete', authenticate, appController.completeOnboarding);
router.post('/onboarding/unlock', authenticate, appController.unlockAssist);

router.get('/tracker', authenticate, appController.getTracker);
router.post('/tracker/save', authenticate, appController.saveTracker);
router.post('/tracker/track', authenticate, appController.trackClaim);
router.post('/tracker/:id/paid', authenticate, appController.markPaid);
router.post('/tracker/:id/denied', authenticate, appController.markDenied);
router.delete('/tracker/:id', authenticate, appController.removeTracked);

router.get('/inbox', authenticate, appController.getInbox);
router.post('/inbox/read', authenticate, appController.markInboxRead);
router.get('/push', authenticate, appController.listPendingPush);
router.post('/push/delivered', authenticate, appController.markPushDelivered);

router.get('/messages', authenticate, appController.listChat);
router.post('/messages', authenticate, appController.sendChat);
router.delete('/messages/:id', authenticate, appController.deleteChat);

router.get('/records', authenticate, appController.getRecords);
router.put('/records/eligibility', authenticate, appController.saveEligibility);
router.put('/records/password', authenticate, appController.updatePassword);
router.delete('/account', authenticate, appController.deleteAccount);

module.exports = router;
