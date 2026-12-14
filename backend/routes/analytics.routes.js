const express = require('express');
const router = express.Router();
const {
  getPublicStats,
  getOverviewStats,
  getMemberGrowth,
  getEventStats,
  getRevenueStats,
} = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');

router.get('/public-stats', getPublicStats);

router.use(protect);
router.use(authorize('admin', 'superadmin', 'member'));

router.get('/', getOverviewStats);
router.get('/overview', getOverviewStats);
router.get('/member-growth', getMemberGrowth);
router.get('/events', getEventStats);
router.get('/revenue', getRevenueStats);

module.exports = router;
