const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const ContactMessage = require('../models/ContactMessage');
const Notification = require('../models/Notification');
const User = require('../models/User');
const sendEmail = require('../utils/sendEmail');
const { getJwtSecret } = require('../utils/generateToken');
const { emitToRoles, emitToUser } = require('../utils/socketHub');
const { emitToUsers } = require('../utils/notificationHub');

const escapeRegex = (val = '') => String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const resolveOptionalUserId = (req) => {
  try {
    let token = null;
    if (req.headers?.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    }
    if (!token) return null;
    const decoded = jwt.verify(token, getJwtSecret());
    return decoded?.id || null;
  } catch {
    return null;
  }
};

exports.submitContact = async (req, res, next) => {
  try {
    const { name, email, subject, message } = req.body;
    const optionalUserId = req.user?._id || req.user?.id || resolveOptionalUserId(req);

    const msg = await ContactMessage.create({
      name,
      email: String(email || '').trim().toLowerCase(),
      subject,
      message,
      ...(optionalUserId ? { userId: optionalUserId } : {}),
    });

    emitToRoles(['admin', 'superadmin'], 'contact:updated', { action: 'created', id: String(msg._id) });
    if (optionalUserId) {
      emitToUser(String(optionalUserId), 'contact:updated', { action: 'created', id: String(msg._id) });
    }
    res.status(201).json({ success: true, message: 'Message sent successfully', data: msg });
  } catch (error) {
    next(error);
  }
};

exports.getMessages = async (req, res, next) => {
  try {
    const messages = await ContactMessage.find({}).sort('-createdAt');
    res.json({ success: true, data: messages });
  } catch (error) {
    next(error);
  }
};

exports.getMyMessages = async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const email = String(req.user.email || '').trim();
    const conditions = [{ userId }];
    if (email) {
      conditions.push({ email: new RegExp(`^${escapeRegex(email)}$`, 'i') });
    }
    const messages = await ContactMessage.find({ $or: conditions }).sort('-createdAt');
    res.json({ success: true, data: messages });
  } catch (error) {
    next(error);
  }
};

exports.updateMessage = async (req, res, next) => {
  try {
    const msg = await ContactMessage.findById(req.params.id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Contact message not found' });
    }

    if (req.body.status !== undefined) {
      if (!['new', 'read', 'resolved'].includes(req.body.status)) {
        return res.status(400).json({ success: false, message: 'Invalid status. Must be new, read, or resolved' });
      }
      msg.status = req.body.status;
    }

    const incomingResponse =
      req.body.adminNotes !== undefined ? req.body.adminNotes : req.body.adminResponse;
    const previousResponse = String(msg.adminNotes || '').trim();
    let responseChanged = false;

    if (incomingResponse !== undefined) {
      const cleanResponse = String(incomingResponse || '').trim();
      if (cleanResponse && cleanResponse !== previousResponse) {
        responseChanged = true;
        msg.respondedAt = new Date();
        msg.respondedBy = req.user?._id || req.user?.id || null;
      }
      msg.adminNotes = cleanResponse;
    }

    await msg.save();
    emitToRoles(['admin', 'superadmin'], 'contact:updated', { action: 'updated', id: String(msg._id) });

    // Resolve recipient user so they can see the reply live in Contact, Notifications, and Email
    let targetUserId = msg.userId ? String(msg.userId) : null;
    if (
      !targetUserId &&
      msg.email &&
      (mongoose.connection.readyState === 1 || User.findOne !== mongoose.Model.findOne)
    ) {
      try {
        const matchedUser = await User.findOne({
          email: new RegExp(`^${escapeRegex(msg.email)}$`, 'i'),
        }).select('_id');
        if (matchedUser?._id) {
          targetUserId = String(matchedUser._id);
        }
      } catch {
        // non-blocking user lookup
      }
    }

    if (targetUserId) {
      emitToUser(targetUserId, 'contact:updated', { action: 'updated', id: String(msg._id) });

      if (responseChanged && msg.adminNotes) {
        try {
          if (
            mongoose.connection.readyState === 1 ||
            Notification.create !== mongoose.Model.create
          ) {
            const notif = await Notification.create({
              userId: targetUserId,
              title: `Admin replied to: ${msg.subject}`,
              message: msg.adminNotes,
              type: 'general',
              link: '/dashboard/my-queries',
            });
            emitToUsers([targetUserId], 'notification', {
              _id: notif?._id ? String(notif._id) : `contact-${msg._id}`,
              userId: targetUserId,
              title: notif?.title || `Admin replied to: ${msg.subject}`,
              message: msg.adminNotes,
              type: 'general',
              link: '/dashboard/my-queries',
              read: false,
              createdAt: notif?.createdAt || new Date().toISOString(),
            });
          }
        } catch {
          // non-blocking notification delivery
        }
      }
    }

    if (responseChanged && msg.adminNotes && msg.email) {
      try {
        await sendEmail({
          to: msg.email,
          subject: `Re: ${msg.subject} — Coders Club GPREC`,
          text: `Hi ${msg.name || 'Student'},\n\nOur admin team has responded to your inquiry ("${msg.subject}"):\n\n"${msg.adminNotes}"\n\nYou can also view this response anytime in your Coders Club portal under My Queries.\n\nRegards,\nCoders Club GPREC`,
          html: `<p>Hi ${msg.name || 'Student'},</p><p>Our admin team has responded to your inquiry (<strong>${msg.subject}</strong>):</p><blockquote style="border-left:4px solid #6366f1;padding:8px 12px;margin:12px 0;background:#f8fafc">${msg.adminNotes}</blockquote><p>You can also view this response in your Coders Club portal under <strong>My Queries</strong>.</p>`,
        });
      } catch {
        // non-blocking email delivery
      }
    }

    res.json({ success: true, message: 'Inquiry updated successfully', data: msg });
  } catch (error) {
    next(error);
  }
};

exports.deleteMessage = async (req, res, next) => {
  try {
    const msg = await ContactMessage.findById(req.params.id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Contact message not found' });
    }

    const ownerId = msg.userId ? String(msg.userId) : null;
    await msg.deleteOne();
    emitToRoles(['admin', 'superadmin'], 'contact:updated', { action: 'deleted', id: String(req.params.id) });
    if (ownerId) {
      emitToUser(ownerId, 'contact:updated', { action: 'deleted', id: String(req.params.id) });
    }
    res.json({ success: true, message: 'Inquiry deleted successfully' });
  } catch (error) {
    next(error);
  }
};
