const express = require('express');
const router = express.Router();

const {
  getUsers,
  getUserById,
  updateUser,
  updateUserPhoto,
  deleteUser,
  changeUserRole,
  addAdmin,
  toggleActive,
  searchUsers,
  getLeaderboard,
} = require('../controllers/userController');

const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');
const upload = require('../middleware/upload');

// All user routes require authentication
router.use(protect);

// Leaderboard (all authenticated users)
router.get('/leaderboard', getLeaderboard);

// Search Users (admin, superadmin, member)
router.get('/search', authorize('superadmin', 'admin', 'member'), searchUsers);

// Get All Users (admin, superadmin, member)
router.get('/', authorize('superadmin', 'admin', 'member'), getUsers);

// Get Single User (self or admin/superadmin/member)
router.get('/:id', getUserById);

// Update User Profile (self or superadmin)
router.put('/:id', updateUser);

// Upload User Profile Photo (self or superadmin)
router.patch('/:id/photo', upload.single('photo'), updateUserPhoto);

// Add Admin Account (superadmin, admin)
router.post('/add-admin', authorize('superadmin', 'admin'), addAdmin);

// Change User Role (superadmin any non-superadmin role; admin promote to admin only)
router.patch('/:id/role', authorize('superadmin', 'admin'), changeUserRole);

// Toggle User Active Status (superadmin only)
router.patch('/:id/toggle-active', authorize('superadmin'), toggleActive);

// Delete User (superadmin only)
router.delete('/:id', authorize('superadmin'), deleteUser);

module.exports = router;
