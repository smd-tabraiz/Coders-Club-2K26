const Team = require('../models/Team');
const { uploadToCloudinary } = require('../utils/cloudinary');
const { emitPublic } = require('../utils/socketHub');

const VALID_TEAM_CATEGORIES = new Set([
  'Technical',
  'Organising',
  'Designing',
  'Social Media',
]);

const parseMembers = (rawMembers) => {
  if (!rawMembers) return [];
  if (Array.isArray(rawMembers)) return rawMembers;
  if (typeof rawMembers === 'string') {
    try {
      const parsed = JSON.parse(rawMembers);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const parseSkills = (rawSkills) => {
  if (Array.isArray(rawSkills)) {
    return rawSkills.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof rawSkills === 'string') {
    const trimmed = rawSkills.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((s) => String(s).trim()).filter(Boolean);
        }
      } catch {
        // fall back to comma split
      }
    }
    return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
};

exports.getTeams = async (req, res, next) => {
  try {
    const teams = await Team.find({}).sort('-batch');
    res.json({ success: true, count: teams.length, data: teams });
  } catch (error) {
    next(error);
  }
};

exports.getTeamByBatch = async (req, res, next) => {
  try {
    const team = await Team.findOne({ batch: req.params.batch });
    if (!team) {
      return res.status(404).json({ success: false, message: 'Team batch not found' });
    }
    res.json({ success: true, data: team });
  } catch (error) {
    next(error);
  }
};

exports.createTeam = async (req, res, next) => {
  try {
    const batch = String(req.body.batch || '').trim();
    if (!batch) {
      return res.status(400).json({ success: false, message: 'Batch year is required' });
    }

    const existingTeam = await Team.findOne({ batch });
    if (existingTeam) {
      return res.status(400).json({ success: false, message: 'Team batch already exists' });
    }

    let groupPhoto = req.body.groupPhoto ? String(req.body.groupPhoto).trim() : undefined;
    if (req.file) {
      groupPhoto = await uploadToCloudinary(req.file.buffer, 'teams', req.file.mimetype);
    }

    const team = await Team.create({
      batch,
      ...(groupPhoto ? { groupPhoto } : {}),
      members: parseMembers(req.body.members),
    });

    emitPublic('teams:updated', { action: 'batch-created', batch: team.batch });
    emitPublic('stats:updated', {});

    res.status(201).json({ success: true, data: team });
  } catch (error) {
    next(error);
  }
};

exports.updateTeam = async (req, res, next) => {
  try {
    const updatePayload = {};
    if (req.body.batch !== undefined) {
      const nextBatch = String(req.body.batch).trim();
      if (!nextBatch) {
        return res.status(400).json({ success: false, message: 'Batch year cannot be empty' });
      }
      if (nextBatch !== req.params.batch) {
        const conflict = await Team.findOne({ batch: nextBatch });
        if (conflict) {
          return res.status(400).json({ success: false, message: `Team batch ${nextBatch} already exists` });
        }
      }
      updatePayload.batch = nextBatch;
    }

    if (req.body.groupPhoto !== undefined) {
      updatePayload.groupPhoto = String(req.body.groupPhoto).trim();
    }
    if (req.file) {
      updatePayload.groupPhoto = await uploadToCloudinary(
        req.file.buffer,
        'teams',
        req.file.mimetype
      );
    }
    if (req.body.members !== undefined) {
      updatePayload.members = parseMembers(req.body.members);
    }

    const team = await Team.findOneAndUpdate({ batch: req.params.batch }, updatePayload, {
      new: true,
      runValidators: true,
    });

    if (!team) {
      return res.status(404).json({ success: false, message: 'Team batch not found' });
    }

    emitPublic('teams:updated', { action: 'batch-updated', batch: team.batch });

    res.json({ success: true, data: team });
  } catch (error) {
    next(error);
  }
};

exports.deleteTeam = async (req, res, next) => {
  try {
    const team = await Team.findOne({ batch: req.params.batch });
    if (!team) {
      return res.status(404).json({ success: false, message: 'Team batch not found' });
    }

    await team.deleteOne();
    emitPublic('teams:updated', { action: 'batch-deleted', batch: req.params.batch });
    emitPublic('stats:updated', {});

    res.json({ success: true, message: 'Team batch deleted' });
  } catch (error) {
    next(error);
  }
};

exports.addMember = async (req, res, next) => {
  try {
    const team = await Team.findOne({ batch: req.params.batch });
    if (!team) {
      return res.status(404).json({ success: false, message: 'Team batch not found' });
    }

    const name = String(req.body.name || '').trim();
    const rawRole = String(req.body.role || req.body.position || '').trim();
    const position = String(req.body.position || req.body.role || '').trim();
    if (!name || !position) {
      return res.status(400).json({
        success: false,
        message: 'Member name and role are required',
      });
    }

    const category = String(req.body.category || 'Technical').trim() || 'Technical';
    if (!VALID_TEAM_CATEGORIES.has(category)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category. Must be Technical, Organising, Designing, or Social Media',
      });
    }

    let photo = req.body.photo ? String(req.body.photo).trim() : undefined;
    if (req.file) {
      photo = await uploadToCloudinary(req.file.buffer, 'teams/members', req.file.mimetype);
    }

    const memberDoc = {
      name,
      rollNo: String(req.body.rollNo || '').trim(),
      department: String(req.body.department || '').trim(),
      position,
      role: rawRole || position || 'Core Member',
      category,
      domain: String(req.body.domain || '').trim(),
      intro: String(req.body.intro || '').trim(),
      skills: parseSkills(req.body.skills),
      linkedIn: String(req.body.linkedIn || '').trim(),
      github: String(req.body.github || '').trim(),
      ...(photo ? { photo } : {}),
    };

    team.members.push(memberDoc);
    await team.save();

    emitPublic('teams:updated', { action: 'member-added', batch: team.batch });

    res.status(201).json({ success: true, message: 'Member added to team', data: team });
  } catch (error) {
    next(error);
  }
};

exports.updateMember = async (req, res, next) => {
  try {
    const team = await Team.findOne({ batch: req.params.batch });
    if (!team) {
      return res.status(404).json({ success: false, message: 'Team batch not found' });
    }

    const member = team.members.find((m) => String(m._id) === String(req.params.memberId));
    if (!member) {
      return res.status(404).json({ success: false, message: 'Team member not found' });
    }

    if (req.body.name !== undefined) {
      const nextName = String(req.body.name).trim();
      if (!nextName) {
        return res.status(400).json({ success: false, message: 'Member name cannot be empty' });
      }
      member.name = nextName;
    }

    if (req.body.role !== undefined || req.body.position !== undefined) {
      const nextRole = String(req.body.role ?? req.body.position ?? '').trim();
      if (!nextRole) {
        return res.status(400).json({ success: false, message: 'Member role cannot be empty' });
      }
      member.role = nextRole;
      member.position = String(req.body.position ?? req.body.role ?? nextRole).trim() || nextRole;
    }

    if (req.body.category !== undefined) {
      const category = String(req.body.category).trim();
      if (!VALID_TEAM_CATEGORIES.has(category)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid category. Must be Technical, Organising, Designing, or Social Media',
        });
      }
      member.category = category;
    }

    if (req.body.rollNo !== undefined) member.rollNo = String(req.body.rollNo).trim();
    if (req.body.department !== undefined) member.department = String(req.body.department).trim();
    if (req.body.domain !== undefined) member.domain = String(req.body.domain).trim();
    if (req.body.intro !== undefined) member.intro = String(req.body.intro).trim();
    if (req.body.linkedIn !== undefined) member.linkedIn = String(req.body.linkedIn).trim();
    if (req.body.github !== undefined) member.github = String(req.body.github).trim();
    if (req.body.skills !== undefined) member.skills = parseSkills(req.body.skills);

    if (req.file) {
      member.photo = await uploadToCloudinary(req.file.buffer, 'teams/members', req.file.mimetype);
    } else if (req.body.photo !== undefined) {
      member.photo = String(req.body.photo).trim();
    }

    await team.save();
    emitPublic('teams:updated', { action: 'member-updated', batch: team.batch });

    res.json({ success: true, message: 'Team member updated', data: team });
  } catch (error) {
    next(error);
  }
};

exports.removeMember = async (req, res, next) => {
  try {
    const team = await Team.findOne({ batch: req.params.batch });
    if (!team) {
      return res.status(404).json({ success: false, message: 'Team batch not found' });
    }

    team.members = team.members.filter((m) => m._id.toString() !== req.params.memberId);
    await team.save();

    emitPublic('teams:updated', { action: 'member-removed', batch: team.batch });

    res.json({ success: true, message: 'Member removed from team', data: team });
  } catch (error) {
    next(error);
  }
};
