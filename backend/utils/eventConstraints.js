const VALID_YEARS = [1, 2, 3, 4];
const VALID_RULE_TYPES = ['min', 'max', 'exact'];
const VALID_FIELD_TYPES = ['text', 'number', 'email', 'url', 'select'];

const createValidationError = (message) => {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
};

const toSlugKey = (label, fallbackIndex = 0) => {
  const slug = String(label || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || `field_${fallbackIndex + 1}`;
};

const normalizeYearList = (years) => {
  if (!Array.isArray(years) || years.length === 0) return [1, 2, 3, 4];
  const unique = [...new Set(years.map((y) => Number(y)).filter((y) => VALID_YEARS.includes(y)))];
  return unique.length > 0 ? unique.sort((a, b) => a - b) : [1, 2, 3, 4];
};

const normalizeBranchList = (branches) => {
  if (!Array.isArray(branches)) return [];
  const seen = new Set();
  const result = [];
  for (const raw of branches) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (!seen.has(upper)) {
      seen.add(upper);
      result.push(trimmed);
    }
  }
  return result;
};

const normalizeEventConfig = (rawData = {}, existingEvent = null) => {
  const data = { ...rawData };

  // 1. Team config
  const hasTeamConfig = data.teamConfig !== undefined;
  const rawTeam = data.teamConfig || existingEvent?.teamConfig || {};
  const mode = ['individual', 'fixed', 'range'].includes(rawTeam.mode)
    ? rawTeam.mode
    : 'individual';

  let minSize = 1;
  let maxSize = 1;

  if (mode === 'fixed') {
    const fixedSize = Number(rawTeam.minSize ?? rawTeam.maxSize ?? 2);
    if (!Number.isInteger(fixedSize) || fixedSize < 2 || fixedSize > 20) {
      throw createValidationError('Fixed team size must be a whole number between 2 and 20');
    }
    minSize = fixedSize;
    maxSize = fixedSize;
  } else if (mode === 'range') {
    minSize = Number(rawTeam.minSize ?? 1);
    maxSize = Number(rawTeam.maxSize ?? 4);
    if (!Number.isInteger(minSize) || minSize < 1 || minSize > 20) {
      throw createValidationError('Minimum team size must be between 1 and 20');
    }
    if (!Number.isInteger(maxSize) || maxSize < minSize || maxSize > 20) {
      throw createValidationError('Maximum team size must be greater than or equal to minimum team size (max 20)');
    }
  }

  if (hasTeamConfig || !existingEvent) {
    data.teamConfig = { mode, minSize, maxSize };
  }

  const effectiveTeamConfig = data.teamConfig || existingEvent?.teamConfig || { mode: 'individual', minSize: 1, maxSize: 1 };

  // 2. Team constraints
  if (data.teamConstraints !== undefined || !existingEvent) {
    const rawConstraints = data.teamConstraints || {};
    const allowedYears = normalizeYearList(rawConstraints.allowedYears);
    const allowedBranches = normalizeBranchList(rawConstraints.allowedBranches);
    const rawRules = Array.isArray(rawConstraints.yearRules) ? rawConstraints.yearRules : [];
    const yearRules = [];

    for (const rule of rawRules) {
      const year = Number(rule?.year);
      const ruleType = rule?.ruleType;
      const count = Number(rule?.count);

      if (!VALID_YEARS.includes(year)) {
        throw createValidationError('Year constraint must specify a valid year (1, 2, 3, or 4)');
      }
      if (!VALID_RULE_TYPES.includes(ruleType)) {
        throw createValidationError('Year constraint ruleType must be min, max, or exact');
      }
      if (!Number.isInteger(count) || count < 0) {
        throw createValidationError('Year constraint count must be a non-negative whole number');
      }
      if ((ruleType === 'min' || ruleType === 'exact') && count > effectiveTeamConfig.maxSize) {
        throw createValidationError(
          `Year ${year} constraint (${count}) cannot exceed maximum team size (${effectiveTeamConfig.maxSize})`
        );
      }
      if ((ruleType === 'min' || ruleType === 'exact') && count > 0 && !allowedYears.includes(year)) {
        throw createValidationError(
          `Year ${year} is required by a team constraint, so it must be enabled in Allowed Years`
        );
      }

      yearRules.push({ year, ruleType, count });
    }

    const totalMinimumRequired = yearRules
      .filter((r) => r.ruleType === 'min' || r.ruleType === 'exact')
      .reduce((sum, r) => sum + r.count, 0);

    if (totalMinimumRequired > effectiveTeamConfig.maxSize) {
      throw createValidationError(
        `Combined minimum year constraints (${totalMinimumRequired}) exceed maximum team size (${effectiveTeamConfig.maxSize})`
      );
    }

    data.teamConstraints = {
      allowedYears,
      allowedBranches,
      yearRules,
      customNote: String(rawConstraints.customNote || '').trim(),
    };
  }

  // 3. Student registration fields
  if (data.studentFields !== undefined || !existingEvent) {
    const rawFields = data.studentFields || {};
    const rawStd = rawFields.standardFields || {};
    const collectFor = rawFields.collectFor === 'leader' ? 'leader' : 'all';

    const standardFields = {
      rollNo: rawStd.rollNo !== false,
      branch: rawStd.branch !== false,
      year: rawStd.year !== false,
      phone: rawStd.phone !== false,
      email: rawStd.email !== false,
    };

    const rawCustom = Array.isArray(rawFields.customFields) ? rawFields.customFields : [];
    const usedKeys = new Set();
    const customFields = [];

    rawCustom.forEach((field, idx) => {
      const label = String(field?.label || '').trim();
      if (!label) {
        throw createValidationError(`Custom student field #${idx + 1} must have a label`);
      }

      let key = toSlugKey(field?.key || label, idx);
      while (usedKeys.has(key)) {
        key = `${key}_${idx + 1}`;
      }
      usedKeys.add(key);

      const type = VALID_FIELD_TYPES.includes(field?.type) ? field.type : 'text';
      const options =
        type === 'select' && Array.isArray(field?.options)
          ? field.options.map((o) => String(o).trim()).filter(Boolean)
          : [];

      if (type === 'select' && options.length === 0) {
        throw createValidationError(`Dropdown field "${label}" must include at least one option`);
      }

      customFields.push({
        key,
        label,
        type,
        required: Boolean(field?.required),
        options,
        placeholder: String(field?.placeholder || '').trim(),
      });
    });

    data.studentFields = {
      collectFor,
      standardFields,
      customFields,
    };
  }

  return data;
};

const normalizeCustomResponses = (rawResponses) => {
  if (!rawResponses || typeof rawResponses !== 'object' || Array.isArray(rawResponses)) {
    return {};
  }
  const clean = {};
  for (const [k, v] of Object.entries(rawResponses)) {
    if (v !== undefined && v !== null) {
      clean[String(k)] = String(v).trim();
    }
  }
  return clean;
};

const normalizeParticipant = (raw = {}, fallbackUser = null) => {
  const parsedYear = raw.year !== undefined && raw.year !== null && raw.year !== ''
    ? Number(raw.year)
    : fallbackUser?.year ?? null;

  return {
    name: String(raw.name ?? fallbackUser?.name ?? '').trim(),
    rollNo: String(raw.rollNo ?? fallbackUser?.rollNo ?? '').trim(),
    branch: String(raw.branch ?? raw.department ?? fallbackUser?.department ?? '').trim(),
    year: VALID_YEARS.includes(parsedYear) ? parsedYear : null,
    phone: String(raw.phone ?? fallbackUser?.phone ?? '').trim(),
    email: String(raw.email ?? fallbackUser?.email ?? '').trim(),
    customResponses: normalizeCustomResponses(raw.customResponses),
  };
};

const validateParticipantFields = (participant, label, event, validateCustom) => {
  const std = event?.studentFields?.standardFields || {};
  const hasYearRules = (event?.teamConstraints?.yearRules?.length || 0) > 0 ||
    ((event?.teamConstraints?.allowedYears?.length || 0) > 0 && event.teamConstraints.allowedYears.length < 4);
  const hasBranchRules = (event?.teamConstraints?.allowedBranches?.length || 0) > 0;

  if (!participant.name) {
    throw createValidationError(`${label}: Full name is required`);
  }
  if ((std.rollNo !== false) && !participant.rollNo) {
    throw createValidationError(`${label}: Roll number is required`);
  }
  if ((std.branch !== false || hasBranchRules) && !participant.branch) {
    throw createValidationError(`${label}: Branch / department is required`);
  }
  if ((std.year !== false || hasYearRules) && !VALID_YEARS.includes(participant.year)) {
    throw createValidationError(`${label}: Academic year (1, 2, 3, or 4) is required`);
  }
  if ((std.email !== false) && !participant.email) {
    throw createValidationError(`${label}: Email address is required`);
  }

  if (validateCustom) {
    const customFields = event?.studentFields?.customFields || [];
    for (const field of customFields) {
      if (field.required) {
        const val = participant.customResponses?.[field.key];
        if (!val) {
          throw createValidationError(`${label}: "${field.label}" is required`);
        }
      }
    }
  }
};

const validateRegistrationAgainstEvent = (event, payload = {}, user = {}) => {
  const teamConfig = event?.teamConfig || { mode: 'individual', minSize: 1, maxSize: 1 };
  const constraints = event?.teamConstraints || {};
  const studentFields = event?.studentFields || {};

  const minSize = Math.max(1, Number(teamConfig.minSize) || 1);
  const maxSize = Math.max(minSize, Number(teamConfig.maxSize) || 1);
  const isTeamEvent = maxSize > 1 || teamConfig.mode !== 'individual';

  const leaderPayload = payload.leader && typeof payload.leader === 'object'
    ? payload.leader
    : {
        name: payload.name,
        rollNo: payload.rollNo,
        branch: payload.branch,
        year: payload.year,
        phone: payload.phone,
        email: payload.email,
        customResponses: payload.customResponses,
      };

  const leader = normalizeParticipant(leaderPayload, user);

  const rawMembers = Array.isArray(payload.teamMembers) ? payload.teamMembers : [];
  const members = rawMembers
    .map((m) => (typeof m === 'string' ? { name: m } : normalizeParticipant(m)))
    .filter((m) => m.name || m.rollNo || m.email || m.branch || m.year);

  const teamName = String(payload.teamName || '').trim();
  if (isTeamEvent && !teamName) {
    throw createValidationError('Team name is required for team registrations');
  }

  const allParticipants = [leader, ...members];
  const totalCount = allParticipants.length;

  if (teamConfig.mode === 'fixed' && totalCount !== minSize) {
    throw createValidationError(
      `This event requires an exact team size of ${minSize} members (currently ${totalCount})`
    );
  }
  if (totalCount < minSize || totalCount > maxSize) {
    throw createValidationError(
      `Team size must be between ${minSize} and ${maxSize} members (currently ${totalCount})`
    );
  }

  const collectCustomForAll = studentFields.collectFor !== 'leader';
  validateParticipantFields(leader, isTeamEvent ? 'Team Leader' : 'Participant', event, true);
  members.forEach((member, idx) => {
    validateParticipantFields(member, `Team Member #${idx + 2}`, event, collectCustomForAll);
  });

  // Duplicate roll number guard within team
  const seenRolls = new Set();
  allParticipants.forEach((p, idx) => {
    if (!p.rollNo) return;
    const normalizedRoll = p.rollNo.toUpperCase();
    if (seenRolls.has(normalizedRoll)) {
      throw createValidationError(
        `Duplicate roll number "${p.rollNo}" found in team (Participant #${idx + 1})`
      );
    }
    seenRolls.add(normalizedRoll);
  });

  // Allowed academic years check
  const allowedYears = Array.isArray(constraints.allowedYears) && constraints.allowedYears.length > 0
    ? constraints.allowedYears
    : [1, 2, 3, 4];

  allParticipants.forEach((p, idx) => {
    if (p.year && !allowedYears.includes(p.year)) {
      const label = idx === 0 ? (isTeamEvent ? 'Team Leader' : 'Participant') : `Team Member #${idx + 1}`;
      throw createValidationError(
        `${label} (Year ${p.year}) is not eligible. Allowed years: ${allowedYears.map((y) => `${y}`).join(', ')}`
      );
    }
  });

  // Allowed branches check
  const allowedBranches = Array.isArray(constraints.allowedBranches)
    ? constraints.allowedBranches.map((b) => String(b).trim()).filter(Boolean)
    : [];

  if (allowedBranches.length > 0) {
    const allowedUpper = new Set(allowedBranches.map((b) => b.toUpperCase()));
    allParticipants.forEach((p, idx) => {
      if (!allowedUpper.has(p.branch.toUpperCase())) {
        const label = idx === 0 ? (isTeamEvent ? 'Team Leader' : 'Participant') : `Team Member #${idx + 1}`;
        throw createValidationError(
          `${label} branch "${p.branch}" is not eligible. Allowed branches: ${allowedBranches.join(', ')}`
        );
      }
    });
  }

  // Year composition constraints (e.g., at least one 4th year)
  const yearCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  allParticipants.forEach((p) => {
    if (VALID_YEARS.includes(p.year)) {
      yearCounts[p.year] += 1;
    }
  });

  const yearRules = Array.isArray(constraints.yearRules) ? constraints.yearRules : [];
  for (const rule of yearRules) {
    const targetYear = Number(rule.year);
    const actual = yearCounts[targetYear] || 0;
    const count = Number(rule.count) || 0;

    if (rule.ruleType === 'min' && actual < count) {
      throw createValidationError(
        `Team constraint not met: requires at least ${count} student(s) from Year ${targetYear} (currently ${actual})`
      );
    }
    if (rule.ruleType === 'max' && actual > count) {
      throw createValidationError(
        `Team constraint not met: allows at most ${count} student(s) from Year ${targetYear} (currently ${actual})`
      );
    }
    if (rule.ruleType === 'exact' && actual !== count) {
      throw createValidationError(
        `Team constraint not met: requires exactly ${count} student(s) from Year ${targetYear} (currently ${actual})`
      );
    }
  }

  return {
    leader,
    members,
    teamName: isTeamEvent ? teamName : '',
  };
};

module.exports = {
  VALID_YEARS,
  VALID_RULE_TYPES,
  VALID_FIELD_TYPES,
  normalizeEventConfig,
  validateRegistrationAgainstEvent,
};
