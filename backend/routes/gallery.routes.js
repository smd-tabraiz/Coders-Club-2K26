const express = require('express');
const router = express.Router();
const {
  getGallery,
  uploadMedia,
  updateMedia,
  deleteMedia,
} = require('../controllers/galleryController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');
const upload = require('../middleware/upload');

router.get('/', getGallery);

// Protected upload, edit & delete routes: Club Members, Admins, and SuperAdmin only
router.post(
  '/upload',
  protect,
  authorize('member', 'admin', 'superadmin'),
  upload.array('media', 10),
  uploadMedia
);
router.post(
  '/',
  protect,
  authorize('member', 'admin', 'superadmin'),
  upload.array('media', 10),
  uploadMedia
);
router.put(
  '/:id',
  protect,
  authorize('member', 'admin', 'superadmin'),
  upload.single('media'),
  updateMedia
);
router.delete(
  '/:id',
  protect,
  authorize('member', 'admin', 'superadmin'),
  deleteMedia
);

module.exports = router;
