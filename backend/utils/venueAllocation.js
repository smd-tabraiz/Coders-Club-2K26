const ExcelJS = require('exceljs');

const getRegistrationHeadcount = (reg) => {
  const members = Array.isArray(reg?.teamMembers) ? reg.teamMembers.length : 0;
  return 1 + members;
};

const getLeaderFields = (reg) => ({
  name: reg?.name || reg?.userId?.name || '',
  rollNo: reg?.rollNo || reg?.userId?.rollNo || '',
  branch: reg?.branch || reg?.userId?.department || '',
  year: reg?.year ?? reg?.userId?.year ?? '',
  email: reg?.email || reg?.userId?.email || '',
  phone: reg?.phone || '',
});

const sortRegistrationsForAllocation = (registrations = [], sortBy = 'rollNo') => {
  const copy = [...registrations];
  copy.sort((a, b) => {
    const la = getLeaderFields(a);
    const lb = getLeaderFields(b);
    if (sortBy === 'branch') {
      const branchCmp = String(la.branch).localeCompare(String(lb.branch), undefined, { sensitivity: 'base' });
      if (branchCmp !== 0) return branchCmp;
      return String(la.rollNo).localeCompare(String(lb.rollNo), undefined, { numeric: true, sensitivity: 'base' });
    }
    if (sortBy === 'registeredAt') {
      const ta = new Date(a.registeredAt || a.createdAt || 0).getTime();
      const tb = new Date(b.registeredAt || b.createdAt || 0).getTime();
      return ta - tb;
    }
    // Default: rollNo natural ascending
    const rollCmp = String(la.rollNo).localeCompare(String(lb.rollNo), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    if (rollCmp !== 0) return rollCmp;
    return String(la.name).localeCompare(String(lb.name), undefined, { sensitivity: 'base' });
  });
  return copy;
};

/**
 * Allocates event registrations sequentially into custom venues by configured capacity.
 * - capacityUnit = 'seats': fills each venue up to N total student seats (keeps teams together).
 * - capacityUnit = 'entries': fills each venue up to N registrations/teams.
 */
const allocateRegistrationsToVenues = ({
  registrations = [],
  venues = [],
  capacityUnit = 'seats',
  sortBy = 'rollNo',
}) => {
  const cleanVenues = (Array.isArray(venues) ? venues : [])
    .map((v) => ({
      name: String(v?.name || '').trim(),
      capacity: Math.max(0, parseInt(v?.capacity, 10) || 0),
      seatPrefix: String(v?.seatPrefix || '').trim(),
    }))
    .filter((v) => v.name && v.capacity > 0);

  if (cleanVenues.length === 0) {
    const err = new Error('Please provide at least one venue with a name and positive capacity count.');
    err.statusCode = 400;
    throw err;
  }

  const ordered = sortRegistrationsForAllocation(registrations, sortBy);
  const buckets = cleanVenues.map((v) => ({
    venue: v.name,
    capacity: v.capacity,
    seatPrefix: v.seatPrefix,
    usedSeats: 0,
    usedEntries: 0,
    seatCounter: 0,
  }));

  const assignments = [];
  let venueIdx = 0;
  let allocatedCount = 0;
  let allocatedStudents = 0;
  let unassignedCount = 0;
  let totalStudents = 0;

  for (const reg of ordered) {
    const headcount = getRegistrationHeadcount(reg);
    totalStudents += headcount;

    let assignedBucket = null;
    while (venueIdx < buckets.length) {
      const current = buckets[venueIdx];
      const currentUsage = capacityUnit === 'entries' ? current.usedEntries : current.usedSeats;
      const increment = capacityUnit === 'entries' ? 1 : headcount;

      // Always place at least one entry if bucket is still empty and capacity < team size,
      // otherwise ensure usage + increment stays within capacity before advancing.
      const fits =
        currentUsage + increment <= current.capacity ||
        (currentUsage === 0 && capacityUnit === 'seats' && headcount > current.capacity);

      if (fits) {
        assignedBucket = current;
        break;
      }
      venueIdx += 1;
    }

    if (assignedBucket) {
      assignedBucket.usedEntries += 1;
      assignedBucket.usedSeats += headcount;
      const startSeat = assignedBucket.seatCounter + 1;
      const endSeat = assignedBucket.seatCounter + headcount;
      assignedBucket.seatCounter = endSeat;

      const prefix = assignedBucket.seatPrefix || assignedBucket.venue;
      const seatLabel =
        headcount > 1 ? `${prefix} #${startSeat}-${endSeat}` : `${prefix} #${startSeat}`;

      allocatedCount += 1;
      allocatedStudents += headcount;
      assignments.push({
        registration: reg,
        allocatedVenue: assignedBucket.venue,
        venueSeatLabel: seatLabel,
      });
    } else {
      unassignedCount += 1;
      assignments.push({
        registration: reg,
        allocatedVenue: '',
        venueSeatLabel: '',
      });
    }
  }

  return {
    assignments,
    summary: buckets.map((b) => ({
      venue: b.venue,
      capacity: b.capacity,
      allocatedEntries: b.usedEntries,
      allocatedStudents: b.usedSeats,
    })),
    allocatedCount,
    allocatedStudents,
    unassignedCount,
    totalStudents,
  };
};

const expandRegistrationParticipants = (reg) => {
  const leader = getLeaderFields(reg);
  const members = Array.isArray(reg?.teamMembers) ? reg.teamMembers : [];
  const isTeam = Boolean(reg?.teamName) || members.length > 0;
  const rows = [
    {
      role: isTeam ? 'Team Leader' : 'Participant',
      ...leader,
    },
  ];

  members.forEach((m, idx) => {
    if (typeof m === 'string') {
      rows.push({
        role: `Member ${idx + 2}`,
        name: m,
        rollNo: '',
        branch: '',
        year: '',
        email: '',
        phone: '',
      });
    } else if (m && typeof m === 'object') {
      rows.push({
        role: `Member ${idx + 2}`,
        name: m.name || '',
        rollNo: m.rollNo || '',
        branch: m.branch || '',
        year: m.year ?? '',
        email: m.email || '',
        phone: m.phone || '',
      });
    }
  });

  return rows;
};

const makeUniqueSheetName = (rawName, usedNames) => {
  const sanitized = String(rawName || 'Venue')
    .replace(/[*?:\\/[\]]/g, ' ')
    .trim()
    .slice(0, 31) || 'Venue';
  let candidate = sanitized;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`;
    candidate = `${sanitized.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
};

const styleHeaderRow = (row) => {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4F46E5' },
  };
  row.alignment = { vertical: 'middle' };
};

const populateRosterSheet = (sheet, regs, { includeVenueCol = true } = {}) => {
  const columns = [
    { header: 'S.No', key: 'sno', width: 7 },
    ...(includeVenueCol ? [{ header: 'Allocated Venue', key: 'venue', width: 20 }] : []),
    { header: 'Seat / Slot', key: 'seat', width: 16 },
    { header: 'Ticket ID', key: 'ticketId', width: 18 },
    { header: 'Team Name', key: 'teamName', width: 18 },
    { header: 'Role', key: 'role', width: 13 },
    { header: 'Student Name', key: 'name', width: 24 },
    { header: 'Roll No', key: 'rollNo', width: 16 },
    { header: 'Branch', key: 'branch', width: 10 },
    { header: 'Year', key: 'year', width: 8 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Phone', key: 'phone', width: 14 },
    { header: 'Attendance', key: 'attendance', width: 13 },
    { header: 'Signature', key: 'signature', width: 18 },
  ];

  sheet.columns = columns;
  styleHeaderRow(sheet.getRow(1));

  let sno = 1;
  for (const reg of regs) {
    const statusLabel = reg.checkedIn || reg.status === 'attended'
      ? 'Present'
      : reg.status === 'absent'
      ? 'Absent'
      : 'Registered';
    const participants = expandRegistrationParticipants(reg);
    for (const person of participants) {
      sheet.addRow({
        sno: sno++,
        ...(includeVenueCol ? { venue: reg.allocatedVenue || 'Unassigned' } : {}),
        seat: reg.venueSeatLabel || '',
        ticketId: reg.ticketId || '',
        teamName: reg.teamName || 'Individual',
        role: person.role,
        name: person.name,
        rollNo: person.rollNo,
        branch: person.branch,
        year: person.year,
        email: person.email,
        phone: person.phone,
        attendance: statusLabel,
        signature: '',
      });
    }
  }
};

const buildVenueAllocationWorkbook = async ({ event, registrations = [] }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Coders Club GPREC';
  workbook.created = new Date();

  const usedNames = new Set();

  // 1. Summary Sheet
  const summarySheet = workbook.addWorksheet(makeUniqueSheetName('Summary', usedNames));
  summarySheet.addRow(['Event', event?.name || 'Event']);
  summarySheet.addRow([
    'Date & Time',
    `${event?.date ? new Date(event.date).toISOString().split('T')[0] : 'TBA'}${event?.time ? ` · ${event.time}` : ''}`,
  ]);
  summarySheet.addRow(['Default Event Venue', event?.venue || 'TBA']);
  summarySheet.addRow(['Generated At', new Date().toLocaleString()]);
  summarySheet.addRow([]);

  const tableHeader = summarySheet.addRow([
    'Allocated Venue',
    'Entries / Teams',
    'Total Students',
    'Present Entries',
    'Absent Entries',
    'Unmarked Entries',
  ]);
  styleHeaderRow(tableHeader);
  summarySheet.columns = [
    { width: 26 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
  ];

  const groups = new Map();
  for (const reg of registrations) {
    const key = reg.allocatedVenue || 'Unassigned';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(reg);
  }

  for (const [venueName, list] of groups.entries()) {
    const totalStudents = list.reduce((sum, r) => sum + getRegistrationHeadcount(r), 0);
    const presentCount = list.filter((r) => r.checkedIn || r.status === 'attended').length;
    const absentCount = list.filter((r) => r.status === 'absent').length;
    const unmarkedCount = list.length - presentCount - absentCount;
    summarySheet.addRow([
      venueName,
      list.length,
      totalStudents,
      presentCount,
      absentCount,
      unmarkedCount,
    ]);
  }

  // 2. All Venues Master Roster Sheet
  const allSheet = workbook.addWorksheet(makeUniqueSheetName('All Venues', usedNames));
  populateRosterSheet(allSheet, registrations, { includeVenueCol: true });

  // 3. Dedicated Printable Attendance Sheet per Venue
  for (const [venueName, list] of groups.entries()) {
    const sheet = workbook.addWorksheet(makeUniqueSheetName(venueName, usedNames));
    populateRosterSheet(sheet, list, { includeVenueCol: false });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
};

const renderVenueDraftMessage = ({ template, registration, event, recipientName }) => {
  const formattedDate = event?.date
    ? new Date(event.date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Date TBA';

  const values = {
    name: recipientName || registration?.name || 'Participant',
    event: event?.name || 'Coders Club Event',
    venue: registration?.allocatedVenue || event?.venue || 'Venue TBA',
    seat: registration?.venueSeatLabel || 'Assigned Seat',
    ticketId: registration?.ticketId || '',
    date: formattedDate,
    time: event?.time || 'TBA',
    team: registration?.teamName || 'Individual',
  };

  return String(template || '')
    .replace(/\{\{\s*name\s*\}\}/gi, values.name)
    .replace(/\{\{\s*event\s*\}\}/gi, values.event)
    .replace(/\{\{\s*venue\s*\}\}/gi, values.venue)
    .replace(/\{\{\s*seat\s*\}\}/gi, values.seat)
    .replace(/\{\{\s*ticketId\s*\}\}/gi, values.ticketId)
    .replace(/\{\{\s*date\s*\}\}/gi, values.date)
    .replace(/\{\{\s*time\s*\}\}/gi, values.time)
    .replace(/\{\{\s*team\s*\}\}/gi, values.team);
};

module.exports = {
  getRegistrationHeadcount,
  sortRegistrationsForAllocation,
  allocateRegistrationsToVenues,
  buildVenueAllocationWorkbook,
  renderVenueDraftMessage,
};
