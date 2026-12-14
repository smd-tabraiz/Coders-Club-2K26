const crypto = require('crypto');
const User = require('../models/User');
const Registration = require('../models/Registration');
const generateToken = require('../utils/generateToken');
const sendEmail = require('../utils/sendEmail');

// ─── Format User Response ────────────────────────────────────────────────────
const _formatUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isSuperAdminLocked: user.isSuperAdminLocked,
  isActive: user.isActive !== false,
  rollNo: user.rollNo,
  department: user.department,
  year: user.year,
  phone: user.phone,
  skills: user.skills,
  photo: user.photo,
  linkedIn: user.linkedIn,
  github: user.github,
  badges: user.badges,
  eventsParticipated: user.eventsParticipated,
  eventsWon: user.eventsWon,
  attendance: user.attendance,
  ranking: user.ranking,
  createdAt: user.createdAt,
});

// ─── Register ─────────────────────────────────────────────────────────────────
// All public registrations are created with role = 'student'.
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, rollNo, department, year, phone, skills, linkedIn, github } = req.body;

    const userExists = await User.findOne({ $or: [{ email }, { rollNo }] });
    if (userExists) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email or roll number',
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      rollNo,
      department,
      year: year || null,
      phone: phone || '',
      skills: skills || [],
      linkedIn: linkedIn || '',
      github: github || '',
      role: 'student',
      isSuperAdminLocked: false,
      isActive: true,
    });

    // Automatically link any pre-synced Excel event registrations matching this student
    try {
      await Registration.updateMany(
        {
          userId: null,
          $or: [
            { email: new RegExp(`^${String(email).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
            { rollNo: new RegExp(`^${String(rollNo).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          ],
        },
        { $set: { userId: user._id } }
      );
    } catch {
      // ignore non-critical sync link errors on register
    }

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      token,
      data: _formatUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Login ────────────────────────────────────────────────────────────────────
exports.login = async (req, res, next) => {
  try {
    const rawEmail = String(req.body.email || '').trim();
    const { password } = req.body;

    if (!rawEmail || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const escapedEmail = rawEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await User.findOne({ email: new RegExp(`^${escapedEmail}$`, 'i') }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Wrong email or password. Please check your credentials and try again.',
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({ success: false, message: 'Account has been deactivated. Contact an administrator.' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Wrong email or password. Please check your credentials and try again.',
      });
    }

    const token = generateToken(user._id);

    res.json({
      success: true,
      token,
      data: _formatUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Logged-in User ───────────────────────────────────────────────────────
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, data: _formatUser(user) });
  } catch (error) {
    next(error);
  }
};

// ─── Forgot Password ──────────────────────────────────────────────────────────
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Please provide an email address' });
    }

    const user = await User.findOne({ email });
    if (user && user.isActive !== false) {
      const resetToken = user.getResetPasswordToken();
      await user.save({ validateBeforeSave: false });

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetUrl = `${clientUrl}/reset-password/${resetToken}`;

      try {
        await sendEmail({
          to: user.email,
          subject: 'Coders Club GPREC — Password Reset Request',
          text: `You requested a password reset. Open this link within 15 minutes to set a new password: ${resetUrl}`,
          html: `<p>You requested a password reset for your Coders Club GPREC account.</p><p><a href="${resetUrl}">Reset Password</a> (valid for 15 minutes)</p>`,
        });
      } catch (emailErr) {
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;
        await user.save({ validateBeforeSave: false });
        return next(emailErr);
      }
    }

    // Never reveal whether the email exists
    res.json({
      success: true,
      message: 'If this email is registered, a password reset link will be sent.',
    });
  } catch (error) {
    next(error);
  }
};

// ─── Reset Password ───────────────────────────────────────────────────────────
exports.resetPassword = async (req, res, next) => {
  try {
    const rawToken = req.params.token || req.body.token;
    const { password } = req.body;

    if (!rawToken || !password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'A valid reset token and a password of at least 6 characters are required',
      });
    }

    const hashedToken = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    }).select('+resetPasswordToken +resetPasswordExpire');

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Password reset token is invalid or has expired',
      });
    }

    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    res.json({ success: true, message: 'Password reset successful' });
  } catch (error) {
    next(error);
  }
};
