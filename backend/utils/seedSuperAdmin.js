const User = require('../models/User');

/**
 * Ensures the locked Super Admin account exists when SUPERADMIN_EMAIL and
 * SUPERADMIN_PASSWORD are provided via environment variables.
 */
const ensureSuperAdmin = async () => {
  const email = process.env.SUPERADMIN_EMAIL;
  const password = process.env.SUPERADMIN_PASSWORD;

  if (!email || !password) {
    return null;
  }

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'superadmin' || !existing.isSuperAdminLocked) {
      existing.role = 'superadmin';
      existing.isSuperAdminLocked = true;
      existing.isActive = true;
      await existing.save();
    }
    return existing;
  }

  return User.create({
    name: process.env.SUPERADMIN_NAME || 'Super Admin',
    email,
    password,
    rollNo: process.env.SUPERADMIN_ROLLNO || 'SUPERADMIN',
    department: 'Faculty',
    year: null,
    role: 'superadmin',
    isSuperAdminLocked: true,
    isActive: true,
  });
};

module.exports = ensureSuperAdmin;
