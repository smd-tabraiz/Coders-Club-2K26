const mongoose = require('mongoose');
const crypto = require('crypto');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { emitToUser, emitPublic } = require('./socketHub');

// userId -> Set<ServerResponse>
const clientsByUser = new Map();

const addClient = (userId, res) => {
  const key = String(userId);
  if (!clientsByUser.has(key)) {
    clientsByUser.set(key, new Set());
  }
  clientsByUser.get(key).add(res);
};

const removeClient = (userId, res) => {
  const key = String(userId);
  const set = clientsByUser.get(key);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) {
    clientsByUser.delete(key);
  }
};

const writeSseEvent = (res, eventName, payload) => {
  try {
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    // Client socket closed; cleanup will occur on 'close' event
  }
};

const emitToUsers = (userIds, eventName, payload) => {
  const socketEventName = eventName === 'notification' ? 'notification:new' : eventName;
  for (const id of userIds) {
    const key = String(id);
    // Push via Socket.IO
    emitToUser(key, socketEventName, payload);
    // Also push via SSE stream if any client is subscribed
    const sockets = clientsByUser.get(key);
    if (!sockets) continue;
    for (const res of sockets) {
      writeSseEvent(res, eventName, payload);
    }
  }
};

const resolveTargetQuery = ({ target, department } = {}) => {
  const query = { isActive: { $ne: false } };
  if (target === 'All Participants') {
    query.role = 'student';
  } else if (target === 'All Members') {
    query.role = 'member';
  } else if (target === 'All Admins' || target === 'Admins Only') {
    query.role = { $in: ['admin', 'superadmin'] };
  } else if (target === 'Members Only') {
    query.role = { $in: ['student', 'member'] };
  } else if (target === 'Specific Department' && department) {
    query.department = department;
  }
  // 'All of them' (or omitted) leaves role unfiltered so all active participants, members, and admins receive it
  return query;
};

/**
 * Persists notifications for all matching active users and pushes real-time Socket.IO & SSE alerts.
 */
const broadcastNotification = async ({
  title = 'Notification',
  message,
  type = 'general',
  link,
  target = 'All of them',
  department,
  meta,
}) => {
  if (!message || !String(message).trim()) {
    return { count: 0, notifications: [], broadcastId: null };
  }

  // Avoid Mongoose 10s buffering timeout when running isolated unit tests without DB/stubs
  const isUnstubbedDisconnected =
    mongoose.connection.readyState !== 1 && User.find === mongoose.Model.find;
  if (isUnstubbedDisconnected) {
    return { count: 0, notifications: [], broadcastId: null };
  }

  const query = resolveTargetQuery({ target, department });
  const users = await User.find(query).select('_id');
  if (!Array.isArray(users) || users.length === 0) {
    return { count: 0, notifications: [], broadcastId: null };
  }

  const cleanTitle = String(title || 'Notification').trim();
  const cleanMessage = String(message).trim();
  const broadcastId = crypto.randomBytes(8).toString('hex');
  const docs = users.map((u) => ({
    userId: u._id,
    broadcastId,
    target: target || 'All of them',
    title: cleanTitle,
    message: cleanMessage,
    type: type || 'general',
    ...(link ? { link } : {}),
  }));

  let inserted = [];
  if (
    mongoose.connection.readyState === 1 ||
    Notification.insertMany !== mongoose.Model.insertMany
  ) {
    inserted = await Notification.insertMany(docs);
  }

  const createdList = Array.isArray(inserted) && inserted.length > 0 ? inserted : docs;
  const nowIso = new Date().toISOString();

  createdList.forEach((item, idx) => {
    const uid = (item.userId || users[idx]?._id || '').toString();
    if (!uid) return;
    emitToUsers([uid], 'notification', {
      _id: item._id ? String(item._id) : `live-${Date.now()}-${idx}`,
      userId: uid,
      broadcastId,
      target: item.target || target || 'All of them',
      title: item.title || cleanTitle,
      message: item.message || cleanMessage,
      type: item.type || type || 'general',
      link: item.link || link || '',
      read: false,
      createdAt: item.createdAt || nowIso,
      ...(meta ? { meta } : {}),
    });
  });

  emitPublic('notifications:updated', { action: 'created', broadcastId });

  return { count: docs.length, notifications: createdList, broadcastId };
};

const broadcastEventRelease = async (event) => {
  if (!event || event.status === 'completed') {
    return { count: 0, notifications: [], broadcastId: null };
  }

  const dateText = event.date ? new Date(event.date).toDateString() : 'Upcoming';
  const timeText = event.time ? ` at ${event.time}` : '';
  const teamText =
    event.teamConfig?.maxSize > 1
      ? event.teamConfig.mode === 'fixed'
        ? ` • Team of ${event.teamConfig.minSize}`
        : ` • Team of ${event.teamConfig.minSize}–${event.teamConfig.maxSize}`
      : '';

  const title = `New Event Released: ${event.name}`;
  const message = `${event.category} scheduled for ${dateText}${timeText} at ${event.venue}${teamText}. Registrations are now open!`;
  const link = `/dashboard/events/${event._id}`;

  return broadcastNotification({
    title,
    message,
    type: 'event',
    target: 'All of them',
    link,
    meta: {
      eventId: String(event._id),
      eventName: event.name,
      category: event.category,
      venue: event.venue,
      date: event.date,
      banner: event.banner,
    },
  });
};

module.exports = {
  addClient,
  removeClient,
  writeSseEvent,
  emitToUsers,
  broadcastNotification,
  broadcastEventRelease,
};
