const multer = require('multer');
const path = require('path');

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only JPEG, PNG, WEBP, or GIF image files are allowed');
    err.statusCode = 400;
    cb(err, false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter,
});

const CERT_FILE_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif']);
const CERT_FILE_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const singleCertificateFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (CERT_FILE_EXTENSIONS.has(ext) || CERT_FILE_MIMES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Certificate file must be PDF, PNG, JPEG, WEBP, or GIF');
    err.statusCode = 400;
    cb(err, false);
  }
};

const uploadCertificateFile = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB limit
  fileFilter: singleCertificateFilter,
});

const BULK_ALLOWED_EXTENSIONS = new Set(['.zip', '.xlsx', '.xls', '.csv']);
const BULK_ALLOWED_MIMES = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'multipart/x-zip',
  'application/octet-stream',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
  'text/plain',
]);

const bulkFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (BULK_ALLOWED_EXTENSIONS.has(ext) || BULK_ALLOWED_MIMES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only ZIP archives (.zip) and Excel/CSV sheets (.xlsx, .xls, .csv) are allowed');
    err.statusCode = 400;
    cb(err, false);
  }
};

const uploadBulkCertificates = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max for bulk certificate ZIP + Excel
  fileFilter: bulkFileFilter,
});

const EXCEL_ONLY_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv']);

const eventMediaWithExcelFilter = (req, file, cb) => {
  if (file.fieldname === 'participantsExcel') {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (EXCEL_ONLY_EXTENSIONS.has(ext) || BULK_ALLOWED_MIMES.has(file.mimetype)) {
      return cb(null, true);
    }
    const err = new Error('Participants file must be an Excel (.xlsx/.xls) or CSV (.csv) file');
    err.statusCode = 400;
    return cb(err, false);
  }
  return fileFilter(req, file, cb);
};

const uploadEventWithExcel = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: eventMediaWithExcelFilter,
});

module.exports = upload;
module.exports.ALLOWED_IMAGE_MIME_TYPES = ALLOWED_IMAGE_MIME_TYPES;
module.exports.uploadCertificateFile = uploadCertificateFile;
module.exports.uploadBulkCertificates = uploadBulkCertificates;
module.exports.uploadEventWithExcel = uploadEventWithExcel;
