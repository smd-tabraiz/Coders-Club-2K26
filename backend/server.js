const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const { protect } = require('./middleware/auth');
const { authorize } = require('./middleware/roleGuard');
const ensureSuperAdmin = require('./utils/seedSuperAdmin');
const { initSocket } = require('./utils/socketHub');
const Setting = require('./models/Setting');
const sendEmail = require('./utils/sendEmail');

// Load environment variables
dotenv.config();

const app = express();
const httpServer = http.createServer(app);

if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY) {
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
}

// ─── Security Headers ────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  next();
});

// ─── CORS Configuration ──────────────────────────────────────────────────────
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
      if (
        !origin ||
        allowedOrigins.includes(normalizedOrigin) ||
        (process.env.NODE_ENV !== 'production' && normalizedOrigin.startsWith('http://localhost:'))
      ) {
        callback(null, true);
      } else {
        const corsErr = new Error(`Not allowed by CORS: ${origin}`);
        corsErr.statusCode = 403;
        callback(corsErr);
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// ─── NoSQL Operator Sanitization ─────────────────────────────────────────────
const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
    } else {
      obj[key] = sanitizeObject(obj[key]);
    }
  }
  return obj;
};

app.use((req, res, next) => {
  if (req.body) sanitizeObject(req.body);
  if (req.query) sanitizeObject(req.query);
  if (req.params) sanitizeObject(req.params);
  next();
});

// ─── Lightweight In-Memory Rate Limiter for Sensitive Endpoints ──────────────
const createRateLimiter = ({ windowMs, max }) => {
  const hits = new Map();
  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') return next();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests, please try again later.',
      });
    }
    return next();
  };
};

const authRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });
const contactRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 15 });

// ─── Mount Routes ────────────────────────────────────────────────────────────
app.use('/api/auth', authRateLimiter, require('./routes/auth.routes'));
app.use('/api/users', require('./routes/user.routes'));
app.use('/api/events', require('./routes/event.routes'));
app.use('/api/registrations', require('./routes/registration.routes'));
app.use('/api/teams', require('./routes/team.routes'));
app.use('/api/gallery', require('./routes/gallery.routes'));
app.use('/api/certificates', require('./routes/certificate.routes'));
app.use('/api/notifications', require('./routes/notification.routes'));
app.use('/api/contact', contactRateLimiter, require('./routes/contact.routes'));
app.use('/api/analytics', require('./routes/analytics.routes'));
app.use('/api/settings', require('./routes/setting.routes'));

// ─── Protected Development Seeding Route ─────────────────────────────────────
app.post('/api/seed', protect, authorize('superadmin'), async (req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({
      success: false,
      message: 'Seed endpoint is disabled in production',
    });
  }

  try {
    const User = require('./models/User');
    const Event = require('./models/Event');
    const Team = require('./models/Team');
    const Gallery = require('./models/Gallery');

    await User.deleteMany({ role: { $ne: 'superadmin' }, isSuperAdminLocked: { $ne: true } });
    await Event.deleteMany({});
    await Team.deleteMany({});
    await Gallery.deleteMany({});

    await Team.create({
      batch: '2026',
      groupPhoto: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800&auto=format&fit=crop&q=60',
      members: [
        {
          name: 'Anish Reddy',
          position: 'President',
          role: 'Club Head',
          domain: 'Competitive Programming',
          skills: ['C++', 'DSA', 'Algorithms'],
          linkedIn: 'https://linkedin.com',
          github: 'https://github.com',
        },
        {
          name: 'Sai Kiran',
          position: 'Vice President',
          role: 'Operations Head',
          domain: 'Web Development',
          skills: ['React', 'Node.js', 'Express'],
          linkedIn: 'https://linkedin.com',
          github: 'https://github.com',
        },
      ],
    });

    res.json({ success: true, message: 'Seeding successful! Added sample team batch and reset non-superadmin collections.' });
  } catch (error) {
    next(error);
  }
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    environment: process.env.NODE_ENV || 'development',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptime: Math.round(process.uptime()),
    timestamp: new Date(),
  });
});

// Optional single-server static frontend serving (set SERVE_FRONTEND=true after `npm run build` in frontend/)
const frontendDistDir = path.resolve(__dirname, '../frontend/dist');
if (process.env.SERVE_FRONTEND === 'true' && fs.existsSync(frontendDistDir)) {
  app.use(express.static(frontendDistDir));
  app.get(/^(?!\/api(?:\/|$)|\/socket\.io(?:\/|$)).*/, (req, res) => {
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

// Global Error Handler
app.use(errorHandler);

const io = initSocket(httpServer, allowedOrigins);
app.io = io;

// Route app.listen through the Socket.IO-attached httpServer so both production
// startup and integration tests (`app.listen(0)`) share the same live server.
app.listen = (...args) => httpServer.listen(...args);

const startServer = async () => {
  await connectDB();
  await ensureSuperAdmin();
  try {
    const savedSettings = await Setting.findOne({ key: 'global' }).lean();
    if (savedSettings) {
      sendEmail.setRuntimeConfig(savedSettings);
    }
  } catch (err) {
    console.warn('Could not hydrate runtime Nodemailer settings:', err.message);
  }
  const PORT = process.env.PORT || 5000;
  return httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

const gracefulShutdown = (signal) => {
  if (process.env.NODE_ENV === 'test') return;
  console.log(`${signal} received. Shutting down gracefully...`);
  httpServer.close(async () => {
    try {
      await mongoose.connection.close();
    } catch {
      // ignore disconnect error during shutdown
    }
    process.exit(0);
  });
};

if (require.main === module) {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  startServer();
}

module.exports = app;
module.exports.startServer = startServer;
module.exports.io = io;
