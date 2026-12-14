const Notification = require('../models/Notification');
const {
  addClient,
  removeClient,
  writeSseEvent,
  broadcastNotification,
} = require('../utils/notificationHub');
const { emitPublic } = require('../utils/socketHub');

const getCurrentUserId = (req) => (req.user._id || req.user.id).toString();

exports.streamNotifications = (req, res) => {
  const userId = getCurrentUserId(req);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  addClient(userId, res);
  writeSseEvent(res, 'connected', { ok: true, userId });

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeat);
      removeClient(userId, res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient(userId, res);
  });
};

exports.getNotifications = async (req, res, next) => {
  try {
    const userId = getCurrentUserId(req);
    const notifications = await Notification.find({ userId }).sort('-createdAt');
    const unreadCount = await Notification.countDocuments({ userId, read: false });
    res.json({ success: true, unreadCount, data: notifications });
  } catch (error) {
    next(error);
  }
};

exports.getSentBroadcasts = async (req, res, next) => {
  try {
    const batches = await Notification.aggregate([
      {
        $group: {
          _id: { $ifNull: ['$broadcastId', { $toString: '$_id' }] },
          broadcastId: { $first: '$broadcastId' },
          title: { $first: '$title' },
          message: { $first: '$message' },
          type: { $first: '$type' },
          target: { $first: '$target' },
          link: { $first: '$link' },
          createdAt: { $first: '$createdAt' },
          recipientCount: { $sum: 1 },
        },
      },
      { $sort: { createdAt: -1 } },
      { $limit: 50 },
    ]);

    res.json({ success: true, data: batches });
  } catch (error) {
    next(error);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.userId.toString() !== getCurrentUserId(req)) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    notification.read = true;
    await notification.save();

    res.json({ success: true, data: notification });
  } catch (error) {
    next(error);
  }
};

exports.markAllAsRead = async (req, res, next) => {
  try {
    await Notification.updateMany({ userId: getCurrentUserId(req), read: false }, { read: true });
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    next(error);
  }
};

exports.createNotification = async (req, res, next) => {
  try {
    const { title, message, type, target, department, link } = req.body;

    if (!message || !String(message).trim()) {
      return res.status(400).json({ success: false, message: 'Notification message is required' });
    }

    const { count, broadcastId } = await broadcastNotification({
      title: title || 'Notification',
      message,
      type: type || 'general',
      target,
      department,
      link,
    });

    res.status(201).json({ success: true, count, broadcastId });
  } catch (error) {
    next(error);
  }
};

exports.updateBroadcast = async (req, res, next) => {
  try {
    const { broadcastId } = req.params;
    const { title, message, type } = req.body;

    const updates = {};
    if (title !== undefined) updates.title = String(title).trim();
    if (message !== undefined) {
      const cleanMessage = String(message).trim();
      if (!cleanMessage) {
        return res.status(400).json({ success: false, message: 'Notification message cannot be empty' });
      }
      updates.message = cleanMessage;
    }
    if (type !== undefined) updates.type = type;

    const filter = { $or: [{ broadcastId }] };
    if (/^[a-fA-F0-9]{24}$/.test(broadcastId)) {
      filter.$or.push({ _id: broadcastId });
    }

    const result = await Notification.updateMany(filter, { $set: updates });
    if (result.matchedCount === 0) {
      return res.status(404).json({ success: false, message: 'Announcement batch not found' });
    }

    emitPublic('notifications:updated', { action: 'updated', broadcastId });
    res.json({ success: true, message: 'Announcement updated across recipients', modifiedCount: result.modifiedCount });
  } catch (error) {
    next(error);
  }
};

exports.deleteBroadcast = async (req, res, next) => {
  try {
    const { broadcastId } = req.params;
    const filter = { $or: [{ broadcastId }] };
    if (/^[a-fA-F0-9]{24}$/.test(broadcastId)) {
      filter.$or.push({ _id: broadcastId });
    }

    const result = await Notification.deleteMany(filter);
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Announcement batch not found' });
    }

    emitPublic('notifications:updated', { action: 'deleted', broadcastId });
    res.json({ success: true, message: 'Announcement deleted across recipients', deletedCount: result.deletedCount });
  } catch (error) {
    next(error);
  }
};

exports.deleteNotification = async (req, res, next) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    const isOwner = notification.userId.toString() === getCurrentUserId(req);
    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this notification' });
    }

    await notification.deleteOne();
    emitPublic('notifications:updated', { action: 'deleted-single', id: String(req.params.id) });
    res.json({ success: true, message: 'Notification deleted' });
  } catch (error) {
    next(error);
  }
};
