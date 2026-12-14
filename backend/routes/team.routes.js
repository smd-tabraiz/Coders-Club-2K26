const express = require('express');
const router = express.Router();
const {
  getTeams,
  getTeamByBatch,
  createTeam,
  updateTeam,
  deleteTeam,
  addMember,
  updateMember,
  removeMember,
} = require('../controllers/teamController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleGuard');
const upload = require('../middleware/upload');

router.get('/', getTeams);
router.get('/:batch', getTeamByBatch);

// Protected management routes: Club Members, Admins, and SuperAdmin only
router.post(
  '/',
  protect,
  authorize('member', 'admin', 'superadmin'),
  upload.single('groupPhoto'),
  createTeam
);
router.put(
  '/:batch',
  protect,
  authorize('member', 'admin', 'superadmin'),
  upload.single('groupPhoto'),
  updateTeam
);
router.delete(
  '/:batch',
  protect,
  authorize('member', 'admin', 'superadmin'),
  deleteTeam
);
router.post(
  '/:batch/member',
  protect,
  authorize('member', 'admin', 'superadmin'),
  upload.single('photo'),
  addMember
);
router.put(
  '/:batch/member/:memberId',
  protect,
  authorize('member', 'admin', 'superadmin'),
  upload.single('photo'),
  updateMember
);
router.delete(
  '/:batch/member/:memberId',
  protect,
  authorize('member', 'admin', 'superadmin'),
  removeMember
);

module.exports = router;
