const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getJwtSecret } = require('./generateToken');

let ioInstance = null;

const parseCookieToken = (cookieHeader = '') => {
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === 'token') {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
};

const extractSocketToken = (socket) => {
  const authToken = socket.handshake?.auth?.token;
  if (authToken && typeof authToken === 'string') {
    return authToken.replace(/^Bearer\s+/i, '').trim();
  }
  const authHeader = socket.handshake?.headers?.authorization;
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = parseCookieToken(socket.handshake?.headers?.cookie);
  return cookieToken || null;
};

const initSocket = (httpServer, allowedOrigins = []) => {
  if (ioInstance) return ioInstance;

  ioInstance = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
        if (
          !origin ||
          allowedOrigins.includes(normalizedOrigin) ||
          (process.env.NODE_ENV !== 'production' && normalizedOrigin.startsWith('http://localhost:')) ||
          (process.env.NODE_ENV === 'test' && normalizedOrigin.startsWith('http://127.0.0.1:'))
        ) {
          callback(null, true);
        } else {
          callback(new Error('Socket connection not allowed by CORS'));
        }
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        socket.user = null;
        return next();
      }

      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id);
      if (!user || user.isActive === false) {
        return next(new Error('Unauthorized socket user'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid socket authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.join('public');

    if (socket.user) {
      const uid = String(socket.user._id || socket.user.id);
      socket.join(`user:${uid}`);
      if (socket.user.role) {
        socket.join(`role:${socket.user.role}`);
      }
      if (socket.user.department) {
        socket.join(`dept:${socket.user.department}`);
      }
      socket.join('authenticated');
    }

    socket.emit('socket:ready', {
      authenticated: Boolean(socket.user),
      role: socket.user?.role || 'guest',
    });
  });

  return ioInstance;
};

const getIO = () => ioInstance;

const emitToUser = (userId, eventName, payload) => {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(eventName, payload);
};

const emitToRoles = (roles = [], eventName, payload) => {
  if (!ioInstance) return;
  const targets = roles.map((r) => `role:${r}`);
  if (targets.length > 0) {
    ioInstance.to(targets).emit(eventName, payload);
  }
};

const emitPublic = (eventName, payload) => {
  if (!ioInstance) return;
  ioInstance.emit(eventName, payload);
};

module.exports = {
  initSocket,
  getIO,
  emitToUser,
  emitToRoles,
  emitPublic,
};
