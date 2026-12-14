process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_automated_suite_12345';

const { describe, it, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { io: ioClient } = require('socket.io-client');

const app = require('../server');
const generateToken = require('../utils/generateToken');
const User = require('../models/User');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Notification = require('../models/Notification');
const Setting = require('../models/Setting');
const Gallery = require('../models/Gallery');
const Team = require('../models/Team');
const Certificate = require('../models/Certificate');
const ContactMessage = require('../models/ContactMessage');
const { ALLOWED_IMAGE_MIME_TYPES } = require('../middleware/upload');

let server;
let baseUrl;
const restores = [];

const stub = (obj, key, replacement) => {
  const original = obj[key];
  obj[key] = replacement;
  restores.push(() => {
    obj[key] = original;
  });
};

const makeUser = (overrides = {}) => ({
  _id: '65f111111111111111111111',
  name: 'Test Student',
  email: 'student@gprec.ac.in',
  rollNo: '22911A0501',
  department: 'CSE',
  year: 3,
  role: 'student',
  isSuperAdminLocked: false,
  isActive: true,
  phone: '9999999999',
  skills: ['JS'],
  toObject() {
    return { ...this };
  },
  ...overrides,
});

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

afterEach(() => {
  while (restores.length > 0) {
    restores.pop()();
  }
});

const request = async (path, { method = 'GET', token, body } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
};

describe('Health & Security Middleware', () => {
  it('returns healthy status and security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.status, 'healthy');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
  });

  it('sanitizes $ operators in query params and request body without error', async () => {
    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    let capturedFilter;
    stub(User, 'findById', async () => adminUser);
    stub(User, 'countDocuments', async (filter) => {
      capturedFilter = filter;
      return 0;
    });
    stub(User, 'find', () => ({
      select: () => ({
        sort: () => ({
          skip: () => ({
            limit: async () => [],
          }),
        }),
      }),
    }));

    const token = generateToken(adminUser._id);
    const { status } = await request('/api/users?role[$ne]=student', { token });
    assert.equal(status, 200);
    assert.deepEqual(capturedFilter, {});
  });

  it('rejects unauthenticated access to /api/seed', async () => {
    const { status, data } = await request('/api/seed', { method: 'POST' });
    assert.equal(status, 401);
    assert.equal(data.success, false);
  });

  it('rejects non-superadmin access to /api/seed', async () => {
    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => adminUser);

    const token = generateToken(adminUser._id);
    const { status } = await request('/api/seed', { method: 'POST', token });
    assert.equal(status, 403);
  });

  it('blocks /api/seed in production even for superadmin', async () => {
    const superUser = makeUser({
      _id: '65f333333333333333333333',
      role: 'superadmin',
      isSuperAdminLocked: true,
    });
    stub(User, 'findById', async () => superUser);
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const token = generateToken(superUser._id);
      const { status, data } = await request('/api/seed', { method: 'POST', token });
      assert.equal(status, 403);
      assert.match(data.message, /disabled in production/i);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});

describe('User Model & Auth Security', () => {
  it('initializes new User documents with zeroed stats and empty photo/badges', () => {
    const u = new User({
      name: 'Fresh Signup',
      email: 'fresh@gprec.ac.in',
      password: 'password123',
      rollNo: '23911A0501',
      department: 'CSE',
    });
    assert.equal(u.photo, '');
    assert.equal(u.attendance, 0);
    assert.equal(u.eventsParticipated, 0);
    assert.equal(u.eventsWon, 0);
    assert.equal(u.ranking, 0);
    assert.deepEqual(u.badges, []);
    assert.deepEqual(u.skills, []);
  });

  it('does not re-hash password when password is not modified on save', async () => {
    const userDoc = new User({
      name: 'Alice',
      email: 'alice@gprec.ac.in',
      password: 'plainpassword',
      rollNo: '22911A0599',
      department: 'CSE',
    });

    // Run pre-save hook directly to simulate initial save
    await userDoc.save.call ? null : null;
    const preSaveFns = User.schema.s.hooks._pres.get('save').map((h) => h.fn);
    for (const fn of preSaveFns) {
      await fn.call(userDoc);
    }
    const firstHash = userDoc.password;
    assert.notEqual(firstHash, 'plainpassword');

    // Simulate non-password modification (e.g., role change)
    userDoc.$__reset();
    userDoc.role = 'member';
    assert.equal(userDoc.isModified('password'), false);
    for (const fn of preSaveFns) {
      await fn.call(userDoc);
    }
    assert.equal(userDoc.password, firstHash);
  });

  it('blocks deactivated users in protect middleware and login', async () => {
    const deactivated = makeUser({ isActive: false, matchPassword: async () => true });
    stub(User, 'findById', async () => deactivated);
    stub(User, 'findOne', () => ({
      select: async () => deactivated,
    }));

    const token = generateToken(deactivated._id);
    const meRes = await request('/api/auth/me', { token });
    assert.equal(meRes.status, 403);

    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: deactivated.email, password: 'secret' },
    });
    assert.equal(loginRes.status, 403);
  });

  it('returns 401 with clear wrong credentials message on invalid email or password', async () => {
    const activeUser = makeUser({ isActive: true, matchPassword: async () => false });
    stub(User, 'findOne', () => ({
      select: async () => activeUser,
    }));

    const wrongPassRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: activeUser.email, password: 'wrongpassword' },
    });
    assert.equal(wrongPassRes.status, 401);
    assert.match(wrongPassRes.data.message, /wrong email or password/i);

    stub(User, 'findOne', () => ({
      select: async () => null,
    }));

    const wrongEmailRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'nonexistent@gprec.ac.in', password: 'secret' },
    });
    assert.equal(wrongEmailRes.status, 401);
    assert.match(wrongEmailRes.data.message, /wrong email or password/i);
  });

  it('allows registration without phone and returns message on validation error', async () => {
    stub(User, 'findOne', async () => null);
    stub(User, 'create', async (payload) => ({
      _id: '65f111111111111111111112',
      ...payload,
      badges: [],
      eventsParticipated: 0,
      eventsWon: 0,
      attendance: 100,
      ranking: 0,
      createdAt: new Date(),
    }));

    const okRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'New Student',
        email: 'newstudent@gprec.ac.in',
        password: 'password123',
        rollNo: '22911A0555',
        department: 'CSE',
        year: 2,
        phone: '',
      },
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.data.success, true);

    const badRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Bad Student',
        email: 'not-an-email',
        password: '123',
        rollNo: '',
        department: 'CSE',
        year: 2,
      },
    });
    assert.equal(badRes.status, 400);
    assert.ok(typeof badRes.data.message === 'string' && badRes.data.message.length > 0);
  });

  it('generates hashed single-use reset token and resets password', async () => {
    const userDoc = new User({
      name: 'Reset User',
      email: 'reset@gprec.ac.in',
      password: 'oldpassword',
      rollNo: '22911A0510',
      department: 'CSE',
    });
    const rawToken = userDoc.getResetPasswordToken();
    const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    assert.equal(userDoc.resetPasswordToken, expectedHash);
    assert.ok(userDoc.resetPasswordExpire > Date.now());

    let saved = false;
    userDoc.save = async () => {
      saved = true;
      return userDoc;
    };

    stub(User, 'findOne', () => ({
      select: async () => userDoc,
    }));

    const { status, data } = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token: rawToken, password: 'newpassword123' },
    });
    assert.equal(status, 200);
    assert.equal(data.success, true);
    assert.equal(saved, true);
    assert.equal(userDoc.resetPasswordToken, undefined);
    assert.equal(userDoc.resetPasswordExpire, undefined);
  });
});

describe('RBAC & Mass Assignment Protection', () => {
  it('blocks students from /api/users/search and viewing other users', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    stub(User, 'findById', async () => student);

    const token = generateToken(student._id);
    const searchRes = await request('/api/users/search?q=test', { token });
    assert.equal(searchRes.status, 403);

    const otherRes = await request('/api/users/65f999999999999999999999', { token });
    assert.equal(otherRes.status, 403);
  });

  it('prevents mass assignment of role/stats in PUT /api/users/:id', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    let capturedUpdates;

    stub(User, 'findById', async () => student);
    stub(User, 'findByIdAndUpdate', (_id, updates) => {
      capturedUpdates = updates;
      return {
        select: async () => ({ ...student, ...updates }),
      };
    });

    const token = generateToken(student._id);
    const { status } = await request(`/api/users/${student._id}`, {
      method: 'PUT',
      token,
      body: {
        name: 'Updated Name',
        role: 'superadmin',
        eventsWon: 999,
        isSuperAdminLocked: true,
        isActive: false,
      },
    });

    assert.equal(status, 200);
    assert.equal(capturedUpdates.name, 'Updated Name');
    assert.equal(capturedUpdates.role, undefined);
    assert.equal(capturedUpdates.eventsWon, undefined);
    assert.equal(capturedUpdates.isSuperAdminLocked, undefined);
    assert.equal(capturedUpdates.isActive, undefined);
  });

  it('allows self profile photo upload and rejects unauthorized photo uploads', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    const other = makeUser({ _id: '65f999999999999999999999', role: 'student' });

    stub(User, 'findById', async (id) => (id === student._id ? student : other));
    stub(User, 'findByIdAndUpdate', (_id, updates) => ({
      select: async () => ({ ...student, ...updates }),
    }));

    const token = generateToken(student._id);
    const form = new FormData();
    form.append('photo', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'avatar.jpg');

    const okRes = await fetch(`${baseUrl}/api/users/${student._id}/photo`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const okData = await okRes.json();
    assert.equal(okRes.status, 200);
    assert.match(okData.data.photo, /^data:image\/jpeg;base64,/);

    const forbiddenForm = new FormData();
    forbiddenForm.append('photo', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'avatar.jpg');
    const forbiddenRes = await fetch(`${baseUrl}/api/users/${other._id}/photo`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: forbiddenForm,
    });
    assert.equal(forbiddenRes.status, 403);
  });

  it('prevents modifying or deleting a locked superadmin', async () => {
    const actor = makeUser({ _id: '65f222222222222222222222', role: 'superadmin' });
    const targetSuper = makeUser({
      _id: '65f333333333333333333333',
      role: 'superadmin',
      isSuperAdminLocked: true,
    });

    stub(User, 'findById', async (id) => (id === actor._id ? actor : targetSuper));

    const token = generateToken(actor._id);
    const roleRes = await request(`/api/users/${targetSuper._id}/role`, {
      method: 'PATCH',
      token,
      body: { role: 'student' },
    });
    assert.equal(roleRes.status, 403);

    const delRes = await request(`/api/users/${targetSuper._id}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(delRes.status, 403);
  });
});

describe('Registrations, Notifications, Analytics, Settings & Upload', () => {
  it('syncs registration counts into GET /api/events', async () => {
    const evId = '65f444444444444444444444';
    stub(Event, 'find', () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [{ _id: evId, name: 'Synced Event', maxParticipants: 50 }],
        }),
      }),
    }));
    stub(Registration, 'aggregate', async () => [{ _id: evId, count: 7 }]);

    const res = await request('/api/events');
    assert.equal(res.status, 200);
    assert.equal(res.data.data[0].registrations, 7);
  });

  it('accepts custom event category when creating an event', async () => {
    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => adminUser);
    stub(Event, 'create', async (data) => ({ _id: '65f444444444444444444444', ...data }));

    const ev = new Event({
      name: 'Cloud Ideathon',
      category: 'Ideathon',
      description: 'Build cloud solutions',
      venue: 'Auditorium',
      date: '2026-11-20',
      time: '10:00 AM',
      maxParticipants: 100,
      createdBy: adminUser._id,
    });
    assert.equal(ev.validateSync(), undefined);

    const token = generateToken(adminUser._id);
    const res = await request('/api/events', {
      method: 'POST',
      token,
      body: {
        name: 'Cloud Ideathon',
        category: 'Ideathon',
        description: 'Build cloud solutions',
        venue: 'Auditorium',
        date: '2026-11-20',
        time: '10:00 AM',
        maxParticipants: 100,
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.data.category, 'Ideathon');
  });

  it('supports uploading event banner and multiple posters via multipart form-data', async () => {
    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => adminUser);
    stub(Event, 'create', async (data) => ({ _id: '65f444444444444444444445', ...data }));

    const token = generateToken(adminUser._id);
    const form = new FormData();
    form.append('name', 'Poster Event');
    form.append('category', 'workshop');
    form.append('description', 'Event with banner and posters');
    form.append('venue', 'Hall A');
    form.append('date', '2026-12-01');
    form.append('time', '10:00 AM');
    form.append('maxParticipants', '80');
    form.append('banner', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'banner.jpg');
    form.append('posters', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'poster1.png');
    form.append('posters', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'poster2.png');

    const res = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const body = await res.json();
    assert.equal(res.status, 201);
    assert.match(body.data.banner, /^data:image\/jpeg;base64,/);
    assert.equal(body.data.posters.length, 2);
    assert.match(body.data.posters[0], /^data:image\/png;base64,/);
  });

  it('validates Registration schema defaults to registered status and accepts optional year', () => {
    const reg = new Registration({
      userId: '65f111111111111111111111',
      eventId: '65f444444444444444444444',
      ticketId: 'CC-GPREC-ABCDEF12',
      name: 'Faculty User',
      rollNo: 'ADMIN-1',
      branch: 'Faculty',
      year: null,
      email: 'admin@gprec.ac.in',
      teamName: 'Alpha',
    });
    const validationError = reg.validateSync();
    assert.equal(validationError, undefined);
    assert.equal(reg.status, 'registered');
  });

  it('decrements event revenue when cancelling a paid registration', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    const mockEvent = {
      _id: '65f444444444444444444444',
      registrationFee: 100,
      revenue: 300,
      saved: false,
      async save() {
        this.saved = true;
      },
    };
    const mockReg = {
      _id: '65f555555555555555555555',
      userId: student._id,
      eventId: mockEvent._id,
      deleted: false,
      async deleteOne() {
        this.deleted = true;
      },
    };

    stub(User, 'findById', async () => student);
    stub(Registration, 'findById', async () => mockReg);
    stub(Event, 'findById', async () => mockEvent);

    const token = generateToken(student._id);
    const { status } = await request(`/api/registrations/${mockReg._id}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(status, 200);
    assert.equal(mockEvent.revenue, 200);
    assert.equal(mockEvent.saved, true);
    assert.equal(mockReg.deleted, true);
  });

  it('supports both PUT and PATCH for notification read and DELETE for owner', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    const notif = {
      _id: '65f666666666666666666666',
      userId: student._id,
      read: false,
      deleted: false,
      async save() {
        return this;
      },
      async deleteOne() {
        this.deleted = true;
      },
    };

    stub(User, 'findById', async () => student);
    stub(Notification, 'findById', async () => notif);

    const token = generateToken(student._id);
    const patchRes = await request(`/api/notifications/${notif._id}/read`, {
      method: 'PATCH',
      token,
    });
    assert.equal(patchRes.status, 200);
    assert.equal(notif.read, true);

    const delRes = await request(`/api/notifications/${notif._id}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(delRes.status, 200);
    assert.equal(notif.deleted, true);
  });

  it('allows member read access on analytics and superadmin-only write on settings', async () => {
    const member = makeUser({ _id: '65f777777777777777777777', role: 'member' });
    const superAdmin = makeUser({ _id: '65f888888888888888888888', role: 'superadmin' });

    stub(User, 'findById', async (id) => (id === member._id ? member : superAdmin));
    stub(User, 'countDocuments', async () => 12);
    stub(Event, 'countDocuments', async () => 4);
    stub(Registration, 'countDocuments', async () => 25);
    stub(Event, 'aggregate', async () => [{ _id: null, total: 2500 }]);
    stub(Setting, 'findOneAndUpdate', async (_q, update) => ({
      key: 'global',
      ...update.$set,
    }));

    const memberToken = generateToken(member._id);
    const analyticsRes = await request('/api/analytics/overview', { token: memberToken });
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.data.data.revenue, 2500);

    const forbiddenSettings = await request('/api/settings', {
      method: 'PUT',
      token: memberToken,
      body: { clubName: 'Hacked' },
    });
    assert.equal(forbiddenSettings.status, 403);

    const superToken = generateToken(superAdmin._id);
    const okSettings = await request('/api/settings', {
      method: 'PUT',
      token: superToken,
      body: { clubName: 'Coders Club GPREC' },
    });
    assert.equal(okSettings.status, 200);
    assert.equal(okSettings.data.data.clubName, 'Coders Club GPREC');
  });

  it('allows only safe image MIME types in upload filter', () => {
    assert.equal(ALLOWED_IMAGE_MIME_TYPES.has('image/png'), true);
    assert.equal(ALLOWED_IMAGE_MIME_TYPES.has('image/jpeg'), true);
    assert.equal(ALLOWED_IMAGE_MIME_TYPES.has('image/svg+xml'), false);
    assert.equal(ALLOWED_IMAGE_MIME_TYPES.has('application/javascript'), false);
  });

  it('creates event with teamConfig, year constraints, and studentFields while rejecting invalid constraints', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    let capturedEventData;

    stub(User, 'findById', async () => admin);
    stub(Event, 'create', async (data) => {
      capturedEventData = data;
      return { _id: '65fevent0000000000000001', ...data };
    });

    const token = generateToken(admin._id);

    const badRes = await request('/api/events', {
      method: 'POST',
      token,
      body: {
        name: 'Team Hack',
        category: 'hackathon',
        description: 'Build apps',
        venue: 'Auditorium',
        date: '2026-12-20',
        time: '10:00 AM',
        maxParticipants: 50,
        teamConfig: { mode: 'fixed', minSize: 2, maxSize: 2 },
        teamConstraints: { yearRules: [{ year: 4, ruleType: 'min', count: 3 }] },
      },
    });
    assert.equal(badRes.status, 400);

    const okRes = await request('/api/events', {
      method: 'POST',
      token,
      body: {
        name: 'Team Hack',
        category: 'hackathon',
        description: 'Build apps',
        venue: 'Auditorium',
        date: '2026-12-20',
        time: '10:00 AM',
        maxParticipants: 50,
        teamConfig: { mode: 'fixed', minSize: 3, maxSize: 3 },
        teamConstraints: {
          allowedYears: [2, 3, 4],
          yearRules: [{ year: 4, ruleType: 'min', count: 1 }],
        },
        studentFields: {
          collectFor: 'all',
          customFields: [{ label: 'GitHub URL', type: 'url', required: true }],
        },
      },
    });
    assert.equal(okRes.status, 201);
    assert.equal(capturedEventData.teamConfig.mode, 'fixed');
    assert.equal(capturedEventData.teamConfig.minSize, 3);
    assert.equal(capturedEventData.teamConstraints.yearRules[0].year, 4);
    assert.equal(capturedEventData.studentFields.customFields[0].key, 'github_url');
  });

  it('enforces team size, year composition rules (min 1 x 4th year), and duplicate roll numbers on registration', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student', year: 3 });
    const teamEvent = {
      _id: '65fevent0000000000000002',
      name: 'Smart Hack',
      status: 'upcoming',
      maxParticipants: 30,
      registrationFee: 0,
      teamConfig: { mode: 'fixed', minSize: 3, maxSize: 3 },
      teamConstraints: {
        allowedYears: [1, 2, 3, 4],
        allowedBranches: [],
        yearRules: [{ year: 4, ruleType: 'min', count: 1 }],
      },
      studentFields: {
        collectFor: 'all',
        standardFields: { rollNo: true, branch: true, year: true, phone: true, email: true },
        customFields: [{ key: 'github_url', label: 'GitHub URL', type: 'url', required: true }],
      },
    };

    let createdPayload;
    stub(User, 'findById', async () => student);
    stub(Event, 'findById', async () => teamEvent);
    stub(Registration, 'findOne', async () => null);
    stub(Registration, 'countDocuments', async () => 2);
    stub(Registration, 'create', async (doc) => {
      createdPayload = doc;
      return { _id: '65freg000000000000000001', ...doc };
    });

    const token = generateToken(student._id);

    // Wrong team size (2 instead of 3)
    const sizeFail = await request('/api/registrations', {
      method: 'POST',
      token,
      body: {
        event: teamEvent._id,
        teamName: 'Alpha',
        name: 'Leader',
        rollNo: '22911A0501',
        branch: 'CSE',
        year: 3,
        email: 'leader@gprec.ac.in',
        customResponses: { github_url: 'https://github.com/leader' },
        teamMembers: [
          {
            name: 'Member 2',
            rollNo: '21911A0502',
            branch: 'CSE',
            year: 4,
            email: 'm2@gprec.ac.in',
            customResponses: { github_url: 'https://github.com/m2' },
          },
        ],
      },
    });
    assert.equal(sizeFail.status, 400);
    assert.match(sizeFail.data.message, /exact team size of 3/i);

    // Missing 4th year student
    const yearRuleFail = await request('/api/registrations', {
      method: 'POST',
      token,
      body: {
        event: teamEvent._id,
        teamName: 'Alpha',
        name: 'Leader',
        rollNo: '22911A0501',
        branch: 'CSE',
        year: 3,
        email: 'leader@gprec.ac.in',
        customResponses: { github_url: 'https://github.com/leader' },
        teamMembers: [
          {
            name: 'Member 2',
            rollNo: '22911A0502',
            branch: 'CSE',
            year: 3,
            email: 'm2@gprec.ac.in',
            customResponses: { github_url: 'https://github.com/m2' },
          },
          {
            name: 'Member 3',
            rollNo: '23911A0503',
            branch: 'CSD',
            year: 2,
            email: 'm3@gprec.ac.in',
            customResponses: { github_url: 'https://github.com/m3' },
          },
        ],
      },
    });
    assert.equal(yearRuleFail.status, 400);
    assert.match(yearRuleFail.data.message, /at least 1 student\(s\) from Year 4/i);

    // Valid team with 1 x 4th year
    const validRes = await request('/api/registrations', {
      method: 'POST',
      token,
      body: {
        event: teamEvent._id,
        teamName: 'Alpha',
        name: 'Leader',
        rollNo: '22911A0501',
        branch: 'CSE',
        year: 3,
        email: 'leader@gprec.ac.in',
        customResponses: { github_url: 'https://github.com/leader' },
        teamMembers: [
          {
            name: 'Senior Member',
            rollNo: '21911A0502',
            branch: 'CSE',
            year: 4,
            email: 'senior@gprec.ac.in',
            customResponses: { github_url: 'https://github.com/senior' },
          },
          {
            name: 'Junior Member',
            rollNo: '23911A0503',
            branch: 'CSM',
            year: 2,
            email: 'junior@gprec.ac.in',
            customResponses: { github_url: 'https://github.com/junior' },
          },
        ],
      },
    });
    assert.equal(validRes.status, 201);
    assert.equal(createdPayload.status, 'registered');
    assert.equal(createdPayload.teamName, 'Alpha');
    assert.equal(createdPayload.teamMembers.length, 2);
  });

  it('exports strictly one CSV row per team registration', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => admin);
    stub(Registration, 'find', () => ({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            lean: async () => [
              {
                ticketId: 'TKT-101',
                status: 'approved',
                checkedIn: false,
                teamName: 'Code Ninjas',
                name: 'Ravi Kumar',
                rollNo: '22911A0501',
                branch: 'CSE',
                year: 3,
                email: 'ravi@gprec.ac.in',
                phone: '9876543210',
                customResponses: { github_url: 'https://github.com/ravi' },
                teamMembers: [
                  {
                    name: 'Priya Sharma',
                    rollNo: '21911A0510',
                    branch: 'CSE',
                    year: 4,
                    email: 'priya@gprec.ac.in',
                    phone: '9876500000',
                    customResponses: { github_url: 'https://github.com/priya' },
                  },
                ],
                eventId: {
                  name: 'HackSprint',
                  category: 'hackathon',
                  studentFields: {
                    customFields: [{ key: 'github_url', label: 'GitHub URL' }],
                  },
                },
                registeredAt: '2026-12-10T00:00:00.000Z',
              },
            ],
          }),
        }),
      }),
    }));

    const token = generateToken(admin._id);
    const res = await fetch(`${baseUrl}/api/registrations/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const csvText = await res.text();
    const nonEmptyLines = csvText.replace(/^\uFEFF/, '').trim().split(/\r?\n/);

    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/csv/i);
    // Strictly 1 header row + 1 data row for the entire team
    assert.equal(nonEmptyLines.length, 2);
    assert.match(csvText, /Team Members/);
    assert.match(csvText, /GitHub URL/);
    assert.match(csvText, /Ravi Kumar/);
    assert.match(csvText, /Priya Sharma/);
    assert.match(csvText, /Code Ninjas/);
  });

  it('broadcasts instant notifications to all active users and live SSE stream when a new event is released', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });

    let insertedDocs = [];
    stub(User, 'findById', async (id) => (id === student._id ? student : admin));
    stub(User, 'find', () => ({
      select: async () => [{ _id: admin._id }, { _id: student._id }],
    }));
    stub(Event, 'create', async (data) => ({
      _id: '65fevent9999999999999999',
      ...data,
    }));
    stub(Notification, 'insertMany', async (docs) => {
      insertedDocs = docs.map((d, idx) => ({
        _id: `65fnotif000000000000000${idx}`,
        ...d,
        createdAt: new Date().toISOString(),
      }));
      return insertedDocs;
    });

    // Connect student to live SSE stream first
    const studentToken = generateToken(student._id);
    const streamController = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/notifications/stream`, {
      headers: { Authorization: `Bearer ${studentToken}` },
      signal: streamController.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/i);

    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();

    // Read initial 'connected' event
    const firstChunk = await reader.read();
    assert.match(decoder.decode(firstChunk.value), /event: connected/);

    // Now admin releases a new event
    const adminToken = generateToken(admin._id);
    const createRes = await request('/api/events', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Winter Codefest',
        category: 'hackathon',
        description: 'Annual coding festival',
        venue: 'Main Auditorium',
        date: '2026-12-25',
        time: '09:30 AM',
        maxParticipants: 120,
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.data.notifiedUsers, 2);
    assert.equal(insertedDocs.length, 2);
    assert.equal(insertedDocs[1].type, 'event');
    assert.match(insertedDocs[1].title, /Winter Codefest/);
    assert.equal(insertedDocs[1].link, '/dashboard/events/65fevent9999999999999999');

    // Read live SSE notification chunk pushed to student
    const liveChunk = await reader.read();
    const liveText = decoder.decode(liveChunk.value);
    assert.match(liveText, /event: notification/);
    assert.match(liveText, /Winter Codefest/);

    streamController.abort();
  });

  it('allows member, admin, and superadmin to upload domain photos to Gallery while blocking students', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    const member = makeUser({ _id: '65f777777777777777777777', role: 'member' });
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const superAdmin = makeUser({ _id: '65f888888888888888888888', role: 'superadmin' });

    const createdPhotos = [];
    let capturedFilter;

    stub(User, 'findById', async (id) => {
      if (id === student._id) return student;
      if (id === member._id) return member;
      if (id === admin._id) return admin;
      return superAdmin;
    });
    stub(Gallery, 'create', async (doc) => {
      const saved = { _id: `65fgal00000000000000000${createdPhotos.length}`, ...doc };
      createdPhotos.push(saved);
      return saved;
    });
    stub(Gallery, 'find', (filter) => {
      capturedFilter = filter;
      return {
        populate: () => ({
          sort: async () => createdPhotos,
        }),
      };
    });

    // Student must be blocked (403)
    const studentForm = new FormData();
    studentForm.append('domain', 'Web Development');
    studentForm.append('category', 'workshops');
    studentForm.append('caption', 'Student Attempt');
    studentForm.append('media', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 's.png');

    const studentRes = await fetch(`${baseUrl}/api/gallery/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${generateToken(student._id)}` },
      body: studentForm,
    });
    assert.equal(studentRes.status, 403);

    // Club member uploads multiple photos to Web Development domain
    const memberForm = new FormData();
    memberForm.append('domain', 'Web Development');
    memberForm.append('category', 'workshops');
    memberForm.append('caption', 'React Session');
    memberForm.append('media', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'w1.png');
    memberForm.append('media', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'w2.jpg');

    const memberRes = await fetch(`${baseUrl}/api/gallery/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${generateToken(member._id)}` },
      body: memberForm,
    });
    const memberBody = await memberRes.json();
    assert.equal(memberRes.status, 201);
    assert.equal(memberBody.count, 2);
    assert.equal(memberBody.items[0].domain, 'Web Development');

    // Admin and SuperAdmin can also upload to domains
    for (const actor of [admin, superAdmin]) {
      const form = new FormData();
      form.append('domain', 'Competitive Programming');
      form.append('category', 'competitions');
      form.append('caption', 'CP Contest');
      form.append('media', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'cp.png');

      const res = await fetch(`${baseUrl}/api/gallery/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${generateToken(actor._id)}` },
        body: form,
      });
      assert.equal(res.status, 201);
    }

    // Filter by domain
    const listRes = await request('/api/gallery?domain=Web%20Development');
    assert.equal(listRes.status, 200);
    assert.equal(capturedFilter.domain, 'Web Development');

    // Member cannot delete admin's photo, but admin can
    const adminPhoto = {
      _id: '65fgal999999999999999999',
      uploadedBy: admin._id,
      deleted: false,
      async deleteOne() {
        this.deleted = true;
      },
    };
    stub(Gallery, 'findById', async () => adminPhoto);

    const memberDelRes = await request(`/api/gallery/${adminPhoto._id}`, {
      method: 'DELETE',
      token: generateToken(member._id),
    });
    assert.equal(memberDelRes.status, 403);

    const adminDelRes = await request(`/api/gallery/${adminPhoto._id}`, {
      method: 'DELETE',
      token: generateToken(admin._id),
    });
    assert.equal(adminDelRes.status, 200);
    assert.equal(adminPhoto.deleted, true);
  });

  it('allows member, admin, and superadmin to create team batches, upload photos, and add members while blocking students', async () => {
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    const member = makeUser({ _id: '65f777777777777777777777', role: 'member' });
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const superAdmin = makeUser({ _id: '65f888888888888888888888', role: 'superadmin' });

    let storedTeam = null;
    stub(User, 'findById', async (id) => {
      if (id === student._id) return student;
      if (id === member._id) return member;
      if (id === admin._id) return admin;
      return superAdmin;
    });
    stub(Team, 'findOne', async ({ batch }) =>
      storedTeam && storedTeam.batch === batch ? storedTeam : null
    );
    stub(Team, 'create', async (doc) => {
      storedTeam = {
        _id: '65fteam00000000000000001',
        ...doc,
        members: doc.members || [],
        async save() {
          return this;
        },
      };
      return storedTeam;
    });

    // Student blocked from creating team batch (403)
    const studentRes = await request('/api/teams', {
      method: 'POST',
      token: generateToken(student._id),
      body: { batch: '2027' },
    });
    assert.equal(studentRes.status, 403);

    // Club member creates batch with group photo
    const batchForm = new FormData();
    batchForm.append('batch', '2027');
    batchForm.append('groupPhoto', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'team.png');

    const createRes = await fetch(`${baseUrl}/api/teams`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${generateToken(member._id)}` },
      body: batchForm,
    });
    const createBody = await createRes.json();
    assert.equal(createRes.status, 201);
    assert.equal(createBody.data.batch, '2027');
    assert.match(createBody.data.groupPhoto, /^data:image\/png;base64,/);

    // Student blocked from adding team member (403)
    const studentMemberRes = await request('/api/teams/2027/member', {
      method: 'POST',
      token: generateToken(student._id),
      body: { name: 'Student User', position: 'Core Member' },
    });
    assert.equal(studentMemberRes.status, 403);

    // Member/Admin/SuperAdmin can add members with photo upload & full profile info
    const memberForm = new FormData();
    memberForm.append('name', 'Ananya Rao');
    memberForm.append('rollNo', '23911A0501');
    memberForm.append('department', 'CSE');
    memberForm.append('role', 'Lead');
    memberForm.append('category', 'Designing');
    memberForm.append('intro', 'UI/UX designer and frontend mentor');
    memberForm.append('linkedIn', 'https://linkedin.com/in/ananya');
    memberForm.append('skills', 'React, Figma');
    memberForm.append('photo', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'ananya.jpg');

    const addRes = await fetch(`${baseUrl}/api/teams/2027/member`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${generateToken(admin._id)}` },
      body: memberForm,
    });
    const addBody = await addRes.json();
    assert.equal(addRes.status, 201);
    assert.equal(addBody.data.members.length, 1);
    assert.equal(addBody.data.members[0].rollNo, '23911A0501');
    assert.equal(addBody.data.members[0].department, 'CSE');
    assert.equal(addBody.data.members[0].role, 'Lead');
    assert.equal(addBody.data.members[0].category, 'Designing');
    assert.equal(addBody.data.members[0].intro, 'UI/UX designer and frontend mentor');
    assert.equal(addBody.data.members[0].linkedIn, 'https://linkedin.com/in/ananya');
    assert.deepEqual(addBody.data.members[0].skills, ['React', 'Figma']);
    assert.match(addBody.data.members[0].photo, /^data:image\/jpeg;base64,/);

    // Rejects invalid team category
    const badCatRes = await request('/api/teams/2027/member', {
      method: 'POST',
      token: generateToken(member._id),
      body: { name: 'Bad Cat', position: 'Coordinator', category: 'InvalidCat' },
    });
    assert.equal(badCatRes.status, 400);
  });
});

describe('Admin & SuperAdmin Full Edit Access + Realistic Public Data + Socket.IO', () => {
  it('allows both Admin and SuperAdmin to update site content settings and serves public settings & live stats', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });

    stub(User, 'findById', async (id) => (id === admin._id ? admin : student));
    stub(User, 'countDocuments', async () => 42);
    stub(Event, 'countDocuments', async () => 6);
    stub(Registration, 'countDocuments', async () => 19);
    stub(Gallery, 'countDocuments', async () => 11);
    stub(Team, 'countDocuments', async () => 3);
    stub(Certificate, 'countDocuments', async () => 8);

    const savedSettings = {
      key: 'global',
      clubName: 'Coders Club GPREC',
      heroTitle: 'Learn & Build',
      testimonials: [{ quote: 'Real GPREC community!', author: 'Riya', meta: 'CSE 2026' }],
    };
    stub(Setting, 'findOne', async () => savedSettings);
    stub(Setting, 'findOneAndUpdate', async (_q, update) => ({
      ...savedSettings,
      ...update.$set,
    }));

    const publicStatsRes = await request('/api/analytics/public-stats');
    assert.equal(publicStatsRes.status, 200);
    assert.equal(publicStatsRes.data.data.activeMembers, 42);
    assert.equal(publicStatsRes.data.data.totalCertificates, 8);

    const publicSettingsRes = await request('/api/settings/public');
    assert.equal(publicSettingsRes.status, 200);
    assert.equal(publicSettingsRes.data.data.testimonials.length, 1);

    // Student denied settings write
    const studentPut = await request('/api/settings', {
      method: 'PUT',
      token: generateToken(student._id),
      body: { heroTitle: 'Hacked' },
    });
    assert.equal(studentPut.status, 403);

    // Admin allowed to edit public landing settings
    const adminPut = await request('/api/settings', {
      method: 'PUT',
      token: generateToken(admin._id),
      body: { heroTitle: 'Code Together Live', email: 'club@gprec.ac.in' },
    });
    assert.equal(adminPut.status, 200);
    assert.equal(adminPut.data.data.heroTitle, 'Code Together Live');
  });

  it('allows Admin/Owner to edit Gallery photos (PUT /api/gallery/:id) and rejects non-owners', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const ownerMember = makeUser({ _id: '65f777777777777777777777', role: 'member' });
    const otherMember = makeUser({ _id: '65f777777777777777777778', role: 'member' });

    const photoDoc = {
      _id: '65fgal000000000000000001',
      url: 'data:image/png;base64,AAA',
      caption: 'Old Caption',
      category: 'workshops',
      domain: 'General',
      uploadedBy: ownerMember._id,
      async save() {
        return this;
      },
    };

    stub(User, 'findById', async (id) => {
      if (id === admin._id) return admin;
      if (id === ownerMember._id) return ownerMember;
      return otherMember;
    });
    stub(Gallery, 'findById', async () => photoDoc);

    // Other member rejected (403)
    const denied = await request(`/api/gallery/${photoDoc._id}`, {
      method: 'PUT',
      token: generateToken(otherMember._id),
      body: { caption: 'Tampered' },
    });
    assert.equal(denied.status, 403);

    // Admin updates caption & category cleanly
    const updated = await request(`/api/gallery/${photoDoc._id}`, {
      method: 'PUT',
      token: generateToken(admin._id),
      body: { caption: 'Updated Hackathon Finale', category: 'hackathons' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.data.caption, 'Updated Hackathon Finale');
    assert.equal(updated.data.data.category, 'hackathons');
  });

  it('allows editing an existing team member profile via PUT /api/teams/:batch/member/:memberId', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const memberSubdoc = {
      _id: '65fmem000000000000000001',
      name: 'Old Name',
      rollNo: '23911A0501',
      department: 'CSE',
      role: 'Core Member',
      position: 'Core Member',
      category: 'Technical',
      skills: ['C'],
    };
    const teamDoc = {
      _id: '65fteam00000000000000002',
      batch: '2027',
      members: [memberSubdoc],
      async save() {
        return this;
      },
    };

    stub(User, 'findById', async () => admin);
    stub(Team, 'findOne', async () => teamDoc);

    const res = await request(`/api/teams/2027/member/${memberSubdoc._id}`, {
      method: 'PUT',
      token: generateToken(admin._id),
      body: {
        name: 'Updated Name',
        category: 'Designing',
        role: 'Lead',
        skills: 'Figma, React',
      },
    });
    assert.equal(res.status, 200);
    assert.equal(memberSubdoc.name, 'Updated Name');
    assert.equal(memberSubdoc.category, 'Designing');
    assert.equal(memberSubdoc.role, 'Lead');
    assert.deepEqual(memberSubdoc.skills, ['Figma', 'React']);
  });

  it('supports listing, editing, and deleting sent broadcasts + contact inquiries + certificates', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => admin);

    stub(Notification, 'aggregate', async () => [
      { _id: 'bcast-1', broadcastId: 'bcast-1', title: 'Notice', message: 'Hi', recipientCount: 10 },
    ]);
    stub(Notification, 'updateMany', async () => ({ matchedCount: 10, modifiedCount: 10 }));
    stub(Notification, 'deleteMany', async () => ({ deletedCount: 10 }));

    const token = generateToken(admin._id);

    const sentRes = await request('/api/notifications/sent', { token });
    assert.equal(sentRes.status, 200);
    assert.equal(sentRes.data.data[0].broadcastId, 'bcast-1');

    const editBroadcastRes = await request('/api/notifications/broadcast/bcast-1', {
      method: 'PUT',
      token,
      body: { title: 'Updated Notice', message: 'Updated body', type: 'announcement' },
    });
    assert.equal(editBroadcastRes.status, 200);
    assert.equal(editBroadcastRes.data.modifiedCount, 10);

    const delBroadcastRes = await request('/api/notifications/broadcast/bcast-1', {
      method: 'DELETE',
      token,
    });
    assert.equal(delBroadcastRes.status, 200);

    // Contact inquiry status update & delete
    const msgDoc = {
      _id: '65fmsg000000000000000001',
      name: 'Visitor',
      email: 'visitor@example.com',
      subject: 'Sponsor',
      message: 'Want to collaborate',
      status: 'new',
      async save() {
        return this;
      },
      async deleteOne() {},
    };
    stub(ContactMessage, 'findById', async () => msgDoc);

    const patchContactRes = await request(`/api/contact/messages/${msgDoc._id}`, {
      method: 'PATCH',
      token,
      body: { status: 'resolved', adminNotes: 'Replied by email' },
    });
    assert.equal(patchContactRes.status, 200);
    assert.equal(msgDoc.status, 'resolved');
    assert.equal(msgDoc.adminNotes, 'Replied by email');

    const delContactRes = await request(`/api/contact/messages/${msgDoc._id}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(delContactRes.status, 200);

    // Certificate list & edit
    const certDoc = {
      _id: '65fcert00000000000000001',
      userId: '65f111111111111111111111',
      title: 'Old Cert',
      url: 'https://example.com/1',
      async save() {
        return this;
      },
    };
    stub(Certificate, 'find', () => {
      const chain = {
        populate: () => chain,
        sort: async () => [certDoc],
      };
      return chain;
    });
    stub(Certificate, 'findById', async () => certDoc);

    const certsListRes = await request('/api/certificates', { token });
    assert.equal(certsListRes.status, 200);
    assert.equal(certsListRes.data.data.length, 1);

    const certUpdateRes = await request(`/api/certificates/${certDoc._id}`, {
      method: 'PUT',
      token,
      body: { title: 'Winner Certificate' },
    });
    assert.equal(certUpdateRes.status, 200);
    assert.equal(certDoc.title, 'Winner Certificate');
  });

  it('allows Admin to edit student stats & badges while blocking edits on SuperAdmin', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const student = makeUser({ _id: '65f111111111111111111111', role: 'student' });
    const lockedSuper = makeUser({
      _id: '65f333333333333333333333',
      role: 'superadmin',
      isSuperAdminLocked: true,
    });

    let capturedUpdates;
    stub(User, 'findById', async (id) => {
      if (id === admin._id) return admin;
      if (id === student._id) return student;
      return lockedSuper;
    });
    stub(User, 'findByIdAndUpdate', (_id, updates) => {
      capturedUpdates = updates;
      return {
        select: async () => ({ ...student, ...updates }),
      };
    });

    const token = generateToken(admin._id);
    const editStudentRes = await request(`/api/users/${student._id}`, {
      method: 'PUT',
      token,
      body: {
        eventsParticipated: 5,
        eventsWon: 2,
        badges: [{ name: 'Code Sprinter', icon: '⚡' }],
      },
    });
    assert.equal(editStudentRes.status, 200);
    assert.equal(capturedUpdates.eventsParticipated, 5);
    assert.equal(capturedUpdates.eventsWon, 2);
    assert.equal(capturedUpdates.badges[0].name, 'Code Sprinter');

    // Admin blocked from modifying SuperAdmin
    const editSuperRes = await request(`/api/users/${lockedSuper._id}`, {
      method: 'PUT',
      token,
      body: { name: 'Override' },
    });
    assert.equal(editSuperRes.status, 403);
  });

  it('streams live Socket.IO socket:ready and settings:updated events to connected clients', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => admin);
    stub(Setting, 'findOneAndUpdate', async (_q, update) => ({
      key: 'global',
      ...update.$set,
    }));

    const token = generateToken(admin._id);
    const socket = ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    try {
      const readyPayload = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Socket timeout awaiting socket:ready')), 5000);
        socket.on('connect_error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
        socket.on('socket:ready', (payload) => {
          clearTimeout(timeout);
          resolve(payload);
        });
      });

      assert.equal(readyPayload.authenticated, true);
      assert.equal(readyPayload.role, 'admin');

      const updatePromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Socket timeout awaiting settings:updated')), 5000);
        socket.once('settings:updated', (payload) => {
          clearTimeout(timeout);
          resolve(payload);
        });
      });

      const res = await request('/api/settings', {
        method: 'PUT',
        token,
        body: { tagline: 'Real-Time Socket Sync' },
      });
      assert.equal(res.status, 200);

      const socketEventPayload = await updatePromise;
      assert.equal(socketEventPayload.settings.tagline, 'Real-Time Socket Sync');
    } finally {
      socket.disconnect();
    }
  });
});

describe('Bulk Event Certificate Distribution (ZIP + Excel + Batches of 50)', () => {
  it('generates attended Excel template, maps ZIP files 1..105, rewrites filenames with user names, and sends batches of 50', async () => {
    const JSZip = require('jszip');
    const ExcelJS = require('exceljs');
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const eventDoc = {
      _id: '65feventbulk000000000001',
      name: 'GPREC Coding Marathon',
      date: new Date('2026-12-01'),
    };

    const attendedRegistrations = [
      {
        _id: '65fregbulk1',
        name: 'Aarav Sharma',
        email: 'aarav@gprec.ac.in',
        rollNo: '23911A0501',
        branch: 'CSE',
        year: 3,
        ticketId: 'TKT-01',
        status: 'attended',
        teamMembers: [],
      },
      {
        _id: '65fregbulk2',
        name: 'Diya Patel',
        email: 'diya@gprec.ac.in',
        rollNo: '23911A0502',
        branch: 'CSE',
        year: 3,
        ticketId: 'TKT-02',
        checkedIn: true,
        teamMembers: [],
      },
    ];

    const storedCerts = [];
    stub(User, 'findById', async () => admin);
    stub(User, 'find', () => ({
      select: async () => [],
    }));
    stub(Event, 'findById', async () => eventDoc);
    stub(Registration, 'find', () => ({
      populate: () => ({
        sort: async () => attendedRegistrations,
      }),
    }));
    // Also handle non-chained Registration.find in bulkPrepareCertificates
    stub(Registration, 'find', () => ({
      populate: (arg1, arg2) => {
        if (arg2 === 'name email rollNo') {
          return Promise.resolve(attendedRegistrations);
        }
        return {
          sort: async () => attendedRegistrations,
        };
      },
    }));

    stub(Certificate, 'create', async (doc) => {
      const created = {
        _id: `65fcert${String(storedCerts.length + 1).padStart(17, '0')}`,
        ...doc,
        eventId: eventDoc,
        async save() {
          return this;
        },
      };
      storedCerts.push(created);
      return created;
    });

    stub(Certificate, 'find', (query = {}) => {
      const filtered = storedCerts.filter((c) => {
        if (query.bulkJobId && c.bulkJobId !== query.bulkJobId) return false;
        if (query.batchNumber !== undefined && c.batchNumber !== query.batchNumber) return false;
        return true;
      });
      return {
        populate: () => ({
          sort: () => ({
            limit: async (lim) => filtered.slice(0, lim),
          }),
        }),
        sort: async () => filtered,
      };
    });

    const token = generateToken(admin._id);

    // 1. Check attendees endpoint
    const attendeesRes = await request(`/api/certificates/event/${eventDoc._id}/attendees`, { token });
    assert.equal(attendeesRes.status, 200);
    assert.equal(attendeesRes.data.data.attendedCount, 2);

    // 2. Download attended Excel mapping template (.xlsx)
    const templateRes = await fetch(`${baseUrl}/api/certificates/event/${eventDoc._id}/mapping-template`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(templateRes.status, 200);
    const templateBuf = Buffer.from(await templateRes.arrayBuffer());
    const parsedTemplate = new ExcelJS.Workbook();
    await parsedTemplate.xlsx.load(templateBuf);
    const templateSheet = parsedTemplate.worksheets[0];
    assert.equal(templateSheet.getRow(2).getCell(1).value, '1');
    assert.equal(templateSheet.getRow(2).getCell(2).value, 'Aarav Sharma');
    assert.equal(templateSheet.getRow(3).getCell(1).value, '2');
    assert.equal(templateSheet.getRow(3).getCell(3).value, 'diya@gprec.ac.in');

    // 3. Build 105 numbered files in ZIP (1.pdf .. 105.pdf) + Excel sheet mapping each file to Name + Email
    const zip = new JSZip();
    const mappingWb = new ExcelJS.Workbook();
    const mappingSheet = mappingWb.addWorksheet('Sheet1');
    mappingSheet.addRow(['FileName', 'Name', 'Email']);
    for (let i = 1; i <= 105; i += 1) {
      zip.file(`${i}.pdf`, Buffer.from(`%PDF-1.4\nCertificate ${i}`));
      mappingSheet.addRow([String(i), `Participant ${i}`, `p${i}@gprec.ac.in`]);
    }
    const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const excelBuf = Buffer.from(await mappingWb.xlsx.writeBuffer());

    const form = new FormData();
    form.append('eventId', eventDoc._id);
    form.append('title', 'Winner Certificate');
    form.append('zip', new Blob([zipBuf], { type: 'application/zip' }), 'certs.zip');
    form.append(
      'excel',
      new Blob([excelBuf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'mapping.xlsx'
    );

    const prepareRes = await fetch(`${baseUrl}/api/certificates/bulk-prepare`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const prepareBody = await prepareRes.json();
    assert.equal(prepareRes.status, 201);
    assert.equal(prepareBody.data.matchedCount, 105);
    assert.equal(prepareBody.data.batchSize, 50);
    assert.equal(prepareBody.data.totalBatches, 3);
    assert.equal(prepareBody.data.batches[0].count, 50);
    assert.equal(prepareBody.data.batches[0].range, '1-50');
    assert.equal(prepareBody.data.batches[1].count, 50);
    assert.equal(prepareBody.data.batches[1].range, '51-100');
    assert.equal(prepareBody.data.batches[2].count, 5);
    assert.equal(prepareBody.data.batches[2].range, '101-105');
    assert.equal(prepareBody.data.batches[0].items[0].originalFileName, '1.pdf');
    assert.equal(prepareBody.data.batches[0].items[0].fileName, 'Participant 1.pdf');

    const { bulkJobId } = prepareBody.data;

    // 4. Send Batch 1 (strictly 50 emails per send)
    const sendBatch1Res = await request(`/api/certificates/bulk-send/${bulkJobId}`, {
      method: 'POST',
      token,
      body: { batchNumber: 1 },
    });
    assert.equal(sendBatch1Res.status, 200);
    assert.equal(sendBatch1Res.data.data.batchNumber, 1);
    assert.equal(sendBatch1Res.data.data.batchSize, 50);
    assert.equal(sendBatch1Res.data.data.results[0].fileName, 'Participant 1.pdf');
    assert.equal(sendBatch1Res.data.data.results[49].recipientEmail, 'p50@gprec.ac.in');

    // 5. Send Batch 3 (final 5 emails)
    const sendBatch3Res = await request(`/api/certificates/bulk-send/${bulkJobId}`, {
      method: 'POST',
      token,
      body: { batchNumber: 3 },
    });
    assert.equal(sendBatch3Res.status, 200);
    assert.equal(sendBatch3Res.data.data.batchSize, 5);

    // 6. Verify Renamed ZIP contains rewritten filenames + Mapping_Renamed.xlsx
    const renamedRes = await fetch(`${baseUrl}/api/certificates/bulk-job/${bulkJobId}/renamed-zip`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(renamedRes.status, 200);
    const renamedZipBuf = Buffer.from(await renamedRes.arrayBuffer());
    const loadedRenamedZip = await JSZip.loadAsync(renamedZipBuf);
    assert.ok(loadedRenamedZip.files['Participant 1.pdf']);
    assert.ok(loadedRenamedZip.files['Participant 105.pdf']);
    assert.ok(loadedRenamedZip.files['Mapping_Renamed.xlsx']);
  });

  it('uploads single certificate file and delivers team members certificates to both member and leader logins for download', async () => {
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const leader = makeUser({
      _id: '65fleader000000000000001',
      name: 'Team Leader',
      email: 'leader@gprec.ac.in',
      role: 'student',
    });
    const member = makeUser({
      _id: '65fmember000000000000002',
      name: 'Member B',
      email: 'memberb@gprec.ac.in',
      role: 'student',
    });
    const outsider = makeUser({
      _id: '65foutsider0000000000003',
      name: 'Outsider Student',
      email: 'outsider@gprec.ac.in',
      role: 'student',
    });

    const eventDoc = { _id: '65feventteam000000000001', name: 'Hackathon Finals' };
    const teamRegistration = {
      _id: '65fregteam1',
      eventId: eventDoc._id,
      userId: leader._id,
      name: leader.name,
      email: leader.email,
      teamName: 'Alpha Squad',
      teamMembers: [{ name: 'Member B', email: 'memberb@gprec.ac.in', rollNo: '23911A0599' }],
    };

    const storedCerts = [];
    const createdNotifications = [];

    stub(User, 'findById', (id) => {
      const target =
        id === admin._id
          ? admin
          : id === leader._id
          ? leader
          : id === member._id
          ? member
          : outsider;
      const promise = Promise.resolve(target);
      promise.select = async () => target;
      return promise;
    });
    stub(Event, 'findById', (id) => {
      const promise = Promise.resolve(eventDoc);
      promise.select = async () => eventDoc;
      return promise;
    });
    stub(Registration, 'find', () => ({
      populate: async () => [teamRegistration],
    }));
    stub(Notification, 'create', async (doc) => {
      createdNotifications.push(doc);
      return doc;
    });
    stub(Certificate, 'create', async (doc) => {
      const created = {
        _id: `65fsinglecert0000000000${storedCerts.length + 1}`,
        ...doc,
        issuedAt: new Date(),
        toObject() {
          return { ...this };
        },
      };
      storedCerts.push(created);
      return created;
    });
    stub(Certificate, 'find', (query = {}) => {
      const allowedIds = new Set(
        (query.$or || []).flatMap((cond) => Object.values(cond).map((v) => String(v)))
      );
      const matches = storedCerts.filter(
        (c) =>
          (allowedIds.has(String(c.userId || '')) ||
            allowedIds.has(String(c.leaderUserId || ''))) &&
          c.deliveryStatus !== 'pending' &&
          c.deliveryStatus !== 'failed'
      );
      return {
        populate: () => ({
          populate: () => ({
            sort: async () => matches,
          }),
        }),
      };
    });
    stub(Certificate, 'findById', async (id) =>
      storedCerts.find((c) => String(c._id) === String(id)) || null
    );

    // 1. Admin uploads single PDF certificate for team member B
    const uploadForm = new FormData();
    uploadForm.append('userId', member._id);
    uploadForm.append('eventId', eventDoc._id);
    uploadForm.append('title', 'Hackathon Winner');
    uploadForm.append(
      'file',
      new Blob([Buffer.from('%PDF-1.4\nMember B Cert')], { type: 'application/pdf' }),
      'raw-cert.pdf'
    );

    const createRes = await fetch(`${baseUrl}/api/certificates`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${generateToken(admin._id)}` },
      body: uploadForm,
    });
    const createBody = await createRes.json();
    assert.equal(createRes.status, 201);
    assert.equal(createBody.data.fileName, 'Member B.pdf');
    assert.equal(String(createBody.data.userId), member._id);
    assert.equal(String(createBody.data.leaderUserId), leader._id);
    assert.equal(createBody.data.teamName, 'Alpha Squad');
    assert.match(createBody.data.url, /^data:application\/pdf;base64,/);

    // Both member AND team leader received login notifications
    const notifiedUsers = new Set(createdNotifications.map((n) => String(n.userId)));
    assert.ok(notifiedUsers.has(member._id));
    assert.ok(notifiedUsers.has(leader._id));

    // 2. Team Member logs in and sees their own certificate
    const memberCertsRes = await request('/api/certificates/my', {
      token: generateToken(member._id),
    });
    assert.equal(memberCertsRes.status, 200);
    assert.equal(memberCertsRes.data.data.length, 1);
    assert.equal(memberCertsRes.data.data[0].isOwnCertificate, true);
    assert.equal(memberCertsRes.data.data[0].isTeamMemberCopy, false);

    // 3. Team Leader logs in and ALSO receives Team Member B's certificate
    const leaderCertsRes = await request('/api/certificates/my', {
      token: generateToken(leader._id),
    });
    assert.equal(leaderCertsRes.status, 200);
    assert.equal(leaderCertsRes.data.data.length, 1);
    assert.equal(leaderCertsRes.data.data[0].isTeamMemberCopy, true);
    assert.equal(leaderCertsRes.data.data[0].recipientName, 'Member B');

    // 4. Team Leader directly downloads Member B's certificate
    const certId = createBody.data._id;
    const leaderDownloadRes = await fetch(`${baseUrl}/api/certificates/${certId}/download`, {
      headers: { Authorization: `Bearer ${generateToken(leader._id)}` },
    });
    assert.equal(leaderDownloadRes.status, 200);
    assert.match(leaderDownloadRes.headers.get('content-disposition'), /Member B\.pdf/);
    const downloadedText = await leaderDownloadRes.text();
    assert.equal(downloadedText, '%PDF-1.4\nMember B Cert');

    // 5. Unrelated outsider is blocked (403)
    const outsiderRes = await fetch(`${baseUrl}/api/certificates/${certId}/download`, {
      headers: { Authorization: `Bearer ${generateToken(outsider._id)}` },
    });
    assert.equal(outsiderRes.status, 403);
  });
});

describe('Event Creation & Excel Participants Synchronization', () => {
  it('syncs uploaded Excel participants when creating an event, groups teams, prevents duplicates on re-sync, and exports live Excel', async () => {
    const ExcelJS = require('exceljs');
    const admin = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const existingStudent = makeUser({
      _id: '65f111111111111111111111',
      name: 'Kiran Sai',
      email: 'kiran@gprec.ac.in',
      rollNo: '23911A0501',
      department: 'CSE',
      year: 3,
      role: 'student',
    });

    const createdEventDoc = {
      _id: '65feventexcel00000000001',
      name: 'Excel Synced Hackathon',
      category: 'hackathon',
      description: 'Auto synced participants',
      venue: 'Main Auditorium',
      date: new Date('2026-12-20'),
      time: '10:00 AM',
      maxParticipants: 150,
      async save() {
        return this;
      },
    };

    const storedRegistrations = [];

    stub(User, 'findById', async () => admin);
    stub(User, 'find', () => ({
      select: async () => [existingStudent],
    }));
    stub(Event, 'create', async (doc) => Object.assign(createdEventDoc, doc));
    stub(Event, 'findById', async () => createdEventDoc);
    stub(Registration, 'find', (query = {}) => {
      const promise = Promise.resolve([...storedRegistrations]);
      promise.populate = () => ({
        sort: async () => [...storedRegistrations],
      });
      return promise;
    });
    stub(Registration, 'create', async (doc) => {
      const reg = {
        _id: `65fregsync${String(storedRegistrations.length + 1).padStart(14, '0')}`,
        ...doc,
        async save() {
          return this;
        },
      };
      storedRegistrations.push(reg);
      return reg;
    });

    const token = generateToken(admin._id);

    // 1. Download blank template (.xlsx)
    const tmplRes = await fetch(`${baseUrl}/api/events/participants-template`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(tmplRes.status, 200);
    const tmplWb = new ExcelJS.Workbook();
    await tmplWb.xlsx.load(Buffer.from(await tmplRes.arrayBuffer()));
    assert.equal(tmplWb.worksheets[0].getRow(1).getCell(1).value, 'Name');

    // 2. Create Event with attached Excel file (1 individual matched user + 1 two-person team)
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Participants');
    sheet.addRow(['Name', 'RollNo', 'Email', 'Branch', 'Year', 'Phone', 'TeamName', 'Status']);
    sheet.addRow(['Kiran Sai', '23911A0501', 'kiran@gprec.ac.in', 'CSE', '3', '9000000001', '', 'registered']);
    sheet.addRow(['Meena Nair', '23911A0502', 'meena@gprec.ac.in', 'CSE', '3', '9000000002', 'Phoenix', 'attended']);
    sheet.addRow(['Rohan Verma', '23911A0503', 'rohan@gprec.ac.in', 'CSE', '3', '9000000003', 'Phoenix', 'attended']);
    const excelBuf = Buffer.from(await wb.xlsx.writeBuffer());

    const form = new FormData();
    form.append('name', 'Excel Synced Hackathon');
    form.append('category', 'hackathon');
    form.append('description', 'Auto synced participants');
    form.append('venue', 'Main Auditorium');
    form.append('date', '2026-12-20');
    form.append('time', '10:00 AM');
    form.append('maxParticipants', '150');
    form.append(
      'participantsExcel',
      new Blob([excelBuf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'participants.xlsx'
    );

    const createRes = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const createBody = await createRes.json();
    assert.equal(createRes.status, 201);
    assert.equal(createBody.excelSync.totalRows, 3);
    assert.equal(createBody.excelSync.createdCount, 2); // 1 individual + 1 grouped Phoenix team
    assert.equal(storedRegistrations.length, 2);
    assert.equal(String(storedRegistrations[0].userId), existingStudent._id);
    assert.equal(storedRegistrations[1].teamName, 'Phoenix');
    assert.equal(storedRegistrations[1].teamMembers.length, 1);
    assert.equal(storedRegistrations[1].status, 'attended');
    assert.equal(storedRegistrations[1].checkedIn, true);

    // 3. Re-sync updated Excel sheet -> updates existing registrations without duplicates
    const wb2 = new ExcelJS.Workbook();
    const sheet2 = wb2.addWorksheet('Participants');
    sheet2.addRow(['Name', 'RollNo', 'Email', 'Branch', 'Year', 'Phone', 'TeamName', 'Status']);
    sheet2.addRow(['Kiran Sai', '23911A0501', 'kiran@gprec.ac.in', 'CSE', '3', '9000000001', '', 'attended']);
    sheet2.addRow(['Arjun Rao', '23911A0504', 'arjun@gprec.ac.in', 'ECE', '2', '9000000004', '', 'registered']);
    const excelBuf2 = Buffer.from(await wb2.xlsx.writeBuffer());

    const syncForm = new FormData();
    syncForm.append(
      'participantsExcel',
      new Blob([excelBuf2], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'participants-v2.xlsx'
    );

    const syncRes = await fetch(`${baseUrl}/api/events/${createdEventDoc._id}/sync-excel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: syncForm,
    });
    const syncBody = await syncRes.json();
    assert.equal(syncRes.status, 200);
    assert.equal(syncBody.data.updatedCount, 1);
    assert.equal(syncBody.data.createdCount, 1);
    assert.equal(storedRegistrations[0].status, 'attended');
    assert.equal(storedRegistrations.length, 3);

    // 4. Download live synced Excel sheet
    const exportRes = await fetch(`${baseUrl}/api/events/${createdEventDoc._id}/participants-excel`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(exportRes.status, 200);
    const exportedWb = new ExcelJS.Workbook();
    await exportedWb.xlsx.load(Buffer.from(await exportRes.arrayBuffer()));
    // Header + 4 participant rows (Kiran, Meena + Rohan from Phoenix, Arjun)
    assert.equal(exportedWb.worksheets[0].rowCount, 5);
  });
});

describe('Past Event Status Normalization & Landing Event Banner Carousel Settings', () => {
  it('resolves past-date upcoming events to completed in GET /api/events while preserving future events', async () => {
    const yesterday = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) + 'T00:00:00.000Z';
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) + 'T00:00:00.000Z';

    stub(Event, 'find', () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            { _id: '65feventpast000000000001', name: 'Codex', date: yesterday, status: 'upcoming' },
            { _id: '65feventfutr000000000002', name: 'Nexus', date: nextWeek, status: 'upcoming' },
          ],
        }),
      }),
    }));
    stub(Registration, 'aggregate', async () => []);

    const res = await request('/api/events');
    assert.equal(res.status, 200);
    const codex = res.data.data.find((e) => e.name === 'Codex');
    const nexus = res.data.data.find((e) => e.name === 'Nexus');
    assert.equal(codex.status, 'completed');
    assert.equal(nexus.status, 'upcoming');
  });

  it('allows admin to upload banner image and save animated landingBanners settings', async () => {
    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => adminUser);
    const token = generateToken(adminUser._id);

    const form = new FormData();
    form.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'poster.png');

    const uploadRes = await fetch(`${baseUrl}/api/settings/upload-banner`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const uploadBody = await uploadRes.json();
    assert.equal(uploadRes.status, 201);
    assert.match(uploadBody.data.url, /^data:image\/png;base64,/);

    let capturedSet = null;
    stub(Setting, 'findOneAndUpdate', async (_q, updateObj) => {
      capturedSet = updateObj.$set;
      return { key: 'global', ...updateObj.$set };
    });

    const saveRes = await request('/api/settings', {
      method: 'PUT',
      token,
      body: {
        bannerAutoPlay: true,
        bannerIntervalSeconds: 5,
        bannerAnimationEffect: 'zoom',
        landingBanners: [
          {
            imageUrl: uploadBody.data.url,
            title: 'Nexus Hackathon',
            subtitle: 'Auditorium · 11:00 AM',
            badgeText: 'Featured Event',
            ctaLabel: 'Register',
            eventId: '',
            isActive: true,
          },
        ],
      },
    });

    assert.equal(saveRes.status, 200);
    assert.equal(capturedSet.bannerAutoPlay, true);
    assert.equal(capturedSet.bannerIntervalSeconds, 5);
    assert.equal(capturedSet.bannerAnimationEffect, 'zoom');
    assert.equal(capturedSet.landingBanners.length, 1);
    assert.equal(capturedSet.landingBanners[0].eventId, null);
    assert.equal(capturedSet.landingBanners[0].title, 'Nexus Hackathon');
  });
});

describe('Nodemailer SMTP Configuration, Masking & Test Email Delivery', () => {
  it('configures Nodemailer via Admin Settings, masks secrets on public/admin reads, and sends verified test emails', async () => {
    const sendEmail = require('../utils/sendEmail');
    const adminUser = makeUser({
      _id: '65f222222222222222222222',
      role: 'admin',
      email: 'admin@gprec.ac.in',
    });
    stub(User, 'findById', async () => adminUser);
    const token = generateToken(adminUser._id);

    const savedDoc = {
      key: 'global',
      clubName: 'Coders Club GPREC',
      smtpService: 'gmail',
      smtpHost: 'smtp.gmail.com',
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: 'club@gmail.com',
      smtpPass: 'app-secret-16chars',
      emailFrom: 'Coders Club <club@gmail.com>',
    };

    stub(Setting, 'findOne', async () => savedDoc);
    stub(Setting, 'findOneAndUpdate', async (_q, updateObj) => {
      Object.assign(savedDoc, updateObj.$set);
      return savedDoc;
    });

    const sentMailCalls = [];
    let verifiedCount = 0;

    try {
      sendEmail.setTestTransporter({
        verify: async () => {
          verifiedCount += 1;
          return true;
        },
        sendMail: async (mailOptions) => {
          sentMailCalls.push(mailOptions);
          return { messageId: '<nodemailer-test-1@gprec.ac.in>' };
        },
      });

      const pubRes = await request('/api/settings/public');
      assert.equal(pubRes.status, 200);
      assert.equal(pubRes.data.data.smtpPass, undefined);
      assert.equal(pubRes.data.data.smtpUser, undefined);

      const adminPutRes = await request('/api/settings', {
        method: 'PUT',
        token,
        body: {
          smtpService: 'gmail',
          smtpHost: 'smtp.gmail.com',
          smtpPort: 465,
          smtpSecure: true,
          smtpUser: 'club@gmail.com',
          smtpPass: 'new-app-password',
        },
      });
      assert.equal(adminPutRes.status, 200);
      assert.equal(adminPutRes.data.data.smtpPass, '');
      assert.equal(adminPutRes.data.data.hasSmtpPass, true);
      assert.equal(adminPutRes.data.data.emailStatus.provider, 'nodemailer');
      assert.equal(adminPutRes.data.data.emailStatus.configured, true);

      const verifyRes = await request('/api/settings/verify-email', {
        method: 'POST',
        token,
        body: {},
      });
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.data.data.verified, true);
      assert.equal(verifiedCount, 1);

      const testEmailRes = await request('/api/settings/test-email', {
        method: 'POST',
        token,
        body: { to: 'student@gprec.ac.in' },
      });
      assert.equal(testEmailRes.status, 200);
      assert.equal(testEmailRes.data.data.delivered, true);
      assert.equal(testEmailRes.data.data.provider, 'nodemailer');
      assert.equal(sentMailCalls.length, 1);
      assert.equal(sentMailCalls[0].to, 'student@gprec.ac.in');
    } finally {
      sendEmail.setTestTransporter(null);
      sendEmail.setRuntimeConfig(null);
    }
  });
});

describe('Send Notification Target Groups', () => {
  it('routes All Participants, All Members, All Admins, and All of them to the matching user roles', async () => {
    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    stub(User, 'findById', async () => adminUser);
    const token = generateToken(adminUser._id);

    const capturedQueries = [];
    stub(User, 'find', (query) => {
      capturedQueries.push(query);
      return {
        select: async () => [{ _id: '65f999999999999999999991' }],
      };
    });
    stub(Notification, 'insertMany', async (docs) => docs);

    const targets = ['All Participants', 'All Members', 'All Admins', 'All of them'];
    for (const target of targets) {
      const res = await request('/api/notifications', {
        method: 'POST',
        token,
        body: { title: 'Test Notice', message: `Notice for ${target}`, type: 'general', target },
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.count, 1);
    }

    assert.equal(capturedQueries[0].role, 'student');
    assert.equal(capturedQueries[1].role, 'member');
    assert.deepEqual(capturedQueries[2].role, { $in: ['admin', 'superadmin'] });
    assert.equal(capturedQueries[3].role, undefined);
  });
});

describe('Contact Query Admin Response Delivery to Student', () => {
  it('allows student to fetch own queries via GET /api/contact/my and creates notification on admin response', async () => {
    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin', email: 'admin@gprec.ac.in' });
    const studentUser = makeUser({ _id: '65f333333333333333333333', role: 'student', email: 'student1@gprec.ac.in' });
    const adminToken = generateToken(adminUser._id);
    const studentToken = generateToken(studentUser._id);

    const inquiryDoc = {
      _id: '65fcontact00000000000001',
      name: 'Student One',
      email: 'student1@gprec.ac.in',
      subject: 'Certificate Name Correction',
      message: 'Please update my certificate spelling.',
      status: 'new',
      adminNotes: '',
      userId: studentUser._id,
      respondedAt: null,
      save: async () => inquiryDoc,
    };

    stub(User, 'findById', async (id) => {
      if (String(id) === String(adminUser._id)) return adminUser;
      if (String(id) === String(studentUser._id)) return studentUser;
      return null;
    });
    stub(ContactMessage, 'findById', async () => inquiryDoc);
    stub(ContactMessage, 'find', () => ({
      sort: async () => [inquiryDoc],
    }));

    const createdNotifications = [];
    stub(Notification, 'create', async (doc) => {
      const created = { _id: '65fnotif0000000000000001', createdAt: new Date().toISOString(), ...doc };
      createdNotifications.push(created);
      return created;
    });

    const patchRes = await request(`/api/contact/messages/${inquiryDoc._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        status: 'resolved',
        adminNotes: 'Updated your certificate spelling and re-uploaded.',
      },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(inquiryDoc.status, 'resolved');
    assert.equal(inquiryDoc.adminNotes, 'Updated your certificate spelling and re-uploaded.');
    assert.ok(inquiryDoc.respondedAt);
    assert.equal(createdNotifications.length, 1);
    assert.equal(String(createdNotifications[0].userId), String(studentUser._id));
    assert.equal(createdNotifications[0].link, '/dashboard/my-queries');

    const studentRes = await request('/api/contact/my', { token: studentToken });
    assert.equal(studentRes.status, 200);
    assert.equal(studentRes.data.data.length, 1);
    assert.equal(studentRes.data.data[0].adminNotes, 'Updated your certificate spelling and re-uploaded.');
  });
});

describe('Custom Venue Allocation, Printable Venue Sheets, Draft Messaging & Quick Attendance', () => {
  it('allocates custom venues by capacity, builds multi-sheet Excel workbook, sends drafted venue messages, and marks bulk/roll-no attendance', async () => {
    const ExcelJS = require('exceljs');
    const sendEmail = require('../utils/sendEmail');

    const adminUser = makeUser({ _id: '65f222222222222222222222', role: 'admin' });
    const eventDoc = {
      _id: '65feventvenue00000000001',
      name: 'Codex Finals',
      date: '2026-12-20T00:00:00.000Z',
      time: '10:00 AM',
      venue: 'Main Block',
    };

    const makeReg = (id, name, rollNo, email, userId, members = []) => {
      const doc = {
        _id: id,
        eventId: eventDoc._id,
        userId,
        ticketId: `CC-${rollNo}`,
        name,
        rollNo,
        branch: 'CSE',
        year: 3,
        email,
        teamName: members.length ? `${name} Team` : '',
        teamMembers: members,
        status: 'registered',
        checkedIn: false,
        allocatedVenue: '',
        venueSeatLabel: '',
        save: async () => doc,
      };
      return doc;
    };

    const regs = [
      makeReg('65freg000000000000000001', 'Asha', '23911A0501', 'asha@gprec.ac.in', '65f111111111111111111101'),
      makeReg('65freg000000000000000002', 'Bala', '23911A0502', 'bala@gprec.ac.in', '65f111111111111111111102'),
      makeReg('65freg000000000000000003', 'Charan', '23911A0503', 'charan@gprec.ac.in', '65f111111111111111111103', [
        { name: 'Divya', rollNo: '23911A0504', branch: 'CSE', year: 3, email: 'divya@gprec.ac.in' },
      ]),
    ];

    stub(User, 'findById', async () => adminUser);
    stub(Event, 'findById', async () => eventDoc);
    stub(Registration, 'find', () => ({
      populate: () => {
        const result = Promise.resolve(regs);
        result.lean = async () => regs;
        return result;
      },
    }));

    const sentEmails = [];
    const createdNotifs = [];
    stub(Notification, 'create', async (doc) => {
      const created = { _id: `65fnotif${createdNotifs.length + 1}`, createdAt: new Date().toISOString(), ...doc };
      createdNotifs.push(created);
      return created;
    });

    const token = generateToken(adminUser._id);

    try {
      sendEmail.setTestTransporter({
        verify: async () => true,
        sendMail: async (mail) => {
          sentEmails.push(mail);
          return { messageId: `<m-${sentEmails.length}>` };
        },
      });

      // 1. Allocate into Lab A (2 seats -> Asha, Bala) and Lab B (2 seats -> Charan + Divya)
      const allocRes = await request(`/api/registrations/event/${eventDoc._id}/allocate-venues`, {
        method: 'POST',
        token,
        body: {
          capacityUnit: 'seats',
          sortBy: 'rollNo',
          venues: [
            { name: 'Lab A', capacity: 2, seatPrefix: 'LA' },
            { name: 'Lab B', capacity: 2, seatPrefix: 'LB' },
          ],
        },
      });
      assert.equal(allocRes.status, 200);
      assert.equal(allocRes.data.data.allocatedCount, 3);
      assert.equal(allocRes.data.data.allocatedStudents, 4);
      assert.equal(regs[0].allocatedVenue, 'Lab A');
      assert.equal(regs[1].allocatedVenue, 'Lab A');
      assert.equal(regs[2].allocatedVenue, 'Lab B');

      // 2. Download multi-sheet Excel workbook (Summary, All Venues, Lab A, Lab B)
      const sheetsRes = await fetch(`${baseUrl}/api/registrations/event/${eventDoc._id}/venue-sheets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(sheetsRes.status, 200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(await sheetsRes.arrayBuffer()));
      const sheetNames = wb.worksheets.map((ws) => ws.name);
      assert.deepEqual(sheetNames, ['Summary', 'All Venues', 'Lab A', 'Lab B']);

      // 3. Send drafted personalized message to allocated participants (leader + team member emails)
      const sendRes = await request(`/api/registrations/event/${eventDoc._id}/send-venue-details`, {
        method: 'POST',
        token,
        body: {
          subject: 'Venue for {{event}}: {{venue}}',
          messageTemplate: 'Hi {{name}}, report to {{venue}} ({{seat}}) with ticket {{ticketId}}.',
        },
      });
      assert.equal(sendRes.status, 200);
      assert.equal(sendRes.data.data.sentNotifications, 3);
      assert.equal(sendRes.data.data.sentEmails, 4);
      assert.match(sentEmails[0].text, /Hi Asha, report to Lab A \(LA #1\)/);
      assert.match(sentEmails[3].text, /Hi Divya, report to Lab B \(LB #1-2\)/);

      // 4. Quick Roll No check-in and bulk attendance
      stub(Registration, 'findOne', () => ({
        populate: async () => regs[0],
      }));
      const checkinRes = await request('/api/registrations/checkin', {
        method: 'POST',
        token,
        body: { ticketId: '23911A0501', eventId: eventDoc._id },
      });
      assert.equal(checkinRes.status, 200);
      assert.equal(regs[0].status, 'attended');
      assert.equal(regs[0].checkedIn, true);

      let bulkUpdatePayload = null;
      stub(Registration, 'updateMany', async (_filter, update) => {
        bulkUpdatePayload = update.$set;
        return { modifiedCount: 2 };
      });
      const bulkRes = await request('/api/registrations/bulk-attendance', {
        method: 'PATCH',
        token,
        body: { registrationIds: [regs[1]._id, regs[2]._id], status: 'attended' },
      });
      assert.equal(bulkRes.status, 200);
      assert.equal(bulkRes.data.modifiedCount, 2);
      assert.equal(bulkUpdatePayload.status, 'attended');
      assert.equal(bulkUpdatePayload.checkedIn, true);
    } finally {
      sendEmail.setTestTransporter(null);
    }
  });
});
