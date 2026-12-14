const express = require('express');
const router = express.Router();
const {
  getNotifications,
  getSentBroadcasts,
  streamNotifications,
  markAsRead,
  markAllAsRead,
  createNotification,
  updateBroadcast,
  deleteBroadcast,
  deleteNotification,
} = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');

router.use(protect);

router.get('/', getNotifications);
router.get('/sent', authorize('admin', 'superadmin'), getSentBroadcasts);
router.get('/stream', streamNotifications);
router.put('/mark-all-read', markAllAsRead);
router.patch('/mark-all-read', markAllAsRead);
router.put('/broadcast/:broadcastId', authorize('admin', 'superadmin'), updateBroadcast);
router.delete('/broadcast/:broadcastId', authorize('admin', 'superadmin'), deleteBroadcast);
router.put('/:id/read', markAsRead);
router.patch('/:id/read', markAsRead);
router.post('/', authorize('admin', 'superadmin'), createNotification);
router.delete('/:id', deleteNotification);

module.exports = router;
