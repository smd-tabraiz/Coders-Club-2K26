const path = require('path');
const JSZip = require('jszip');
const ExcelJS = require('exceljs');

const BATCH_SIZE = 50;

const MIME_BY_EXT = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const getMimeFromFileName = (fileName = '') => {
  const ext = path.extname(String(fileName)).toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
};

const sanitizePersonFileStem = (name = '') => {
  const cleaned = String(name)
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Participant';
};

const buildUniqueRenamedFileName = (personName, originalFileName, usedLowerNames) => {
  const ext = path.extname(String(originalFileName || '')) || '.pdf';
  const base = sanitizePersonFileStem(personName);
  let candidate = `${base}${ext}`;
  let counter = 2;
  while (usedLowerNames.has(candidate.toLowerCase())) {
    candidate = `${base} (${counter})${ext}`;
    counter += 1;
  }
  usedLowerNames.add(candidate.toLowerCase());
  return candidate;
};

const normalizeHeaderKey = (header = '') =>
  String(header)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const extractCellText = (rawValue) => {
  if (rawValue === null || rawValue === undefined) return '';
  if (typeof rawValue === 'object') {
    if (Array.isArray(rawValue.richText)) {
      return rawValue.richText.map((part) => part?.text || '').join('').trim();
    }
    if (typeof rawValue.text === 'string') {
      return rawValue.text.trim();
    }
    if (rawValue.result !== undefined && rawValue.result !== null) {
      return String(rawValue.result).trim();
    }
    if (rawValue instanceof Date) {
      return rawValue.toISOString();
    }
  }
  return String(rawValue).trim();
};

const parseCsvRows = (csvText) => {
  const cleanText = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
};

const FILE_KEY_HEADERS = new Set([
  'filename',
  'file',
  'fileno',
  'filenumber',
  'fileid',
  'certificateno',
  'certificatefile',
  'certificate',
  'certno',
  'slno',
  'sno',
  'serialno',
  'serial',
  'no',
  'number',
  'index',
]);

const NAME_HEADERS = new Set([
  'name',
  'username',
  'fullname',
  'participantname',
  'studentname',
  'recipientname',
  'participant',
  'student',
  'recipient',
]);

const EMAIL_HEADERS = new Set([
  'email',
  'emailid',
  'emailaddress',
  'mail',
  'recipientemail',
  'useremail',
]);

const TITLE_HEADERS = new Set(['title', 'certificatetitle', 'award']);

const mapTabularRows = (rawRows) => {
  if (!Array.isArray(rawRows) || rawRows.length < 2) {
    return [];
  }

  const headers = rawRows[0].map((h) => normalizeHeaderKey(h));
  const fileIdx = headers.findIndex((h) => FILE_KEY_HEADERS.has(h));
  const nameIdx = headers.findIndex((h) => NAME_HEADERS.has(h));
  const emailIdx = headers.findIndex((h) => EMAIL_HEADERS.has(h));
  const titleIdx = headers.findIndex((h) => TITLE_HEADERS.has(h));

  if (fileIdx === -1 || nameIdx === -1 || emailIdx === -1) {
    const err = new Error(
      'Excel/CSV must include FileName (or FileNo/SlNo), Name, and Email columns'
    );
    err.statusCode = 400;
    throw err;
  }

  const mapped = [];
  for (let i = 1; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (!row || row.every((cell) => !String(cell || '').trim())) continue;
    const fileKey = String(row[fileIdx] || '').trim();
    const name = String(row[nameIdx] || '').trim();
    const email = String(row[emailIdx] || '').trim().toLowerCase();
    const title = titleIdx !== -1 ? String(row[titleIdx] || '').trim() : '';

    if (!fileKey && !name && !email) continue;
    mapped.push({
      rowNumber: i + 1,
      fileKey,
      name,
      email,
      title,
    });
  }
  return mapped;
};

const parseSheetToRawRows = async (buffer, originalName = '') => {
  const ext = path.extname(String(originalName)).toLowerCase();
  const looksLikeZip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;

  if (ext === '.csv' || !looksLikeZip) {
    return parseCsvRows(buffer.toString('utf8'));
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const rawRows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cells[colNumber - 1] = extractCellText(cell.value);
    });
    rawRows.push(cells.map((c) => c ?? ''));
  });

  return rawRows;
};

const parseMappingSheet = async (buffer, originalName = '') => {
  const rawRows = await parseSheetToRawRows(buffer, originalName);
  return mapTabularRows(rawRows);
};

const extractZipEntries = async (zipBuffer) => {
  const zip = await JSZip.loadAsync(zipBuffer);
  const entries = [];

  const paths = Object.keys(zip.files);
  for (const zipPath of paths) {
    const entry = zip.files[zipPath];
    if (entry.dir) continue;
    if (zipPath.startsWith('__MACOSX/') || path.basename(zipPath).startsWith('.')) continue;

    const baseName = path.basename(zipPath);
    const stem = path.basename(zipPath, path.extname(baseName));
    const buffer = await entry.async('nodebuffer');

    entries.push({
      zipPath,
      fileName: baseName,
      stem,
      mimeType: getMimeFromFileName(baseName),
      buffer,
    });
  }

  return entries;
};

const buildZipLookup = (entries = []) => {
  const byExactName = new Map();
  const byStem = new Map();
  const byNumeric = new Map();

  for (const entry of entries) {
    const lowerName = entry.fileName.toLowerCase();
    const lowerStem = entry.stem.toLowerCase();
    if (!byExactName.has(lowerName)) byExactName.set(lowerName, entry);
    if (!byStem.has(lowerStem)) byStem.set(lowerStem, entry);

    const numMatch = lowerStem.match(/^0*(\d+)$/);
    if (numMatch && !byNumeric.has(numMatch[1])) {
      byNumeric.set(numMatch[1], entry);
    }
  }

  return (rawFileKey) => {
    const cleaned = String(rawFileKey || '').trim().toLowerCase();
    if (!cleaned) return null;
    if (byExactName.has(cleaned)) return byExactName.get(cleaned);
    const baseCleaned = path.basename(cleaned);
    if (byExactName.has(baseCleaned)) return byExactName.get(baseCleaned);
    const stemCleaned = path.basename(cleaned, path.extname(cleaned));
    if (byStem.has(stemCleaned)) return byStem.get(stemCleaned);
    const numMatch = stemCleaned.match(/^0*(\d+)$/);
    if (numMatch && byNumeric.has(numMatch[1])) return byNumeric.get(numMatch[1]);
    return null;
  };
};

const createAttendedMappingWorkbook = async (event, attendees = []) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Certificates Mapping');

  sheet.columns = [
    { header: 'FileNo', key: 'fileNo', width: 12 },
    { header: 'Name', key: 'name', width: 28 },
    { header: 'Email', key: 'email', width: 34 },
    { header: 'RollNo', key: 'rollNo', width: 16 },
    { header: 'TicketId', key: 'ticketId', width: 22 },
  ];

  sheet.getRow(1).font = { bold: true };

  attendees.forEach((p, idx) => {
    sheet.addRow({
      fileNo: String(idx + 1),
      name: p.name || '',
      email: p.email || '',
      rollNo: p.rollNo || '',
      ticketId: p.ticketId || '',
    });
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
};

const createRenamedArchiveBuffer = async (certs = [], decodeCertBuffer) => {
  const zip = new JSZip();
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Renamed Mapping');

  sheet.columns = [
    { header: 'OriginalFile', key: 'originalFile', width: 18 },
    { header: 'RenamedFile', key: 'renamedFile', width: 32 },
    { header: 'Name', key: 'name', width: 28 },
    { header: 'Email', key: 'email', width: 34 },
    { header: 'Batch', key: 'batch', width: 10 },
    { header: 'Status', key: 'status', width: 14 },
  ];
  sheet.getRow(1).font = { bold: true };

  for (const cert of certs) {
    const fileBuf = await decodeCertBuffer(cert.url);
    const targetName = cert.fileName || `${sanitizePersonFileStem(cert.recipientName)}.pdf`;
    if (fileBuf) {
      zip.file(targetName, fileBuf);
    }
    sheet.addRow({
      originalFile: cert.originalFileName || '',
      renamedFile: targetName,
      name: cert.recipientName || '',
      email: cert.recipientEmail || '',
      batch: cert.batchNumber || 1,
      status: cert.deliveryStatus || 'pending',
    });
  }

  const xlsxBuf = Buffer.from(await workbook.xlsx.writeBuffer());
  zip.file('Mapping_Renamed.xlsx', xlsxBuf);

  return zip.generateAsync({ type: 'nodebuffer' });
};

const extractBufferFromUrl = async (url = '') => {
  if (!url) return null;
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',');
    if (commaIdx === -1) return null;
    const meta = url.slice(5, commaIdx);
    const body = url.slice(commaIdx + 1);
    const mimeType = meta.split(';')[0] || 'application/octet-stream';
    const isBase64 = meta.includes(';base64');
    const buffer = Buffer.from(body, isBase64 ? 'base64' : 'utf8');
    return { buffer, mimeType };
  }

  if (url.startsWith('http://') || url.startsWith('https://')) {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    const mimeType = res.headers.get('content-type') || 'application/octet-stream';
    return { buffer: Buffer.from(arrayBuffer), mimeType };
  }

  return null;
};

module.exports = {
  BATCH_SIZE,
  getMimeFromFileName,
  sanitizePersonFileStem,
  buildUniqueRenamedFileName,
  normalizeHeaderKey,
  extractCellText,
  parseCsvRows,
  parseSheetToRawRows,
  parseMappingSheet,
  extractZipEntries,
  buildZipLookup,
  createAttendedMappingWorkbook,
  createRenamedArchiveBuffer,
  extractBufferFromUrl,
};
