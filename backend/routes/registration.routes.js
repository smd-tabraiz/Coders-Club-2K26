const express = require('express');
const router = express.Router();

const {
  registerForEvent,
  getMyRegistrations,
  getAllRegistrations,
  exportRegistrations,
  allocateEventVenues,
  updateRegistrationVenue,
  downloadVenueSheets,
  sendVenueDetails,
  bulkUpdateAttendance,
  updateRegistrationStatus,
  checkIn,
  submitFeedback,
  cancelRegistration,
} = require('../controllers/registrationController');

const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');

// All registration routes require authentication
router.use(protect);

// ─── Student Routes ──────────────────────────────────────────────
// Register for an event
router.post('/', registerForEvent);

// Get the logged-in student's own registrations
router.get('/my', getMyRegistrations);

// Submit feedback for a completed event
router.post('/:id/feedback', submitFeedback);

// Cancel/withdraw a registration
router.delete('/:id', cancelRegistration);

// ─── Admin / SuperAdmin Routes ───────────────────────────────────
// Get ALL registrations (for admin dashboard)
router.get('/', authorize('superadmin', 'admin', 'member'), getAllRegistrations);

// Export ALL matching registrations as CSV (admin/superadmin/member)
router.get('/export', authorize('superadmin', 'admin', 'member'), exportRegistrations);

// Venue allocation & printable multi-sheet Excel export
router.post('/event/:eventId/allocate-venues', authorize('superadmin', 'admin'), allocateEventVenues);
router.get('/event/:eventId/venue-sheets', authorize('superadmin', 'admin', 'member'), downloadVenueSheets);
router.post('/event/:eventId/send-venue-details', authorize('superadmin', 'admin'), sendVenueDetails);
router.patch('/:id/venue', authorize('superadmin', 'admin'), updateRegistrationVenue);

// Bulk & single attendance marking
router.patch('/bulk-attendance', authorize('superadmin', 'admin'), bulkUpdateAttendance);
router.patch('/:id/status', authorize('superadmin', 'admin'), updateRegistrationStatus);

// Check in a participant by ticket ID or Roll No
router.post('/checkin', authorize('superadmin', 'admin'), checkIn);

module.exports = router;
