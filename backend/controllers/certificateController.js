const crypto = require('crypto');
const path = require('path');
const Certificate = require('../models/Certificate');
const Registration = require('../models/Registration');
const Event = require('../models/Event');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { uploadToCloudinary } = require('../utils/cloudinary');
const sendEmail = require('../utils/sendEmail');
const { emitToUser, emitToRoles, emitPublic } = require('../utils/socketHub');
const {
  BATCH_SIZE,
  getMimeFromFileName,
  sanitizePersonFileStem,
  buildUniqueRenamedFileName,
  parseMappingSheet,
  extractZipEntries,
  buildZipLookup,
  createAttendedMappingWorkbook,
  createRenamedArchiveBuffer,
  extractBufferFromUrl,
} = require('../utils/bulkCertificates');

const extractAttendedParticipants = (registrations = []) => {
  const rows = [];
  for (const reg of registrations) {
    rows.push({
      registrationId: String(reg._id),
      userId: reg.userId?._id ? String(reg.userId._id) : reg.userId ? String(reg.userId) : null,
      name: reg.name || reg.userId?.name || '',
      email: reg.email || reg.userId?.email || '',
      rollNo: reg.rollNo || reg.userId?.rollNo || '',
      branch: reg.branch || reg.userId?.department || '',
      year: reg.year ?? reg.userId?.year ?? '',
      ticketId: reg.ticketId || '',
      teamName: reg.teamName || '',
    });

    const members = Array.isArray(reg.teamMembers) ? reg.teamMembers : [];
    members.forEach((m) => {
      if (m && typeof m === 'object' && (m.name || m.email)) {
        rows.push({
          registrationId: String(reg._id),
          userId: null,
          name: m.name || '',
          email: m.email || '',
          rollNo: m.rollNo || '',
          branch: m.branch || '',
          year: m.year ?? '',
          ticketId: reg.ticketId || '',
          teamName: reg.teamName || '',
        });
      }
    });
  }
  return rows;
};

const buildTeamLookupForEvent = async (eventId) => {
  const emailToTeam = new Map();
  const userIdToTeam = new Map();
  if (!eventId) return { emailToTeam, userIdToTeam };

  const regs = await Registration.find({ eventId }).populate('userId', 'name email rollNo');
  for (const reg of regs) {
    const leaderUid = reg.userId?._id ? String(reg.userId._id) : reg.userId ? String(reg.userId) : null;
    if (!leaderUid) continue;
    const members = Array.isArray(reg.teamMembers) ? reg.teamMembers : [];
    const isTeam = Boolean(reg.teamName) || members.length > 0;
    const teamInfo = {
      leaderUserId: isTeam ? leaderUid : null,
      teamName: reg.teamName || '',
    };

    userIdToTeam.set(leaderUid, teamInfo);
    const leaderEmail = String(reg.email || reg.userId?.email || '').trim().toLowerCase();
    if (leaderEmail) emailToTeam.set(leaderEmail, teamInfo);

    for (const member of members) {
      if (member && typeof member === 'object' && member.email) {
        emailToTeam.set(String(member.email).trim().toLowerCase(), {
          leaderUserId: leaderUid,
          teamName: reg.teamName || '',
        });
      }
    }
  }
  return { emailToTeam, userIdToTeam };
};

const notifyRecipientAndLeader = async ({ cert, eventName, attachmentName }) => {
  const notifiedIds = new Set();

  if (cert.userId) {
    const uid = String(cert.userId);
    notifiedIds.add(uid);
    await Notification.create({
      userId: cert.userId,
      title: `Certificate Ready: ${cert.title}`,
      message: `Your certificate (${attachmentName}) for ${eventName} is now available to download in your login.`,
      type: 'certificate',
      link: '/dashboard/profile',
    });
    emitToUser(uid, 'certificates:updated', { action: 'issued', id: String(cert._id) });
  }

  if (cert.leaderUserId && !notifiedIds.has(String(cert.leaderUserId))) {
    const leaderId = String(cert.leaderUserId);
    await Notification.create({
      userId: cert.leaderUserId,
      title: `Team Certificate Ready: ${cert.recipientName || 'Member'}`,
      message: `Team member ${cert.recipientName || 'participant'}'s certificate (${attachmentName}) for ${eventName} is ready to download in your login.`,
      type: 'certificate',
      link: '/dashboard/profile',
    });
    emitToUser(leaderId, 'certificates:updated', { action: 'issued', id: String(cert._id) });
  }
};

exports.getUserCertificates = async (req, res, next) => {
  try {
    const currentUserId = req.user._id || req.user.id;
    const certificates = await Certificate.find({
      deliveryStatus: { $nin: ['pending', 'failed'] },
      $or: [{ userId: currentUserId }, { leaderUserId: currentUserId }],
    })
      .populate('eventId', 'name date category')
      .populate('userId', 'name email rollNo')
      .sort('-issuedAt');

    const enriched = certificates.map((doc) => {
      const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
      const ownerId = obj.userId?._id ? String(obj.userId._id) : obj.userId ? String(obj.userId) : '';
      const leaderId = obj.leaderUserId ? String(obj.leaderUserId) : '';
      const selfId = String(currentUserId);
      return {
        ...obj,
        isOwnCertificate: ownerId === selfId,
        isTeamMemberCopy: leaderId === selfId && ownerId !== selfId,
      };
    });

    res.json({ success: true, data: enriched });
  } catch (error) {
    next(error);
  }
};

exports.getAllCertificates = async (req, res, next) => {
  try {
    const certificates = await Certificate.find({})
      .populate('userId', 'name email rollNo department')
      .populate('leaderUserId', 'name email rollNo')
      .populate('eventId', 'name date category')
      .sort('-issuedAt');
    res.json({ success: true, data: certificates });
  } catch (error) {
    next(error);
  }
};

exports.downloadCertificateFile = async (req, res, next) => {
  try {
    const cert = await Certificate.findById(req.params.id);
    if (!cert) {
      return res.status(404).json({ success: false, message: 'Certificate not found' });
    }

    const currentUserId = String(req.user._id || req.user.id);
    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    const isOwner = cert.userId && String(cert.userId) === currentUserId;
    const isLeader = cert.leaderUserId && String(cert.leaderUserId) === currentUserId;

    if (!isAdmin && !isOwner && !isLeader) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to download this certificate',
      });
    }

    const extracted = await extractBufferFromUrl(cert.url);
    if (!extracted || !extracted.buffer) {
      return res.status(404).json({ success: false, message: 'Certificate file could not be loaded' });
    }

    const fallbackExt = extracted.mimeType === 'application/pdf' ? '.pdf' : '.png';
    const rawName = cert.fileName || `${sanitizePersonFileStem(cert.recipientName || cert.title)}${fallbackExt}`;
    const safeDownloadName = rawName.replace(/["\r\n]/g, '');

    res.setHeader('Content-Type', extracted.mimeType || getMimeFromFileName(safeDownloadName));
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.status(200).send(extracted.buffer);
  } catch (error) {
    next(error);
  }
};

exports.getEventAttendeesForCertificates = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const registrations = await Registration.find({
      eventId: event._id,
      $or: [{ status: 'attended' }, { checkedIn: true }],
    })
      .populate('userId', 'name email rollNo department year')
      .sort({ createdAt: 1 });

    const attendees = extractAttendedParticipants(registrations);
    const totalBatches = Math.ceil(attendees.length / BATCH_SIZE);

    res.json({
      success: true,
      data: {
        event: { _id: event._id, name: event.name, date: event.date },
        attendedCount: attendees.length,
        batchSize: BATCH_SIZE,
        totalBatches,
        attendees,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.downloadAttendedMappingTemplate = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const registrations = await Registration.find({
      eventId: event._id,
      $or: [{ status: 'attended' }, { checkedIn: true }],
    })
      .populate('userId', 'name email rollNo department year')
      .sort({ createdAt: 1 });

    const attendees = extractAttendedParticipants(registrations);
    const buffer = await createAttendedMappingWorkbook(event, attendees);
    const slug = (event.name || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${slug}-attended-mapping.xlsx"`
    );
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
};

exports.bulkPrepareCertificates = async (req, res, next) => {
  try {
    const { eventId, title } = req.body;
    const certTitle = String(title || 'Certificate of Participation').trim() || 'Certificate of Participation';

    if (!eventId) {
      return res.status(400).json({ success: false, message: 'Event is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const zipFile = req.files?.zip?.[0];
    const excelFile = req.files?.excel?.[0];

    if (!zipFile || !excelFile) {
      return res.status(400).json({
        success: false,
        message: 'Both Certificates ZIP file (.zip) and Mapping Excel/CSV sheet (.xlsx/.csv) are required',
      });
    }

    const [zipEntries, sheetRows, teamLookup] = await Promise.all([
      extractZipEntries(zipFile.buffer),
      parseMappingSheet(excelFile.buffer, excelFile.originalname),
      buildTeamLookupForEvent(event._id),
    ]);

    if (zipEntries.length === 0) {
      return res.status(400).json({ success: false, message: 'The uploaded ZIP archive contains no files' });
    }
    if (sheetRows.length === 0) {
      return res.status(400).json({ success: false, message: 'The uploaded Excel sheet has no data rows' });
    }

    const findZipEntry = buildZipLookup(zipEntries);
    const emailList = [...new Set(sheetRows.map((r) => r.email).filter(Boolean))];
    const matchingUsers = emailList.length
      ? await User.find({ email: { $in: emailList } }).select('_id email name')
      : [];
    const userByEmail = new Map(matchingUsers.map((u) => [String(u.email).toLowerCase(), u]));

    const bulkJobId = crypto.randomUUID();
    const usedLowerNames = new Set();
    const unmatchedRows = [];
    const preparedDocs = [];

    for (const row of sheetRows) {
      const entry = findZipEntry(row.fileKey);
      if (!entry || !row.name || !row.email) {
        unmatchedRows.push({
          rowNumber: row.rowNumber,
          fileKey: row.fileKey,
          name: row.name,
          email: row.email,
          reason: !entry
            ? `File "${row.fileKey}" not found inside ZIP`
            : !row.name
            ? 'Missing Name'
            : 'Missing Email',
        });
        continue;
      }

      const idx = preparedDocs.length;
      const batchNumber = Math.floor(idx / BATCH_SIZE) + 1;
      const renamedFileName = buildUniqueRenamedFileName(row.name, entry.fileName, usedLowerNames);
      const uploadedUrl = await uploadToCloudinary(entry.buffer, `certificates/${bulkJobId}`, entry.mimeType);

      const lowerEmail = row.email.toLowerCase();
      const matchedUser = userByEmail.get(lowerEmail) || null;
      const teamInfo =
        teamLookup.emailToTeam.get(lowerEmail) ||
        (matchedUser ? teamLookup.userIdToTeam.get(String(matchedUser._id)) : null) ||
        null;

      const created = await Certificate.create({
        userId: matchedUser ? matchedUser._id : null,
        leaderUserId: teamInfo?.leaderUserId || null,
        teamName: teamInfo?.teamName || '',
        eventId: event._id,
        title: row.title || certTitle,
        url: uploadedUrl,
        originalFileName: entry.fileName,
        fileName: renamedFileName,
        recipientName: row.name,
        recipientEmail: row.email,
        bulkJobId,
        batchNumber,
        deliveryStatus: 'pending',
      });

      preparedDocs.push(created);
    }

    if (preparedDocs.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No ZIP files could be matched to valid Name + Email rows in the Excel sheet',
        unmatchedRows,
      });
    }

    const attendedRegs = await Registration.find({
      eventId: event._id,
      $or: [{ status: 'attended' }, { checkedIn: true }],
    }).populate('userId', 'name email rollNo');

    const totalBatches = Math.ceil(preparedDocs.length / BATCH_SIZE);
    const batchMap = new Map();
    for (const doc of preparedDocs) {
      if (!batchMap.has(doc.batchNumber)) batchMap.set(doc.batchNumber, []);
      batchMap.get(doc.batchNumber).push(doc);
    }

    const batches = [...batchMap.entries()].map(([batchNumber, items]) => {
      const startIdx = (batchNumber - 1) * BATCH_SIZE + 1;
      const endIdx = startIdx + items.length - 1;
      return {
        batchNumber,
        range: `${startIdx}-${endIdx}`,
        count: items.length,
        items: items.map((c) => ({
          _id: c._id,
          originalFileName: c.originalFileName,
          fileName: c.fileName,
          recipientName: c.recipientName,
          recipientEmail: c.recipientEmail,
          teamName: c.teamName || '',
          hasLoginMatch: Boolean(c.userId),
          hasLeaderCopy: Boolean(c.leaderUserId),
          title: c.title,
          batchNumber: c.batchNumber,
          deliveryStatus: c.deliveryStatus,
        })),
      };
    });

    const attendeesCount = extractAttendedParticipants(attendedRegs).length;

    emitToRoles(['admin', 'superadmin'], 'certificates:updated', {
      action: 'bulk-prepared',
      bulkJobId,
      count: preparedDocs.length,
    });
    emitPublic('stats:updated', {});

    res.status(201).json({
      success: true,
      data: {
        bulkJobId,
        event: { _id: event._id, name: event.name },
        attendedCount: attendeesCount,
        zipFileCount: zipEntries.length,
        excelRowCount: sheetRows.length,
        matchedCount: preparedDocs.length,
        unmatchedRows,
        batchSize: BATCH_SIZE,
        totalBatches,
        batches,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.sendCertificateBatch = async (req, res, next) => {
  try {
    const { bulkJobId } = req.params;
    const requestedBatch = Math.max(1, parseInt(req.body.batchNumber, 10) || 1);

    const certs = await Certificate.find({
      bulkJobId,
      batchNumber: requestedBatch,
    })
      .populate('eventId', 'name date')
      .sort({ createdAt: 1 })
      .limit(BATCH_SIZE);

    if (!certs || certs.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No certificates found for Batch ${requestedBatch} in this job`,
      });
    }

    const strictBatch = certs.slice(0, BATCH_SIZE);
    const firstEventName = strictBatch[0]?.eventId?.name || 'Coders Club Event';
    const customSubject = String(req.body.subject || '').trim();
    const customBody = String(req.body.messageTemplate || '').trim();

    let sentCount = 0;
    let simulatedCount = 0;
    let failedCount = 0;
    let lastProvider = 'console';
    const results = [];

    for (const cert of strictBatch) {
      try {
        const extracted = await extractBufferFromUrl(cert.url);
        if (!extracted || !extracted.buffer) {
          throw new Error('Could not decode certificate file attachment');
        }

        const recipientName = cert.recipientName || 'Participant';
        const attachmentName = cert.fileName || `${recipientName}.pdf`;
        const emailSubject = customSubject || `Your ${cert.title} — ${firstEventName}`;
        const emailText = customBody
          ? customBody
              .replace(/\{\{name\}\}/gi, recipientName)
              .replace(/\{\{event\}\}/gi, firstEventName)
              .replace(/\{\{title\}\}/gi, cert.title)
          : `Hi ${recipientName},\n\nThank you for attending ${firstEventName}! Please find your certificate (${attachmentName}) attached — it is also available in your dashboard login.\n\nRegards,\nCoders Club GPREC`;

        const delivery = await sendEmail({
          to: cert.recipientEmail,
          subject: emailSubject,
          text: emailText,
          html: emailText.replace(/\n/g, '<br/>'),
          attachments: [
            {
              filename: attachmentName,
              content: extracted.buffer,
              contentType: extracted.mimeType || getMimeFromFileName(attachmentName),
            },
          ],
        });

        lastProvider = delivery.provider || 'console';
        cert.deliveryStatus = delivery.delivered ? 'sent' : 'simulated';
        cert.sentAt = new Date();
        cert.deliveryError = '';
        await cert.save();

        if (delivery.delivered) {
          sentCount += 1;
        } else {
          simulatedCount += 1;
        }

        await notifyRecipientAndLeader({
          cert,
          eventName: firstEventName,
          attachmentName,
        });

        results.push({
          _id: cert._id,
          recipientName,
          recipientEmail: cert.recipientEmail,
          fileName: attachmentName,
          deliveryStatus: cert.deliveryStatus,
        });
      } catch (err) {
        failedCount += 1;
        cert.deliveryStatus = 'failed';
        cert.deliveryError = err.message || 'Send failed';
        await cert.save();
        results.push({
          _id: cert._id,
          recipientName: cert.recipientName,
          recipientEmail: cert.recipientEmail,
          fileName: cert.fileName,
          deliveryStatus: 'failed',
          error: cert.deliveryError,
        });
      }
    }

    const summary = {
      bulkJobId,
      batchNumber: requestedBatch,
      batchSize: strictBatch.length,
      sentCount,
      simulatedCount,
      failedCount,
      provider: lastProvider,
      results,
    };

    emitToRoles(['admin', 'superadmin'], 'bulk-certificates:progress', summary);
    emitToRoles(['admin', 'superadmin'], 'certificates:updated', {
      action: 'batch-sent',
      bulkJobId,
      batchNumber: requestedBatch,
    });

    res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

exports.downloadRenamedBatchZip = async (req, res, next) => {
  try {
    const { bulkJobId } = req.params;
    const certs = await Certificate.find({ bulkJobId }).sort({ createdAt: 1 });
    if (!certs || certs.length === 0) {
      return res.status(404).json({ success: false, message: 'Bulk certificate job not found' });
    }

    const zipBuffer = await createRenamedArchiveBuffer(certs, async (url) => {
      const resData = await extractBufferFromUrl(url);
      return resData?.buffer || null;
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="renamed-certificates-${bulkJobId.slice(0, 8)}.zip"`
    );
    res.status(200).send(zipBuffer);
  } catch (error) {
    next(error);
  }
};

exports.createCertificate = async (req, res, next) => {
  try {
    const { userId, eventId, title } = req.body;
    const cleanTitle = String(title || '').trim();
    if (!userId || !cleanTitle) {
      return res.status(400).json({
        success: false,
        message: 'Recipient and certificate title are required',
      });
    }

    let finalUrl = req.body.url ? String(req.body.url).trim() : '';
    let fileName = '';
    let originalFileName = '';

    const recipient = await User.findById(userId).select('_id name email');
    const recipientName = recipient?.name || String(req.body.recipientName || '').trim();
    const recipientEmail = String(recipient?.email || req.body.recipientEmail || '').trim().toLowerCase();

    if (req.file) {
      originalFileName = req.file.originalname || 'certificate.pdf';
      const ext = path.extname(originalFileName) || (req.file.mimetype === 'application/pdf' ? '.pdf' : '.png');
      fileName = `${sanitizePersonFileStem(recipientName || cleanTitle)}${ext}`;
      finalUrl = await uploadToCloudinary(req.file.buffer, 'certificates/single', req.file.mimetype);
    }

    if (!finalUrl) {
      return res.status(400).json({
        success: false,
        message: 'Please upload the certificate file',
      });
    }

    let leaderUserId = null;
    let teamName = '';
    let eventName = 'Coders Club Event';
    if (eventId) {
      const [evDoc, teamLookup] = await Promise.all([
        Event.findById(eventId).select('name'),
        buildTeamLookupForEvent(eventId),
      ]);
      if (evDoc?.name) eventName = evDoc.name;
      const teamInfo =
        (recipientEmail ? teamLookup.emailToTeam.get(recipientEmail) : null) ||
        teamLookup.userIdToTeam.get(String(userId)) ||
        null;
      if (teamInfo) {
        leaderUserId = teamInfo.leaderUserId || null;
        teamName = teamInfo.teamName || '';
      }
    }

    const cert = await Certificate.create({
      userId,
      leaderUserId,
      teamName,
      ...(eventId ? { eventId } : {}),
      title: cleanTitle,
      url: finalUrl,
      originalFileName,
      fileName: fileName || `${sanitizePersonFileStem(recipientName || cleanTitle)}.pdf`,
      recipientName,
      recipientEmail,
      deliveryStatus: 'issued',
    });

    if (recipientEmail) {
      try {
        const attachmentBuffer = req.file?.buffer
          ? req.file.buffer
          : (await extractBufferFromUrl(finalUrl))?.buffer;
        const emailText = `Hi ${recipientName || 'Participant'},\n\nCongratulations! Your certificate (${cert.fileName}) for ${eventName} has been issued and is also available in your Coders Club dashboard.\n\nRegards,\nCoders Club GPREC`;
        const delivery = await sendEmail({
          to: recipientEmail,
          subject: `Your ${cleanTitle} — ${eventName}`,
          text: emailText,
          html: emailText.replace(/\n/g, '<br/>'),
          attachments: attachmentBuffer
            ? [
                {
                  filename: cert.fileName,
                  content: attachmentBuffer,
                  contentType: req.file?.mimetype || getMimeFromFileName(cert.fileName),
                },
              ]
            : [],
        });
        if (delivery.delivered && typeof cert.save === 'function') {
          cert.deliveryStatus = 'sent';
          cert.sentAt = new Date();
          await cert.save();
        }
      } catch (emailErr) {
        if (process.env.NODE_ENV !== 'test') {
          console.error('Single certificate Nodemailer send failed:', emailErr.message);
        }
      }
    }

    await notifyRecipientAndLeader({
      cert,
      eventName,
      attachmentName: cert.fileName,
    });

    emitToRoles(['admin', 'superadmin'], 'certificates:updated', { action: 'created', id: String(cert._id) });
    emitPublic('stats:updated', {});

    res.status(201).json({ success: true, data: cert });
  } catch (error) {
    next(error);
  }
};

exports.updateCertificate = async (req, res, next) => {
  try {
    const cert = await Certificate.findById(req.params.id);
    if (!cert) {
      return res.status(404).json({ success: false, message: 'Certificate not found' });
    }

    if (req.body.title !== undefined) cert.title = String(req.body.title).trim();
    if (req.body.eventId !== undefined) cert.eventId = req.body.eventId || null;

    if (req.file) {
      const originalFileName = req.file.originalname || 'certificate.pdf';
      const ext = path.extname(originalFileName) || (req.file.mimetype === 'application/pdf' ? '.pdf' : '.png');
      cert.originalFileName = originalFileName;
      cert.fileName = `${sanitizePersonFileStem(cert.recipientName || cert.title)}${ext}`;
      cert.url = await uploadToCloudinary(req.file.buffer, 'certificates/single', req.file.mimetype);
    } else if (req.body.url !== undefined) {
      cert.url = String(req.body.url).trim();
    }

    await cert.save();

    if (cert.userId) {
      emitToUser(cert.userId, 'certificates:updated', { action: 'updated', id: String(cert._id) });
    }
    if (cert.leaderUserId && String(cert.leaderUserId) !== String(cert.userId)) {
      emitToUser(cert.leaderUserId, 'certificates:updated', { action: 'updated', id: String(cert._id) });
    }
    emitToRoles(['admin', 'superadmin'], 'certificates:updated', { action: 'updated', id: String(cert._id) });

    res.json({ success: true, data: cert });
  } catch (error) {
    next(error);
  }
};

exports.deleteCertificate = async (req, res, next) => {
  try {
    const cert = await Certificate.findById(req.params.id);
    if (!cert) {
      return res.status(404).json({ success: false, message: 'Certificate not found' });
    }

    const ownerId = cert.userId;
    const leaderId = cert.leaderUserId;
    await cert.deleteOne();

    if (ownerId) {
      emitToUser(ownerId, 'certificates:updated', { action: 'deleted', id: String(req.params.id) });
    }
    if (leaderId && String(leaderId) !== String(ownerId)) {
      emitToUser(leaderId, 'certificates:updated', { action: 'deleted', id: String(req.params.id) });
    }
    emitToRoles(['admin', 'superadmin'], 'certificates:updated', { action: 'deleted', id: String(req.params.id) });
    emitPublic('stats:updated', {});

    res.json({ success: true, message: 'Certificate removed' });
  } catch (error) {
    next(error);
  }
};
