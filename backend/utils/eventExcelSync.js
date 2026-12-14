const ExcelJS = require('exceljs');
const Registration = require('../models/Registration');
const User = require('../models/User');
const generateTicketId = require('./generateTicket');
const { normalizeHeaderKey, parseSheetToRawRows } = require('./bulkCertificates');

const HEADER_ALIASES = {
  name: new Set(['name', 'fullname', 'participantname', 'studentname', 'leadername', 'participant', 'student']),
  rollNo: new Set(['rollno', 'rollnumber', 'htno', 'hallticket', 'hallticketno', 'regno', 'registrationno']),
  email: new Set(['email', 'emailid', 'emailaddress', 'mail', 'studentemail']),
  branch: new Set(['branch', 'department', 'dept']),
  year: new Set(['year', 'academicyear', 'yr']),
  phone: new Set(['phone', 'phoneno', 'phonenumber', 'mobile', 'mobileno', 'contact']),
  teamName: new Set(['teamname', 'team', 'squad']),
  status: new Set(['status', 'attendance', 'attendancestatus']),
};

const resolveStandardField = (normalizedHeader) => {
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.has(normalizedHeader)) return field;
  }
  return null;
};

const parseYearValue = (raw) => {
  const str = String(raw || '').trim();
  if (!str) return null;
  const match = str.match(/[1-4]/);
  if (match) return Number(match[0]);
  const upper = str.toUpperCase();
  if (upper === 'I') return 1;
  if (upper === 'II') return 2;
  if (upper === 'III') return 3;
  if (upper === 'IV') return 4;
  return null;
};

const normalizeRegistrationStatus = (raw) => {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'attended' || val === 'present' || val === 'yes' || val === 'checkedin') {
    return 'attended';
  }
  if (val === 'absent') return 'absent';
  return 'registered';
};

const parseParticipantsSheet = async (buffer, originalName = '') => {
  const rawRows = await parseSheetToRawRows(buffer, originalName);
  if (!Array.isArray(rawRows) || rawRows.length < 2) {
    return [];
  }

  const rawHeaders = rawRows[0].map((h) => String(h || '').trim());
  const normalizedHeaders = rawHeaders.map((h) => normalizeHeaderKey(h));
  const fieldByCol = normalizedHeaders.map((h) => resolveStandardField(h));

  if (!fieldByCol.includes('name') && !fieldByCol.includes('email') && !fieldByCol.includes('rollNo')) {
    const err = new Error(
      'Excel sheet must include participant columns such as Name, RollNo, and Email'
    );
    err.statusCode = 400;
    throw err;
  }

  const rows = [];
  for (let i = 1; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (!row || row.every((c) => !String(c || '').trim())) continue;

    const record = {
      name: '',
      rollNo: '',
      email: '',
      branch: '',
      year: null,
      phone: '',
      teamName: '',
      status: 'registered',
      customResponses: {},
    };

    for (let col = 0; col < rawHeaders.length; col += 1) {
      const value = String(row[col] || '').trim();
      const stdField = fieldByCol[col];
      if (stdField) {
        if (stdField === 'year') {
          record.year = parseYearValue(value);
        } else if (stdField === 'email') {
          record.email = value.toLowerCase();
        } else if (stdField === 'status') {
          record.status = normalizeRegistrationStatus(value);
        } else {
          record[stdField] = value;
        }
      } else if (rawHeaders[col] && value) {
        record.customResponses[rawHeaders[col]] = value;
      }
    }

    if (!record.name && !record.email && !record.rollNo) continue;
    rows.push(record);
  }

  return rows;
};

const escapeRegex = (str = '') => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const groupRowsIntoEntries = (rows = []) => {
  const entries = [];
  const teamsByKey = new Map();

  for (const row of rows) {
    const teamKey = row.teamName ? row.teamName.trim().toLowerCase() : '';
    if (teamKey) {
      if (!teamsByKey.has(teamKey)) {
        const teamEntry = {
          leader: row,
          members: [],
        };
        teamsByKey.set(teamKey, teamEntry);
        entries.push(teamEntry);
      } else {
        teamsByKey.get(teamKey).members.push({
          name: row.name || 'Team Member',
          rollNo: row.rollNo || '',
          branch: row.branch || '',
          year: row.year ?? null,
          phone: row.phone || '',
          email: row.email || '',
          customResponses: row.customResponses || {},
        });
      }
    } else {
      entries.push({ leader: row, members: [] });
    }
  }

  return entries;
};

const syncEventParticipantsFromSheet = async ({ event, buffer, originalName = 'participants.xlsx' }) => {
  const rows = await parseParticipantsSheet(buffer, originalName);
  if (rows.length === 0) {
    const err = new Error('The uploaded Excel sheet contains no participant rows');
    err.statusCode = 400;
    throw err;
  }

  const entries = groupRowsIntoEntries(rows);
  const emailList = [...new Set(rows.map((r) => r.email).filter(Boolean))];
  const rollList = [...new Set(rows.map((r) => r.rollNo).filter(Boolean))];

  const userQueryParts = [];
  if (emailList.length > 0) {
    userQueryParts.push({
      email: { $in: emailList.map((e) => new RegExp(`^${escapeRegex(e)}$`, 'i')) },
    });
  }
  if (rollList.length > 0) {
    userQueryParts.push({
      rollNo: { $in: rollList.map((r) => new RegExp(`^${escapeRegex(r)}$`, 'i')) },
    });
  }

  const matchedUsers = userQueryParts.length
    ? await User.find({ $or: userQueryParts }).select('_id name email rollNo department year phone')
    : [];

  const userByEmail = new Map();
  const userByRoll = new Map();
  for (const u of matchedUsers) {
    if (u.email) userByEmail.set(String(u.email).trim().toLowerCase(), u);
    if (u.rollNo) userByRoll.set(String(u.rollNo).trim().toLowerCase(), u);
  }

  const existingRegs = await Registration.find({ eventId: event._id });
  const existingByUserId = new Map();
  const existingByEmail = new Map();
  const existingByRoll = new Map();
  for (const reg of existingRegs) {
    if (reg.userId) existingByUserId.set(String(reg.userId), reg);
    if (reg.email) existingByEmail.set(String(reg.email).trim().toLowerCase(), reg);
    if (reg.rollNo) existingByRoll.set(String(reg.rollNo).trim().toLowerCase(), reg);
  }

  let createdCount = 0;
  let updatedCount = 0;

  for (const entry of entries) {
    const leader = entry.leader;
    const matchedUser =
      (leader.email ? userByEmail.get(leader.email) : null) ||
      (leader.rollNo ? userByRoll.get(leader.rollNo.toLowerCase()) : null) ||
      null;

    const existingReg =
      (matchedUser ? existingByUserId.get(String(matchedUser._id)) : null) ||
      (leader.email ? existingByEmail.get(leader.email) : null) ||
      (leader.rollNo ? existingByRoll.get(leader.rollNo.toLowerCase()) : null) ||
      null;

    const resolvedName = leader.name || matchedUser?.name || 'Participant';
    const resolvedRoll = leader.rollNo || matchedUser?.rollNo || 'N/A';
    const resolvedBranch = leader.branch || matchedUser?.department || 'General';
    const resolvedYear = leader.year ?? matchedUser?.year ?? null;
    const resolvedPhone = leader.phone || matchedUser?.phone || '';
    const resolvedEmail = leader.email || matchedUser?.email || `${resolvedRoll.toLowerCase()}@pending.local`;
    const isAttended = leader.status === 'attended';

    if (existingReg) {
      existingReg.name = resolvedName;
      existingReg.rollNo = resolvedRoll;
      existingReg.branch = resolvedBranch;
      existingReg.year = resolvedYear;
      existingReg.phone = resolvedPhone;
      existingReg.email = resolvedEmail;
      if (leader.teamName) existingReg.teamName = leader.teamName;
      if (entry.members.length > 0) existingReg.teamMembers = entry.members;
      if (leader.status !== 'registered' || !existingReg.status) {
        existingReg.status = leader.status;
      }
      if (isAttended) existingReg.checkedIn = true;
      if (!existingReg.userId && matchedUser) {
        existingReg.userId = matchedUser._id;
      }
      if (leader.customResponses && Object.keys(leader.customResponses).length > 0) {
        existingReg.customResponses = {
          ...(existingReg.customResponses || {}),
          ...leader.customResponses,
        };
      }
      await existingReg.save();
      updatedCount += 1;
    } else {
      const created = await Registration.create({
        userId: matchedUser ? matchedUser._id : null,
        eventId: event._id,
        ticketId: generateTicketId(),
        name: resolvedName,
        rollNo: resolvedRoll,
        branch: resolvedBranch,
        year: resolvedYear,
        phone: resolvedPhone,
        email: resolvedEmail,
        teamName: leader.teamName || '',
        teamMembers: entry.members,
        customResponses: leader.customResponses || {},
        status: leader.status || 'registered',
        checkedIn: isAttended,
      });

      if (created.userId) existingByUserId.set(String(created.userId), created);
      if (created.email) existingByEmail.set(String(created.email).trim().toLowerCase(), created);
      if (created.rollNo) existingByRoll.set(String(created.rollNo).trim().toLowerCase(), created);
      createdCount += 1;
    }
  }

  return {
    fileName: originalName,
    totalRows: rows.length,
    syncedCount: createdCount + updatedCount,
    createdCount,
    updatedCount,
  };
};

const createParticipantsWorkbookBuffer = async (registrations = []) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Participants');

  sheet.columns = [
    { header: 'Name', key: 'name', width: 26 },
    { header: 'RollNo', key: 'rollNo', width: 16 },
    { header: 'Email', key: 'email', width: 30 },
    { header: 'Branch', key: 'branch', width: 12 },
    { header: 'Year', key: 'year', width: 8 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'TeamName', key: 'teamName', width: 20 },
    { header: 'Status', key: 'status', width: 14 },
  ];
  sheet.getRow(1).font = { bold: true };

  if (registrations.length === 0) {
    sheet.addRow({
      name: 'Example Student',
      rollNo: '23911A0501',
      email: 'student@gprec.ac.in',
      branch: 'CSE',
      year: 3,
      phone: '9876543210',
      teamName: '',
      status: 'registered',
    });
  } else {
    for (const reg of registrations) {
      const status = ['pending', 'approved'].includes(reg.status)
        ? 'registered'
        : reg.status || 'registered';
      sheet.addRow({
        name: reg.name || reg.userId?.name || '',
        rollNo: reg.rollNo || reg.userId?.rollNo || '',
        email: reg.email || reg.userId?.email || '',
        branch: reg.branch || reg.userId?.department || '',
        year: reg.year ?? reg.userId?.year ?? '',
        phone: reg.phone || '',
        teamName: reg.teamName || '',
        status,
      });

      const members = Array.isArray(reg.teamMembers) ? reg.teamMembers : [];
      for (const m of members) {
        if (m && typeof m === 'object') {
          sheet.addRow({
            name: m.name || '',
            rollNo: m.rollNo || '',
            email: m.email || '',
            branch: m.branch || '',
            year: m.year ?? '',
            phone: m.phone || '',
            teamName: reg.teamName || '',
            status,
          });
        }
      }
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
};

module.exports = {
  parseParticipantsSheet,
  syncEventParticipantsFromSheet,
  createParticipantsWorkbookBuffer,
};
