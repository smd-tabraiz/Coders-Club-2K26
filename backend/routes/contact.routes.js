const express = require('express');
const router = express.Router();
const {
  submitContact,
  getMessages,
  getMyMessages,
  updateMessage,
  deleteMessage,
} = require('../controllers/contactController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');
const { validateContact } = require('../middleware/validate');

router.post('/', validateContact, submitContact);
router.get('/my', protect, getMyMessages);
router.get('/messages', protect, authorize('admin', 'superadmin'), getMessages);
router.patch('/messages/:id', protect, authorize('admin', 'superadmin'), updateMessage);
router.delete('/messages/:id', protect, authorize('admin', 'superadmin'), deleteMessage);

module.exports = router;
