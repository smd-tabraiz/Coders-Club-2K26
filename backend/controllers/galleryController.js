const Gallery = require('../models/Gallery');
const { uploadToCloudinary } = require('../utils/cloudinary');
const { emitPublic } = require('../utils/socketHub');

const VALID_CATEGORIES = new Set([
  'workshops',
  'hackathons',
  'competitions',
  'club_activities',
]);

exports.getGallery = async (req, res, next) => {
  try {
    const { category, domain } = req.query;
    const filter = {};
    if (category && category !== 'All') {
      filter.category = category.toLowerCase().replace(/\s+/g, '_');
    }
    if (domain && domain !== 'All' && domain !== 'All Domains') {
      filter.domain = String(domain).trim();
    }

    const items = await Gallery.find(filter)
      .populate('uploadedBy', 'name role')
      .sort('-createdAt');
    res.json({ success: true, count: items.length, data: items });
  } catch (error) {
    next(error);
  }
};

exports.uploadMedia = async (req, res, next) => {
  try {
    const files = Array.isArray(req.files) && req.files.length > 0
      ? req.files
      : req.file
      ? [req.file]
      : [];

    if (files.length === 0) {
      return res.status(400).json({ success: false, message: 'Please upload at least one photo' });
    }

    const caption = String(req.body.caption || '').trim();
    if (!caption) {
      return res.status(400).json({ success: false, message: 'Please provide a caption' });
    }

    const domain = String(req.body.domain || 'General').trim() || 'General';
    const rawCategory = String(req.body.category || 'club_activities')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_');

    if (!VALID_CATEGORIES.has(rawCategory)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category. Must be workshops, hackathons, competitions, or club_activities',
      });
    }

    const uploadedUrls = await Promise.all(
      files.map((file) => uploadToCloudinary(file.buffer, 'gallery', file.mimetype))
    );

    const uploaderId = req.user._id || req.user.id;
    const createdItems = await Promise.all(
      uploadedUrls.map((url, idx) =>
        Gallery.create({
          url,
          caption: files.length > 1 ? `${caption} (${idx + 1}/${files.length})` : caption,
          domain,
          category: rawCategory,
          type: req.body.type || 'photo',
          uploadedBy: uploaderId,
        })
      )
    );

    emitPublic('gallery:updated', { action: 'created', count: createdItems.length });
    emitPublic('stats:updated', {});

    res.status(201).json({
      success: true,
      count: createdItems.length,
      data: createdItems.length === 1 ? createdItems[0] : createdItems,
      items: createdItems,
    });
  } catch (error) {
    next(error);
  }
};

exports.updateMedia = async (req, res, next) => {
  try {
    const media = await Gallery.findById(req.params.id);
    if (!media) {
      return res.status(404).json({ success: false, message: 'Media not found' });
    }

    const userId = (req.user._id || req.user.id).toString();
    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    const isOwner = media.uploadedBy && media.uploadedBy.toString() === userId;

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message: 'You are only allowed to edit your own uploaded media',
      });
    }

    if (req.body.caption !== undefined) {
      const caption = String(req.body.caption).trim();
      if (!caption) {
        return res.status(400).json({ success: false, message: 'Caption cannot be empty' });
      }
      media.caption = caption;
    }

    if (req.body.domain !== undefined) {
      media.domain = String(req.body.domain || 'General').trim() || 'General';
    }

    if (req.body.category !== undefined) {
      const rawCategory = String(req.body.category)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_');
      if (!VALID_CATEGORIES.has(rawCategory)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid category. Must be workshops, hackathons, competitions, or club_activities',
        });
      }
      media.category = rawCategory;
    }

    if (req.file) {
      media.url = await uploadToCloudinary(req.file.buffer, 'gallery', req.file.mimetype);
    }

    await media.save();
    emitPublic('gallery:updated', { action: 'updated', id: String(media._id) });

    res.json({ success: true, message: 'Media updated successfully', data: media });
  } catch (error) {
    next(error);
  }
};

exports.deleteMedia = async (req, res, next) => {
  try {
    const media = await Gallery.findById(req.params.id);
    if (!media) {
      return res.status(404).json({ success: false, message: 'Media not found' });
    }

    const userId = (req.user._id || req.user.id).toString();
    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    const isOwner = media.uploadedBy && media.uploadedBy.toString() === userId;

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message: 'You are only allowed to delete your own uploaded media',
      });
    }

    await media.deleteOne();
    emitPublic('gallery:updated', { action: 'deleted', id: String(req.params.id) });
    emitPublic('stats:updated', {});

    res.json({ success: true, message: 'Media removed from gallery' });
  } catch (error) {
    next(error);
  }
};
