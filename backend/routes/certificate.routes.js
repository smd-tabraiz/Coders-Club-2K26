const express = require('express');
const router = express.Router();
const {
  getUserCertificates,
  getAllCertificates,
  downloadCertificateFile,
  getEventAttendeesForCertificates,
  downloadAttendedMappingTemplate,
  bulkPrepareCertificates,
  sendCertificateBatch,
  downloadRenamedBatchZip,
  createCertificate,
  updateCertificate,
  deleteCertificate,
} = require('../controllers/certificateController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');
const { uploadBulkCertificates, uploadCertificateFile } = require('../middleware/upload');

router.use(protect);

router.get('/my', getUserCertificates);
router.get('/:id/download', downloadCertificateFile);

// Bulk Event Certificate Distribution (Admin & SuperAdmin)
router.get('/event/:eventId/attendees', authorize('admin', 'superadmin'), getEventAttendeesForCertificates);
router.get('/event/:eventId/mapping-template', authorize('admin', 'superadmin'), downloadAttendedMappingTemplate);
router.post(
  '/bulk-prepare',
  authorize('admin', 'superadmin'),
  uploadBulkCertificates.fields([
    { name: 'zip', maxCount: 1 },
    { name: 'excel', maxCount: 1 },
  ]),
  bulkPrepareCertificates
);
router.post('/bulk-send/:bulkJobId', authorize('admin', 'superadmin'), sendCertificateBatch);
router.get('/bulk-job/:bulkJobId/renamed-zip', authorize('admin', 'superadmin'), downloadRenamedBatchZip);

// Single Certificate CRUD (supports direct certificate file upload)
router.get('/', authorize('admin', 'superadmin'), getAllCertificates);
router.post('/', authorize('admin', 'superadmin'), uploadCertificateFile.single('file'), createCertificate);
router.put('/:id', authorize('admin', 'superadmin'), uploadCertificateFile.single('file'), updateCertificate);
router.delete('/:id', authorize('admin', 'superadmin'), deleteCertificate);

module.exports = router;
