const express = require('express');
const router = express.Router();
const {
  getPublicSettings,
  getSettings,
  updateSettings,
  uploadLandingBannerImage,
  verifyEmailTransport,
  sendTestEmail,
} = require('../controllers/settingController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');
const upload = require('../middleware/upload');

router.get('/public', getPublicSettings);
router.get('/', protect, getSettings);
router.put('/', protect, authorize('admin', 'superadmin'), updateSettings);
router.post(
  '/upload-banner',
  protect,
  authorize('admin', 'superadmin'),
  upload.single('image'),
  uploadLandingBannerImage
);
router.post('/verify-email', protect, authorize('admin', 'superadmin'), verifyEmailTransport);
router.post('/test-email', protect, authorize('admin', 'superadmin'), sendTestEmail);

module.exports = router;
