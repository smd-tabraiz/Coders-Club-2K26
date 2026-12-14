const Event = require('../models/Event');
const Registration = require('../models/Registration');
const { uploadToCloudinary } = require('../utils/cloudinary');
const { normalizeEventConfig } = require('../utils/eventConstraints');
const { broadcastEventRelease } = require('../utils/notificationHub');
const { emitPublic } = require('../utils/socketHub');
const {
  syncEventParticipantsFromSheet,
  createParticipantsWorkbookBuffer,
} = require('../utils/eventExcelSync');

const parseJsonFields = (body) => {
  const parsed = { ...body };
  const jsonFields = [
    'coordinators',
    'rules',
    'sponsors',
    'resources',
    'posters',
    'teamConfig',
    'teamConstraints',
    'studentFields',
  ];

  for (const field of jsonFields) {
    if (typeof body[field] === 'string') {
      try {
        parsed[field] = JSON.parse(body[field]);
      } catch {
        const err = new Error(`Invalid JSON format for field '${field}'`);
        err.statusCode = 400;
        throw err;
      }
    }
  }

  return parsed;
};

const extractUploadedMedia = async (req) => {
  const bannerFile = req.files?.banner?.[0] || req.file;
  const posterFiles = req.files?.posters || [];

  const bannerUrl = bannerFile
    ? await uploadToCloudinary(bannerFile.buffer, 'banners', bannerFile.mimetype)
    : undefined;

  const uploadedPosters = posterFiles.length
    ? await Promise.all(
        posterFiles.map((f) => uploadToCloudinary(f.buffer, 'posters', f.mimetype))
      )
    : [];

  return { bannerUrl, uploadedPosters };
};

const toCalendarDateKey = (value, useUtc = false) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const year = useUtc ? d.getUTCFullYear() : d.getFullYear();
  const month = String((useUtc ? d.getUTCMonth() : d.getMonth()) + 1).padStart(2, '0');
  const day = String(useUtc ? d.getUTCDate() : d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const isPastEventDate = (dateValue) => {
  if (!dateValue) return false;
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return false;
  const isUtcMidnight =
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0;
  const eventDayKey = toCalendarDateKey(d, isUtcMidnight);
  const todayKey = toCalendarDateKey(new Date(), false);
  return Boolean(eventDayKey && todayKey && eventDayKey < todayKey);
};

exports.getEvents = async (req, res, next) => {
  try {
    const { category, status } = req.query;
    const filter = {};
    if (category) filter.category = category;
    if (status && status !== 'completed') filter.status = status;

    const [events, regCounts] = await Promise.all([
      Event.find(filter).populate('createdBy', 'name').sort('-date').lean(),
      Registration.aggregate([
        { $match: { status: { $ne: 'rejected' } } },
        { $group: { _id: '$eventId', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(regCounts.map((item) => [item._id.toString(), item.count]));
    let syncedEvents = events.map((ev) => {
      const effectiveStatus =
        ev.status && ev.status !== 'completed' && isPastEventDate(ev.date)
          ? 'completed'
          : ev.status;
      return {
        ...ev,
        ...(effectiveStatus !== undefined ? { status: effectiveStatus } : {}),
        registrations: countMap.get(ev._id.toString()) || 0,
      };
    });

    if (status) {
      syncedEvents = syncedEvents.filter((ev) => ev.status === status);
    }

    res.json({ success: true, count: syncedEvents.length, data: syncedEvents });
  } catch (error) {
    next(error);
  }
};

exports.getEventById = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id).populate('createdBy', 'name email');
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.json({ success: true, data: event });
  } catch (error) {
    next(error);
  }
};

exports.createEvent = async (req, res, next) => {
  try {
    const { bannerUrl, uploadedPosters } = await extractUploadedMedia(req);

    const eventData = normalizeEventConfig(parseJsonFields(req.body));
    eventData.createdBy = req.user._id || req.user.id;

    if (bannerUrl) {
      eventData.banner = bannerUrl;
    }

    const existingPosters = Array.isArray(eventData.posters) ? eventData.posters : [];
    if (uploadedPosters.length > 0 || eventData.posters !== undefined) {
      eventData.posters = [...existingPosters, ...uploadedPosters];
    }

    const event = await Event.create(eventData);

    let excelSync = null;
    const excelFile = req.files?.participantsExcel?.[0];
    if (excelFile) {
      excelSync = await syncEventParticipantsFromSheet({
        event,
        buffer: excelFile.buffer,
        originalName: excelFile.originalname,
      });
      event.participantsExcelMeta = {
        fileName: excelSync.fileName,
        syncedAt: new Date(),
        syncedCount: excelSync.syncedCount,
      };
      if (typeof event.save === 'function') {
        await event.save();
      }
      emitPublic('registrations:updated', { action: 'excel-synced', eventId: String(event._id) });
    }

    let notifiedUsers = 0;
    try {
      const broadcastResult = await broadcastEventRelease(event);
      notifiedUsers = broadcastResult.count || 0;
    } catch (notifyErr) {
      if (process.env.NODE_ENV !== 'test') {
        console.error('Event release notification broadcast failed:', notifyErr);
      }
    }

    res.status(201).json({ success: true, data: event, notifiedUsers, excelSync });
    emitPublic('events:updated', { action: 'created', eventId: String(event._id) });
    emitPublic('stats:updated', {});
  } catch (error) {
    next(error);
  }
};

exports.updateEvent = async (req, res, next) => {
  try {
    let event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const { bannerUrl, uploadedPosters } = await extractUploadedMedia(req);

    const updateData = normalizeEventConfig(parseJsonFields(req.body), event);
    if (bannerUrl) {
      updateData.banner = bannerUrl;
    }

    if (uploadedPosters.length > 0 || updateData.posters !== undefined) {
      const keptPosters = Array.isArray(updateData.posters)
        ? updateData.posters
        : event.posters || [];
      updateData.posters = [...keptPosters, ...uploadedPosters];
    }

    // Prevent changing ownership or tampering with computed revenue directly
    delete updateData.createdBy;
    delete updateData.revenue;

    event = await Event.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    let excelSync = null;
    const excelFile = req.files?.participantsExcel?.[0];
    if (excelFile) {
      excelSync = await syncEventParticipantsFromSheet({
        event,
        buffer: excelFile.buffer,
        originalName: excelFile.originalname,
      });
      event.participantsExcelMeta = {
        fileName: excelSync.fileName,
        syncedAt: new Date(),
        syncedCount: excelSync.syncedCount,
      };
      if (typeof event.save === 'function') {
        await event.save();
      }
      emitPublic('registrations:updated', { action: 'excel-synced', eventId: String(event._id) });
    }

    emitPublic('events:updated', { action: 'updated', eventId: String(event._id) });
    res.json({ success: true, data: event, excelSync });
  } catch (error) {
    next(error);
  }
};

exports.deleteEvent = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    await event.deleteOne();
    emitPublic('events:updated', { action: 'deleted', eventId: String(req.params.id) });
    emitPublic('stats:updated', {});
    res.json({ success: true, message: 'Event deleted' });
  } catch (error) {
    next(error);
  }
};

exports.getEventAnalytics = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const [registrationsCount, checkedInCount] = await Promise.all([
      Registration.countDocuments({ eventId: event._id, status: { $ne: 'rejected' } }),
      Registration.countDocuments({ eventId: event._id, checkedIn: true }),
    ]);

    const attendanceRate =
      registrationsCount > 0 ? Math.round((checkedInCount / registrationsCount) * 100) : 0;

    res.json({
      success: true,
      data: {
        eventId: event._id,
        registrationsCount,
        checkedInCount,
        revenue: event.revenue || 0,
        attendanceRate,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.downloadParticipantsTemplate = async (req, res, next) => {
  try {
    const buffer = await createParticipantsWorkbookBuffer([]);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="event-participants-template.xlsx"'
    );
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
};

exports.downloadEventParticipantsExcel = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const registrations = await Registration.find({
      eventId: event._id,
      status: { $ne: 'rejected' },
    })
      .populate('userId', 'name email rollNo department year')
      .sort({ createdAt: 1 });

    const buffer = await createParticipantsWorkbookBuffer(registrations);
    const slug = (event.name || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${slug}-participants.xlsx"`
    );
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
};

exports.syncEventParticipantsExcel = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const excelFile = req.file || req.files?.participantsExcel?.[0];
    if (!excelFile) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a valid Excel (.xlsx/.xls) or CSV (.csv) participants sheet',
      });
    }

    const excelSync = await syncEventParticipantsFromSheet({
      event,
      buffer: excelFile.buffer,
      originalName: excelFile.originalname,
    });

    event.participantsExcelMeta = {
      fileName: excelSync.fileName,
      syncedAt: new Date(),
      syncedCount: excelSync.syncedCount,
    };
    if (typeof event.save === 'function') {
      await event.save();
    }

    emitPublic('registrations:updated', { action: 'excel-synced', eventId: String(event._id) });
    emitPublic('events:updated', { action: 'updated', eventId: String(event._id) });
    emitPublic('stats:updated', {});

    res.json({
      success: true,
      message: `Synchronized ${excelSync.syncedCount} participant(s) (${excelSync.createdCount} added, ${excelSync.updatedCount} updated)`,
      data: excelSync,
    });
  } catch (error) {
    next(error);
  }
};
