const express = require('express');
const router = express.Router();

const {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventAnalytics,
  downloadParticipantsTemplate,
  downloadEventParticipantsExcel,
  syncEventParticipantsExcel,
} = require('../controllers/eventController');

const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');
const { validateEvent } = require('../middleware/validate');
const { uploadEventWithExcel } = require('../middleware/upload');

// ─── Admin Excel Template & Sync Endpoints ──────────────────────
router.get(
  '/participants-template',
  protect,
  authorize('admin', 'superadmin'),
  downloadParticipantsTemplate
);

// ─── Public Routes (no login required) ──────────────────────────
router.get('/', getEvents);
router.get('/:id', getEventById);

// ─── Protected Admin / SuperAdmin Event Routes ──────────────────
const eventMediaUpload = uploadEventWithExcel.fields([
  { name: 'banner', maxCount: 1 },
  { name: 'posters', maxCount: 5 },
  { name: 'participantsExcel', maxCount: 1 },
]);

router.post(
  '/',
  protect,
  authorize('admin', 'superadmin'),
  eventMediaUpload,
  validateEvent,
  createEvent
);

router.put(
  '/:id',
  protect,
  authorize('admin', 'superadmin'),
  eventMediaUpload,
  updateEvent
);

router.post(
  '/:id/sync-excel',
  protect,
  authorize('admin', 'superadmin'),
  uploadEventWithExcel.single('participantsExcel'),
  syncEventParticipantsExcel
);

router.get(
  '/:id/participants-excel',
  protect,
  authorize('admin', 'superadmin', 'member'),
  downloadEventParticipantsExcel
);

router.delete(
  '/:id',
  protect,
  authorize('admin', 'superadmin'),
  deleteEvent
);

router.get(
  '/:id/analytics',
  protect,
  authorize('admin', 'superadmin'),
  getEventAnalytics
);

module.exports = router;
