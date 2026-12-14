const User = require('../models/User');
const { uploadToCloudinary } = require('../utils/cloudinary');
const { emitToRoles, emitToUser, emitPublic } = require('../utils/socketHub');

const escapeRegex = (str = '') => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const VALID_DEPARTMENTS = [
  'CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CSD', 'CSM', 'CAI', 'Faculty', 'Management',
];

// ─── Get All Users ─────────────────────────────────────────────────────────
// Access: superadmin, admin, member (view-only)
exports.getUsers = async (req, res, next) => {
  try {
    const { role, dept, search, page = 1, limit = 20 } = req.query;

    const filter = {};
    if (role) filter.role = role;
    if (dept) filter.department = dept;
    if (search) {
      const safeSearch = escapeRegex(String(search).trim());
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { rollNo: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit);

    res.json({
      success: true,
      count: users.length,
      total,
      page: parsedPage,
      totalPages: Math.ceil(total / parsedLimit),
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Leaderboard ───────────────────────────────────────────────────────
// Access: all authenticated users
exports.getLeaderboard = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));

    const users = await User.find({
      isActive: { $ne: false },
      role: { $in: ['student', 'member'] },
    })
      .select('name rollNo department year photo eventsParticipated eventsWon attendance ranking badges')
      .sort({ eventsWon: -1, eventsParticipated: -1, attendance: -1, createdAt: 1 })
      .limit(limit);

    const leaderboard = users.map((u, idx) => ({
      _id: u._id,
      rank: idx + 1,
      name: u.name,
      rollNo: u.rollNo,
      dept: u.department,
      year: u.year,
      photo: u.photo,
      events: u.eventsParticipated || 0,
      wins: u.eventsWon || 0,
      attendance: u.attendance ?? 0,
      score: (u.eventsWon || 0) * 100 + (u.eventsParticipated || 0) * 40 + Math.round((u.attendance ?? 0) / 2),
    }));

    res.json({ success: true, count: leaderboard.length, data: leaderboard });
  } catch (error) {
    next(error);
  }
};

// ─── Get Single User ───────────────────────────────────────────────────────
// Access: own profile, or superadmin/admin/member
exports.getUserById = async (req, res, next) => {
  try {
    const isSelf = req.user._id.toString() === req.params.id;
    const isPrivileged = ['superadmin', 'admin', 'member'].includes(req.user.role);

    if (!isSelf && !isPrivileged) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this user' });
    }

    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// ─── Update User ───────────────────────────────────────────────────────────
// A user can update their own profile (safe fields only).
// Admin & SuperAdmin can update non-superadmin users' visible profile, stats, and badges.
exports.updateUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isSelf = req.user._id.toString() === req.params.id;
    const isSuperAdmin = req.user.role === 'superadmin';
    const isAdmin = req.user.role === 'admin';
    if (!isSelf && !isSuperAdmin && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this user' });
    }

    if (isAdmin && !isSelf && (user.isSuperAdminLocked || user.role === 'superadmin')) {
      return res.status(403).json({
        success: false,
        message: 'Admins cannot modify Super Admin accounts',
      });
    }

    const SELF_FIELDS = ['name', 'phone', 'skills', 'linkedIn', 'github', 'photo', 'department', 'year'];
    const PRIVILEGED_FIELDS = [
      ...SELF_FIELDS,
      'rollNo',
      'eventsParticipated',
      'eventsWon',
      'attendance',
      'badges',
    ];
    const ALLOWED_FIELDS = isSuperAdmin || isAdmin ? PRIVILEGED_FIELDS : SELF_FIELDS;

    const updates = {};
    for (const field of ALLOWED_FIELDS) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    // Only superadmin can assign non-superadmin roles via updateUser
    if (isSuperAdmin && req.body.role !== undefined) {
      if (user.isSuperAdminLocked || user.role === 'superadmin') {
        return res.status(403).json({
          success: false,
          message: 'Super Admin role is permanently locked and cannot be changed',
        });
      }
      if (!['student', 'member', 'admin'].includes(req.body.role)) {
        return res.status(400).json({ success: false, message: 'Invalid role. Must be student, member, or admin' });
      }
      updates.role = req.body.role;
    }

    const updatedUser = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).select('-password');

    emitToRoles(['admin', 'superadmin', 'member'], 'users:updated', {
      action: 'updated',
      userId: String(req.params.id),
    });
    emitToUser(req.params.id, 'users:updated', { action: 'updated', userId: String(req.params.id) });
    emitPublic('stats:updated', {});

    res.json({ success: true, data: updatedUser });
  } catch (error) {
    next(error);
  }
};

// ─── Upload User Profile Photo ─────────────────────────────────────────────
// Self or superadmin can upload a new profile picture.
exports.updateUserPhoto = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isSelf = req.user._id.toString() === req.params.id;
    const isSuperAdmin = req.user.role === 'superadmin';
    if (!isSelf && !isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this user photo' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please choose an image file' });
    }

    const photoUrl = await uploadToCloudinary(req.file.buffer, 'profiles', req.file.mimetype);
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { photo: photoUrl },
      { new: true, runValidators: true }
    ).select('-password');

    res.json({ success: true, data: updatedUser });
  } catch (error) {
    next(error);
  }
};

// ─── Delete User ───────────────────────────────────────────────────────────
// Only superadmin can delete. Cannot delete a superadmin or self.
exports.deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.isSuperAdminLocked || user.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'Super Admin account cannot be deleted' });
    }

    if (req.user._id.toString() === user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
    }

    await user.deleteOne();
    emitToRoles(['admin', 'superadmin', 'member'], 'users:updated', {
      action: 'deleted',
      userId: String(req.params.id),
    });
    emitPublic('stats:updated', {});
    res.json({ success: true, message: 'User removed successfully' });
  } catch (error) {
    next(error);
  }
};

// ─── Change User Role ──────────────────────────────────────────────────────
// Superadmin: can change any non-superadmin role.
// Admin: can only promote non-admin users to 'admin'.
exports.changeUserRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    const VALID_ROLES = ['student', 'member', 'admin'];

    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role. Must be student, member, or admin' });
    }

    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (targetUser.isSuperAdminLocked || targetUser.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'Super Admin role is permanently locked and cannot be changed' });
    }

    if (req.user.role === 'admin' && role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admins can only promote users to admin role' });
    }

    targetUser.role = role;
    await targetUser.save();

    const safeUser = targetUser.toObject();
    delete safeUser.password;

    emitToRoles(['admin', 'superadmin', 'member'], 'users:updated', {
      action: 'role-changed',
      userId: String(req.params.id),
    });
    emitToUser(req.params.id, 'users:updated', { action: 'role-changed', userId: String(req.params.id) });

    res.json({ success: true, data: safeUser, message: `User role updated to ${role}` });
  } catch (error) {
    next(error);
  }
};

// ─── Add Admin ─────────────────────────────────────────────────────────────
// Superadmin or Admin can create a new admin account.
exports.addAdmin = async (req, res, next) => {
  try {
    const { name, email, password, department } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const dept = department || 'Faculty';
    if (!VALID_DEPARTMENTS.includes(dept)) {
      return res.status(400).json({ success: false, message: 'Invalid department' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }

    const placeholderRollNo = `ADMIN-${Date.now()}`;

    const admin = await User.create({
      name,
      email,
      password,
      rollNo: placeholderRollNo,
      department: dept,
      year: null,
      role: 'admin',
      isSuperAdminLocked: false,
      isActive: true,
    });

    emitToRoles(['admin', 'superadmin', 'member'], 'users:updated', {
      action: 'admin-created',
      userId: String(admin._id),
    });
    emitPublic('stats:updated', {});

    res.status(201).json({
      success: true,
      message: 'Admin account created successfully',
      data: {
        _id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        department: admin.department,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Toggle User Active Status ─────────────────────────────────────────────
// Only superadmin can deactivate/activate users. Cannot deactivate superadmin or self.
exports.toggleActive = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.isSuperAdminLocked || user.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'Super Admin status cannot be changed' });
    }

    if (req.user._id.toString() === user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own account' });
    }

    user.isActive = user.isActive === false;
    await user.save();

    const safeUser = user.toObject();
    delete safeUser.password;

    emitToRoles(['admin', 'superadmin', 'member'], 'users:updated', {
      action: 'status-toggled',
      userId: String(req.params.id),
    });
    emitPublic('stats:updated', {});

    res.json({ success: true, data: safeUser, message: `User ${user.isActive ? 'activated' : 'deactivated'}` });
  } catch (error) {
    next(error);
  }
};

// ─── Search Users ──────────────────────────────────────────────────────────
exports.searchUsers = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || !String(q).trim()) return res.json({ success: true, data: [] });

    const safeQuery = escapeRegex(String(q).trim());

    const users = await User.find({
      $or: [
        { name: { $regex: safeQuery, $options: 'i' } },
        { email: { $regex: safeQuery, $options: 'i' } },
        { rollNo: { $regex: safeQuery, $options: 'i' } },
      ],
    })
      .select('name email rollNo department role photo isActive')
      .limit(10);

    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
};
