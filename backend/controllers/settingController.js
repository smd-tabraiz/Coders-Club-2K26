const Setting = require('../models/Setting');
const { emitPublic } = require('../utils/socketHub');
const { uploadToCloudinary } = require('../utils/cloudinary');
const sendEmail = require('../utils/sendEmail');

const SMTP_SECRET_FIELDS = [
  'smtpService',
  'smtpHost',
  'smtpPort',
  'smtpSecure',
  'smtpUser',
  'smtpPass',
  'emailFrom',
];

const ALLOWED_SETTINGS = [
  'clubName',
  'shortCode',
  'tagline',
  'email',
  'phone',
  'college',
  'campusLocation',
  'facultyCoordinator',
  'footerDescription',
  'website',
  'linkedIn',
  'github',
  'instagram',
  'mapEmbedUrl',
  'heroBadge',
  'heroTitle',
  'heroHighlight',
  'heroSubtitle',
  'heroTracks',
  'codeSnippetFile',
  'aboutEyebrow',
  'aboutTitle',
  'aboutSubtitle',
  'pillars',
  'testimonialsEyebrow',
  'testimonialsTitle',
  'testimonials',
  'ctaTitle',
  'ctaSubtitle',
  'registrationOpen',
  'allowGuestView',
  'maxTeamSize',
  'certificatePrefix',
  'underConstruction',
  'underConstructionTitle',
  'underConstructionMessage',
  'underConstructionEta',
  'siteNoticeBanner',
  'landingBanners',
  'bannerAutoPlay',
  'bannerIntervalSeconds',
  'bannerAnimationEffect',
  'smtpService',
  'smtpHost',
  'smtpPort',
  'smtpSecure',
  'smtpUser',
  'smtpPass',
  'emailFrom',
];

const toPlain = (doc) => {
  if (!doc) return {};
  return typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
};

const stripPublicSmtpFields = (doc) => {
  const obj = toPlain(doc);
  for (const field of SMTP_SECRET_FIELDS) {
    delete obj[field];
  }
  return obj;
};

const sanitizeAdminSettings = (doc, userRole) => {
  const obj = toPlain(doc);
  const isAdmin = ['admin', 'superadmin'].includes(userRole);
  if (!isAdmin) {
    return stripPublicSmtpFields(obj);
  }
  obj.hasSmtpPass = Boolean(obj.smtpPass);
  obj.smtpPass = '';
  obj.emailStatus = sendEmail.getEmailConfigStatus();
  return obj;
};

const ensureSettingsDoc = async () => {
  let settings = await Setting.findOne({ key: 'global' });
  if (!settings) {
    settings = await Setting.create({ key: 'global' });
  }
  return settings;
};

exports.getPublicSettings = async (req, res, next) => {
  try {
    const settings = await ensureSettingsDoc();
    res.json({ success: true, data: stripPublicSmtpFields(settings) });
  } catch (error) {
    next(error);
  }
};

exports.getSettings = async (req, res, next) => {
  try {
    const settings = await ensureSettingsDoc();
    if (settings && (settings.smtpUser || settings.smtpHost || settings.smtpService)) {
      sendEmail.setRuntimeConfig(settings);
    }
    res.json({ success: true, data: sanitizeAdminSettings(settings, req.user?.role) });
  } catch (error) {
    next(error);
  }
};

exports.updateSettings = async (req, res, next) => {
  try {
    const updates = {};
    for (const field of ALLOWED_SETTINGS) {
      if (req.body[field] !== undefined) {
        if (field === 'smtpPass') {
          if (String(req.body.smtpPass || '').trim()) {
            updates.smtpPass = String(req.body.smtpPass).trim();
          }
          continue;
        }
        updates[field] = req.body[field];
      }
    }

    if (req.body.clearSmtpPass === true) {
      updates.smtpPass = '';
    }

    if (Array.isArray(updates.landingBanners)) {
      updates.landingBanners = updates.landingBanners
        .filter((item) => item && String(item.imageUrl || '').trim())
        .map((item) => ({
          ...(item._id ? { _id: item._id } : {}),
          imageUrl: String(item.imageUrl).trim(),
          title: String(item.title || '').trim(),
          subtitle: String(item.subtitle || '').trim(),
          badgeText: String(item.badgeText || '').trim() || 'Featured Event',
          ctaLabel: String(item.ctaLabel || '').trim() || 'View Event',
          eventId: item.eventId ? item.eventId : null,
          linkUrl: String(item.linkUrl || '').trim(),
          isActive: item.isActive !== false,
        }));
    }

    const settings = await Setting.findOneAndUpdate(
      { key: 'global' },
      { $set: updates, $setOnInsert: { key: 'global' } },
      { new: true, upsert: true, runValidators: true }
    );

    sendEmail.setRuntimeConfig(settings);
    const publicSafeSettings = stripPublicSmtpFields(settings);
    emitPublic('settings:updated', { settings: publicSafeSettings });

    res.json({
      success: true,
      message: 'Settings updated successfully',
      data: sanitizeAdminSettings(settings, req.user?.role),
    });
  } catch (error) {
    next(error);
  }
};

exports.uploadLandingBannerImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please attach a banner or poster image file' });
    }
    const url = await uploadToCloudinary(
      req.file.buffer,
      'landing-banners',
      req.file.mimetype
    );
    res.status(201).json({ success: true, data: { url } });
  } catch (error) {
    next(error);
  }
};

exports.verifyEmailTransport = async (req, res, next) => {
  try {
    const settings = await ensureSettingsDoc();
    sendEmail.setRuntimeConfig(settings);

    const hasOverride =
      req.body &&
      (req.body.smtpHost !== undefined ||
        req.body.smtpService !== undefined ||
        req.body.smtpUser !== undefined ||
        req.body.smtpPass !== undefined);

    const verification = await sendEmail.verifySmtpConnection(hasOverride ? req.body : null);
    res.json({ success: true, data: verification });
  } catch (error) {
    res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'Nodemailer SMTP verification failed',
    });
  }
};

exports.sendTestEmail = async (req, res, next) => {
  try {
    const settings = await ensureSettingsDoc();
    sendEmail.setRuntimeConfig(settings);

    const targetEmail = String(req.body?.to || req.user?.email || '').trim();
    if (!targetEmail) {
      return res.status(400).json({ success: false, message: 'Recipient email is required' });
    }

    const clubName = settings?.clubName || 'Coders Club GPREC';
    const delivery = await sendEmail({
      to: targetEmail,
      subject: `${clubName} — Nodemailer Test Email`,
      text: `Hello,\n\nThis is a live test email sent from ${clubName} using Nodemailer.\n\nIf you received this message, your SMTP email delivery is working properly!`,
      html: `<div style="font-family:Arial,sans-serif;padding:16px"><h2>${clubName} — Nodemailer Verified</h2><p>This test email confirms that Nodemailer SMTP delivery is configured and working properly.</p></div>`,
    });

    res.json({
      success: true,
      message: delivery.delivered
        ? `Test email sent via ${delivery.provider} to ${targetEmail}`
        : `Nodemailer SMTP not configured — logged test email to server console`,
      data: delivery,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Failed to send test email via Nodemailer',
    });
  }
};
