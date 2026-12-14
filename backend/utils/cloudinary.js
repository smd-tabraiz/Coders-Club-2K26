const cloudinary = require('cloudinary').v2;

const isConfigured = () => {
  const name = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  return Boolean(
    name &&
      key &&
      secret &&
      !name.startsWith('dummy') &&
      !key.startsWith('dummy') &&
      !secret.startsWith('dummy')
  );
};

if (isConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const toDataUri = (fileBuffer, mimetype = 'image/jpeg') =>
  `data:${mimetype};base64,${fileBuffer.toString('base64')}`;

const uploadToCloudinary = async (fileBuffer, folderName, mimetype = 'image/jpeg') => {
  if (
    !isConfigured() ||
    (process.env.NODE_ENV === 'test' && process.env.ALLOW_LIVE_CLOUDINARY_IN_TEST !== 'true')
  ) {
    return toDataUri(fileBuffer, mimetype);
  }

  return new Promise((resolve) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: `codersclub/${folderName}`, resource_type: 'auto' },
      (error, result) => {
        if (error) {
          console.error('Cloudinary Upload Error:', error);
          resolve(toDataUri(fileBuffer, mimetype));
        } else {
          resolve(result.secure_url);
        }
      }
    );
    uploadStream.end(fileBuffer);
  });
};

module.exports = { uploadToCloudinary };
