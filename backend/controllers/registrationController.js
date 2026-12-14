const mongoose = require('mongoose');
const Registration = require('../models/Registration');
const Event = require('../models/Event');
const Notification = require('../models/Notification');
const generateTicketId = require('../utils/generateTicket');
const sendEmail = require('../utils/sendEmail');
const { validateRegistrationAgainstEvent } = require('../utils/eventConstraints');
const { emitToRoles, emitToUser, emitPublic } = require('../utils/socketHub');
const { emitToUsers } = require('../utils/notificationHub');
const {
  allocateRegistrationsToVenues,
  buildVenueAllocationWorkbook,
  renderVenueDraftMessage,
  sortRegistrationsForAllocation,
} = require('../utils/venueAllocation');

const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

const extractParticipantRows = (reg) => {
  const members = Array.isArray(reg.teamMembers) ? reg.teamMembers : [];
  const isTeam = Boolean(reg.teamName) || members.length > 0;
  const totalSize = 1 + members.length;

  const leaderRow = {
    role: isTeam ? 'Team Leader' : 'Participant',
    teamName: reg.teamName || '—',
    teamSize: totalSize,
    name: reg.name || reg.userId?.name || '',
    rollNo: reg.rollNo || reg.userId?.rollNo || '',
    branch: reg.branch || reg.userId?.department || '',
    year: reg.year ?? reg.userId?.year ?? '',
    email: reg.email || reg.userId?.email || '',
    phone: reg.phone || '',
    customResponses: reg.customResponses || {},
  };

  const memberRows = members.map((member, idx) => {
    if (typeof member === 'string') {
      return {
        role: `Member ${idx + 2}`,
        teamName: reg.teamName || '—',
        teamSize: totalSize,
        name: member,
        rollNo: '',
        branch: '',
        year: '',
        email: '',
        phone: '',
        customResponses: {},
      };
    }
    return {
      role: `Member ${idx + 2}`,
      teamName: reg.teamName || '—',
      teamSize: totalSize,
      name: member?.name || '',
      rollNo: member?.rollNo || '',
      branch: member?.branch || '',
      year: member?.year ?? '',
      email: member?.email || '',
      phone: member?.phone || '',
      customResponses: member?.customResponses || {},
    };
  });

  return [leaderRow, ...memberRows];
};

// ─── Register for an Event ────────────────────────────────────────────────────
exports.registerForEvent = async (req, res, next) => {
  try {
    const eventId = req.body.event || req.body.eventId;

    if (!eventId) {
      return res.status(400).json({ success: false, message: 'Event ID is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    if (event.status !== 'upcoming') {
      return res.status(400).json({ success: false, message: 'Registrations are closed for this event' });
    }

    const userId = req.user._id.toString();

    const existing = await Registration.findOne({ userId, eventId });
    if (existing) {
      return res.status(400).json({ success: false, message: 'You have already registered for this event' });
    }

    // If this student was pre-synced via event Excel sheet before account linkage, attach their userId cleanly
    const leaderEmail = String(req.body.email || req.user.email || '').trim();
    const leaderRoll = String(req.body.rollNo || req.user.rollNo || '').trim();
    if (leaderEmail || leaderRoll) {
      const preSynced = await Registration.findOne({
        eventId,
        userId: null,
        $or: [
          ...(leaderEmail
            ? [{ email: new RegExp(`^${leaderEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }]
            : []),
          ...(leaderRoll
            ? [{ rollNo: new RegExp(`^${leaderRoll.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }]
            : []),
        ],
      });
      if (preSynced) {
        preSynced.userId = userId;
        await preSynced.save();
        return res.status(200).json({
          success: true,
          message: 'Linked existing Excel registration to your account',
          data: preSynced,
        });
      }
    }

    const count = await Registration.countDocuments({ eventId, status: { $ne: 'rejected' } });
    if (event.maxParticipants && count >= event.maxParticipants) {
      return res.status(400).json({ success: false, message: 'Event is fully booked' });
    }

    let validated;
    try {
      validated = validateRegistrationAgainstEvent(event, req.body, req.user);
    } catch (validationErr) {
      return res.status(validationErr.statusCode || 400).json({
        success: false,
        message: validationErr.message,
      });
    }

    const ticketId = generateTicketId();

    const registration = await Registration.create({
      userId,
      eventId,
      ticketId,
      name: validated.leader.name,
      rollNo: validated.leader.rollNo,
      branch: validated.leader.branch,
      year: validated.leader.year ?? null,
      phone: validated.leader.phone || '',
      email: validated.leader.email,
      teamName: validated.teamName,
      teamMembers: validated.members,
      customResponses: validated.leader.customResponses || {},
      status: 'registered',
    });

    if (event.registrationFee) {
      event.revenue = (event.revenue || 0) + event.registrationFee;
      await event.save();
    }

    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'created',
      eventId: String(eventId),
    });
    emitToUser(userId, 'registrations:updated', { action: 'created', eventId: String(eventId) });
    emitPublic('events:updated', { action: 'registration-sync', eventId: String(eventId) });
    emitPublic('stats:updated', {});

    res.status(201).json({ success: true, data: registration });
  } catch (error) {
    next(error);
  }
};

// ─── Get My Registrations ─────────────────────────────────────────────────────
exports.getMyRegistrations = async (req, res, next) => {
  try {
    const registrations = await Registration.find({ userId: req.user._id })
      .populate('eventId', 'name date venue category banner status registrationFee')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: registrations });
  } catch (error) {
    next(error);
  }
};

// ─── Get All Registrations ────────────────────────────────────────────────────
exports.getAllRegistrations = async (req, res, next) => {
  try {
    const { event, status, allocatedVenue, page = 1, limit = 20 } = req.query;

    const filter = {};
    if (event) filter.eventId = event;
    if (status) filter.status = status;
    if (allocatedVenue === '__unassigned__') {
      filter.$or = [{ allocatedVenue: '' }, { allocatedVenue: { $exists: false } }, { allocatedVenue: null }];
    } else if (allocatedVenue) {
      filter.allocatedVenue = allocatedVenue;
    }

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.min(1000, Math.max(1, parseInt(limit, 10) || 20));

    const total = await Registration.countDocuments(filter);
    const registrations = await Registration.find(filter)
      .populate('eventId', 'name date venue category status studentFields teamConfig')
      .populate('userId', 'name email rollNo department year photo')
      .sort({ createdAt: -1 })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit);

    res.json({
      success: true,
      count: registrations.length,
      total,
      page: parsedPage,
      totalPages: Math.ceil(total / parsedLimit),
      data: registrations,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Export Registrations CSV ─────────────────────────────────────────────────
exports.exportRegistrations = async (req, res, next) => {
  try {
    const { event, status, search } = req.query;

    const filter = {};
    if (event && event !== 'all') filter.eventId = event;
    if (status && status !== 'all') filter.status = status;

    let registrations = await Registration.find(filter)
      .populate('eventId', 'name date venue category status studentFields teamConfig')
      .populate('userId', 'name email rollNo department year')
      .sort({ createdAt: -1 })
      .lean();

    const queryText = String(search || '').trim().toLowerCase();
    if (queryText) {
      registrations = registrations.filter((reg) => {
        const rows = extractParticipantRows(reg);
        const topMatch =
          (reg.ticketId || '').toLowerCase().includes(queryText) ||
          (reg.teamName || '').toLowerCase().includes(queryText) ||
          (reg.eventId?.name || '').toLowerCase().includes(queryText);
        const memberMatch = rows.some(
          (row) =>
            row.name.toLowerCase().includes(queryText) ||
            row.rollNo.toLowerCase().includes(queryText) ||
            row.email.toLowerCase().includes(queryText)
        );
        return topMatch || memberMatch;
      });
    }

    const customFieldMap = new Map();
    for (const reg of registrations) {
      const configured = reg.eventId?.studentFields?.customFields || [];
      for (const cf of configured) {
        if (cf?.key && !customFieldMap.has(cf.key)) {
          customFieldMap.set(cf.key, cf.label || cf.key);
        }
      }
      const leaderKeys = Object.keys(reg.customResponses || {});
      for (const k of leaderKeys) {
        if (!customFieldMap.has(k)) customFieldMap.set(k, k);
      }
      for (const member of reg.teamMembers || []) {
        if (member && typeof member === 'object' && member.customResponses) {
          for (const k of Object.keys(member.customResponses)) {
            if (!customFieldMap.has(k)) customFieldMap.set(k, k);
          }
        }
      }
    }

    const customColumns = [...customFieldMap.entries()];
    const headers = [
      'Ticket ID',
      'Event Name',
      'Category',
      'Allocated Venue',
      'Seat / Slot',
      'Status',
      'Checked In',
      'Registered At',
      'Team Name',
      'Team Size',
      'Leader / Student Name',
      'Roll No',
      'Branch',
      'Year',
      'Email',
      'Phone',
      'Team Members',
      ...customColumns.map(([, label]) => label),
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const reg of registrations) {
      const eventName = reg.eventId?.name || 'Event';
      const category = reg.eventId?.category || '';
      const regDate = reg.registeredAt || reg.createdAt;
      const formattedDate = regDate ? new Date(regDate).toISOString().split('T')[0] : '';
      const [leader, ...members] = extractParticipantRows(reg);
      const displayStatus = ['pending', 'approved'].includes(reg.status)
        ? 'registered'
        : reg.status || 'registered';

      const membersSummary =
        members.length > 0
          ? members
              .map((m) => {
                const details = [m.rollNo, m.branch, m.year ? `Year ${m.year}` : '', m.email]
                  .filter(Boolean)
                  .join(' · ');
                return details ? `${m.name || 'Member'} (${details})` : m.name || 'Member';
              })
              .join('; ')
          : '—';

      const formatCustomCell = (key) => {
        const leaderVal = leader.customResponses?.[key];
        const memberVals = members
          .map((m) => (m.customResponses?.[key] ? `${m.name || 'Member'}: ${m.customResponses[key]}` : ''))
          .filter(Boolean);
        if (leaderVal && memberVals.length > 0) {
          return `${leader.name || 'Leader'}: ${leaderVal}; ${memberVals.join('; ')}`;
        }
        return leaderVal || memberVals.join('; ') || '';
      };

      const rowCells = [
        reg.ticketId || '',
        eventName,
        category,
        reg.allocatedVenue || 'Unassigned',
        reg.venueSeatLabel || '',
        displayStatus,
        reg.checkedIn ? 'Yes' : 'No',
        formattedDate,
        reg.teamName || 'Individual',
        leader.teamSize,
        leader.name,
        leader.rollNo,
        leader.branch,
        leader.year ? `Year ${leader.year}` : '',
        leader.email,
        leader.phone,
        membersSummary,
        ...customColumns.map(([key]) => formatCustomCell(key)),
      ];
      lines.push(rowCells.map(escapeCsvCell).join(','));
    }

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const filename =
      event && event !== 'all'
        ? `event-${String(event).replace(/[^a-zA-Z0-9_-]/g, '')}-registrations.csv`
        : 'coders-club-registrations.csv';

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
};

// ─── Update Registration Attendance Status ────────────────────────────────────
exports.updateRegistrationStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const VALID_STATUSES = ['registered', 'attended', 'absent'];

    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
    }

    const updateFields = {
      status,
      checkedIn: status === 'attended',
      attendanceMarkedAt: status === 'registered' ? null : new Date(),
    };

    const registration = await Registration.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true, runValidators: true }
    );

    if (!registration) {
      return res.status(404).json({ success: false, message: 'Registration not found' });
    }

    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'updated',
      registrationId: String(registration._id),
    });
    if (registration.userId) {
      emitToUser(registration.userId, 'registrations:updated', {
        action: 'updated',
        registrationId: String(registration._id),
      });
    }

    res.json({ success: true, data: registration, message: `Registration ${status} successfully` });
  } catch (error) {
    next(error);
  }
};

// ─── Bulk Update Attendance ───────────────────────────────────────────────────
exports.bulkUpdateAttendance = async (req, res, next) => {
  try {
    const { registrationIds, eventId, allocatedVenue, status } = req.body;
    const VALID_STATUSES = ['registered', 'attended', 'absent'];
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid attendance status. Must be one of: ${VALID_STATUSES.join(', ')}`,
      });
    }

    const filter = { status: { $ne: 'rejected' } };
    if (Array.isArray(registrationIds) && registrationIds.length > 0) {
      filter._id = { $in: registrationIds };
    } else if (eventId) {
      filter.eventId = eventId;
      if (allocatedVenue && allocatedVenue !== 'all') {
        filter.allocatedVenue = allocatedVenue;
      }
    } else {
      return res.status(400).json({
        success: false,
        message: 'Select at least one registration or an event/venue to mark attendance',
      });
    }

    const updatePayload = {
      status,
      checkedIn: status === 'attended',
      attendanceMarkedAt: status === 'registered' ? null : new Date(),
    };

    const result = await Registration.updateMany(filter, { $set: updatePayload });
    const modifiedCount = result?.modifiedCount ?? result?.nModified ?? 0;

    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'bulk-attendance',
      status,
    });
    emitPublic('registrations:updated', { action: 'bulk-attendance', status });

    res.json({
      success: true,
      modifiedCount,
      message: `Marked ${modifiedCount} registration(s) as ${status}`,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Allocate Custom Venues By Count ──────────────────────────────────────────
exports.allocateEventVenues = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { venues, capacityUnit = 'seats', sortBy = 'rollNo' } = req.body;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const registrations = await Registration.find({
      eventId: event._id,
      status: { $ne: 'rejected' },
    }).populate('userId', 'name email rollNo department year');

    const allocation = allocateRegistrationsToVenues({
      registrations,
      venues,
      capacityUnit,
      sortBy,
    });

    const now = new Date();
    await Promise.all(
      allocation.assignments.map(async (item) => {
        item.registration.allocatedVenue = item.allocatedVenue;
        item.registration.venueSeatLabel = item.venueSeatLabel;
        item.registration.venueAllocatedAt = item.allocatedVenue ? now : null;
        if (typeof item.registration.save === 'function') {
          await item.registration.save();
        }
      })
    );

    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'venues-allocated',
      eventId: String(event._id),
    });
    emitPublic('registrations:updated', {
      action: 'venues-allocated',
      eventId: String(event._id),
    });

    res.json({
      success: true,
      message: `Allocated ${allocation.allocatedCount} entries (${allocation.allocatedStudents} students) across custom venues`,
      data: {
        summary: allocation.summary,
        allocatedCount: allocation.allocatedCount,
        allocatedStudents: allocation.allocatedStudents,
        unassignedCount: allocation.unassignedCount,
        totalStudents: allocation.totalStudents,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Manually Reassign Venue for One Registration ─────────────────────────────
exports.updateRegistrationVenue = async (req, res, next) => {
  try {
    const allocatedVenue = String(req.body.allocatedVenue || '').trim();
    const venueSeatLabel = String(req.body.venueSeatLabel || '').trim();

    const registration = await Registration.findByIdAndUpdate(
      req.params.id,
      {
        allocatedVenue,
        venueSeatLabel,
        venueAllocatedAt: allocatedVenue ? new Date() : null,
      },
      { new: true }
    );

    if (!registration) {
      return res.status(404).json({ success: false, message: 'Registration not found' });
    }

    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'venue-updated',
      registrationId: String(registration._id),
    });
    if (registration.userId) {
      emitToUser(registration.userId, 'registrations:updated', {
        action: 'venue-updated',
        registrationId: String(registration._id),
      });
    }

    res.json({ success: true, data: registration });
  } catch (error) {
    next(error);
  }
};

// ─── Download Multi-Sheet Venue Allocation Excel (.xlsx) ──────────────────────
exports.downloadVenueSheets = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { venue } = req.query;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const filter = { eventId: event._id, status: { $ne: 'rejected' } };
    if (venue && venue !== 'all') {
      filter.allocatedVenue = venue === '__unassigned__' ? '' : venue;
    }

    const registrations = await Registration.find(filter)
      .populate('userId', 'name email rollNo department year')
      .lean();

    const ordered = sortRegistrationsForAllocation(registrations, 'rollNo');
    const buffer = await buildVenueAllocationWorkbook({ event, registrations: ordered });
    const slug = (event.name || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${slug}-venue-sheets.xlsx"`
    );
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
};

// ─── Send Venue Details & Drafted Message to Participants ────────────────────
exports.sendVenueDetails = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { subject, messageTemplate, venueFilter = 'all' } = req.body;

    if (!messageTemplate || !String(messageTemplate).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a drafted message to send to participants',
      });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const filter = {
      eventId: event._id,
      status: { $ne: 'rejected' },
      allocatedVenue: { $nin: ['', null] },
    };
    if (venueFilter && venueFilter !== 'all') {
      filter.allocatedVenue = venueFilter;
    }

    const registrations = await Registration.find(filter).populate(
      'userId',
      'name email rollNo'
    );

    if (!registrations || registrations.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No venue-allocated participants found. Please allocate venues first.',
      });
    }

    let sentNotifications = 0;
    let sentEmails = 0;
    let simulatedEmails = 0;
    let failedEmails = 0;
    let lastProvider = 'console';
    const now = new Date();

    for (const reg of registrations) {
      const leaderEmail = String(reg.email || reg.userId?.email || '').trim();
      const leaderName = reg.name || reg.userId?.name || 'Participant';

      const personalizedLeaderMsg = renderVenueDraftMessage({
        template: messageTemplate,
        registration: reg,
        event,
        recipientName: leaderName,
      });

      const emailSubject =
        String(subject || '').trim() ||
        `Venue Allocation: ${reg.allocatedVenue} — ${event.name}`;

      // 1. In-app Notification + real-time push
      const targetUserId = reg.userId?._id ? String(reg.userId._id) : reg.userId ? String(reg.userId) : null;
      if (targetUserId) {
        try {
          if (
            mongoose.connection.readyState === 1 ||
            Notification.create !== mongoose.Model.create
          ) {
            const notif = await Notification.create({
              userId: targetUserId,
              title: `Venue Assigned: ${reg.allocatedVenue} (${event.name})`,
              message: personalizedLeaderMsg,
              type: 'event',
              link: '/dashboard/my-registrations',
            });
            emitToUsers([targetUserId], 'notification', {
              _id: notif?._id ? String(notif._id) : `venue-${reg._id}`,
              userId: targetUserId,
              title: notif?.title || `Venue Assigned: ${reg.allocatedVenue}`,
              message: personalizedLeaderMsg,
              type: 'event',
              link: '/dashboard/my-registrations',
              read: false,
              createdAt: notif?.createdAt || now.toISOString(),
            });
            sentNotifications += 1;
          }
        } catch {
          // non-blocking notification error
        }
      }

      // 2. Email leader + any unique team member emails via Nodemailer
      const recipientList = [];
      if (leaderEmail) {
        recipientList.push({ email: leaderEmail, name: leaderName });
      }
      const seenEmails = new Set(recipientList.map((r) => r.email.toLowerCase()));
      for (const member of reg.teamMembers || []) {
        if (member && typeof member === 'object' && member.email) {
          const mEmail = String(member.email).trim();
          if (mEmail && !seenEmails.has(mEmail.toLowerCase())) {
            seenEmails.add(mEmail.toLowerCase());
            recipientList.push({ email: mEmail, name: member.name || 'Team Member' });
          }
        }
      }

      for (const recipient of recipientList) {
        try {
          const bodyText = renderVenueDraftMessage({
            template: messageTemplate,
            registration: reg,
            event,
            recipientName: recipient.name,
          });
          const delivery = await sendEmail({
            to: recipient.email,
            subject: renderVenueDraftMessage({
              template: emailSubject,
              registration: reg,
              event,
              recipientName: recipient.name,
            }),
            text: bodyText,
            html: bodyText.replace(/\n/g, '<br/>'),
          });
          lastProvider = delivery.provider || lastProvider;
          if (delivery.delivered) {
            sentEmails += 1;
          } else {
            simulatedEmails += 1;
          }
        } catch {
          failedEmails += 1;
        }
      }

      reg.venueMessageSentAt = now;
      if (typeof reg.save === 'function') {
        await reg.save();
      }
    }

    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'venue-details-sent',
      eventId: String(event._id),
    });

    res.json({
      success: true,
      message: `Sent venue details to ${registrations.length} registration(s) (${sentNotifications} notifications, ${sentEmails} live emails, ${simulatedEmails} console/dev emails).`,
      data: {
        targetedRegistrations: registrations.length,
        sentNotifications,
        sentEmails,
        simulatedEmails,
        failedEmails,
        provider: lastProvider,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Cancel Registration ──────────────────────────────────────────────────────
exports.cancelRegistration = async (req, res, next) => {
  try {
    const registration = await Registration.findById(req.params.id);
    if (!registration) {
      return res.status(404).json({ success: false, message: 'Registration not found' });
    }

    const isOwner = registration.userId.toString() === req.user._id.toString();
    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this registration' });
    }

    const event = await Event.findById(registration.eventId);
    if (event && event.registrationFee) {
      event.revenue = Math.max(0, (event.revenue || 0) - event.registrationFee);
      await event.save();
    }

    await registration.deleteOne();
    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'deleted',
      registrationId: String(req.params.id),
    });
    emitToUser(registration.userId, 'registrations:updated', {
      action: 'deleted',
      registrationId: String(req.params.id),
    });
    emitPublic('events:updated', { action: 'registration-sync', eventId: String(registration.eventId) });
    emitPublic('stats:updated', {});
    res.json({ success: true, message: 'Registration cancelled successfully' });
  } catch (error) {
    next(error);
  }
};

// ─── Check In Participant (Ticket ID or Roll No) ───────────────────────────────
exports.checkIn = async (req, res, next) => {
  try {
    const rawTicket = String(req.body.ticketId || '').trim();
    const rawRoll = String(req.body.rollNo || '').trim();
    const eventId = req.body.eventId;

    if (!rawTicket && !rawRoll) {
      return res.status(400).json({ success: false, message: 'Ticket ID or Roll No is required' });
    }

    let query;
    if (rawTicket && !rawRoll) {
      // Allow single input box where user may enter either Ticket ID or Roll No
      const escaped = rawTicket.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const ciRegex = new RegExp(`^${escaped}$`, 'i');
      query = {
        ...(eventId ? { eventId } : {}),
        $or: [{ ticketId: ciRegex }, { rollNo: ciRegex }],
      };
    } else if (rawRoll) {
      const escaped = rawRoll.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query = {
        ...(eventId ? { eventId } : {}),
        rollNo: new RegExp(`^${escaped}$`, 'i'),
      };
    }

    const registration = await Registration.findOne(query).populate('eventId');
    if (!registration) {
      return res.status(404).json({ success: false, message: 'No matching registration found for that Ticket ID or Roll No' });
    }

    if (registration.status === 'rejected') {
      return res.status(400).json({ success: false, message: 'Cannot check in a rejected registration' });
    }

    if (registration.checkedIn && registration.status === 'attended') {
      return res.status(400).json({ success: false, message: `${registration.name} is already marked Present` });
    }

    registration.checkedIn = true;
    registration.status = 'attended';
    registration.attendanceMarkedAt = new Date();
    await registration.save();

    emitToRoles(['admin', 'superadmin', 'member'], 'registrations:updated', {
      action: 'checked-in',
      registrationId: String(registration._id),
    });
    if (registration.userId) {
      emitToUser(registration.userId, 'registrations:updated', {
        action: 'checked-in',
        registrationId: String(registration._id),
      });
    }

    res.json({ success: true, message: `${registration.name} marked Present`, data: registration });
  } catch (error) {
    next(error);
  }
};

// ─── Submit Feedback ──────────────────────────────────────────────────────────
exports.submitFeedback = async (req, res, next) => {
  try {
    const { rating, comment } = req.body;
    const numRating = Number(rating);

    if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }

    const registration = await Registration.findById(req.params.id);
    if (!registration) {
      return res.status(404).json({ success: false, message: 'Registration not found' });
    }

    if (registration.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to submit feedback for this registration' });
    }

    registration.feedback = { rating: numRating, comment: comment || '' };
    await registration.save();

    res.json({ success: true, message: 'Feedback submitted successfully', data: registration });
  } catch (error) {
    next(error);
  }
};
