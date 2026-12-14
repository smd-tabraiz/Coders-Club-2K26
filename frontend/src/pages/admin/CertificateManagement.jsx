import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  HiAcademicCap,
  HiMagnifyingGlass,
  HiPlus,
  HiPencilSquare,
  HiTrash,
  HiArchiveBoxArrowDown,
  HiPaperAirplane,
  HiArrowDownTray,
  HiCheckCircle,
  HiExclamationTriangle,
  HiDocumentText,
} from 'react-icons/hi2';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { getAllUsers } from '../../api/user.service';
import { getAllEvents } from '../../api/event.service';
import {
  getAllCertificates,
  getEventCertificateAttendees,
  downloadCertificateMappingTemplate,
  downloadCertificateFile,
  bulkPrepareCertificates,
  sendCertificateBatch,
  downloadRenamedCertificatesZip,
  createCertificate,
  updateCertificate,
  deleteCertificate,
} from '../../api/services';

const statusBadgeVariant = (status) => {
  if (status === 'sent') return 'success';
  if (status === 'simulated') return 'primary';
  if (status === 'failed') return 'warning';
  return 'secondary';
};

const CertificateManagement = () => {
  const [activeTab, setActiveTab] = useState('bulk'); // 'bulk' | 'ledger'
  const [certificates, setCertificates] = useState([]);
  const [users, setUsers] = useState([]);
  const [eventsList, setEventsList] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Bulk ZIP + Excel Workflow state
  const [selectedEventId, setSelectedEventId] = useState('');
  const [attendeesInfo, setAttendeesInfo] = useState(null);
  const [loadingAttendees, setLoadingAttendees] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const [bulkTitle, setBulkTitle] = useState('Certificate of Participation');
  const [zipFile, setZipFile] = useState(null);
  const [excelFile, setExcelFile] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState('');
  const [preparedJob, setPreparedJob] = useState(null);

  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState(
    'Hi {{name}},\n\nCongratulations on attending {{event}}! Please find your {{title}} attached.\n\nRegards,\nCoders Club GPREC'
  );
  const [sendingBatchNum, setSendingBatchNum] = useState(null);
  const [sendingAll, setSendingAll] = useState(false);
  const [batchNotice, setBatchNotice] = useState('');
  const [downloadingRenamed, setDownloadingRenamed] = useState(false);

  const zipInputRef = useRef(null);
  const excelInputRef = useRef(null);

  // Single certificate modal state
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [editingCert, setEditingCert] = useState(null);
  const [certForm, setCertForm] = useState({ userId: '', eventId: '', title: '' });
  const [singleCertFile, setSingleCertFile] = useState(null);
  const [savingCert, setSavingCert] = useState(false);
  const singleCertInputRef = useRef(null);

  const loadData = useCallback(async () => {
    try {
      const [certsRes, usersRes, eventsRes] = await Promise.allSettled([
        getAllCertificates(),
        getAllUsers({ limit: 100 }),
        getAllEvents(),
      ]);
      if (certsRes.status === 'fulfilled') {
        setCertificates(certsRes.value.data.data || []);
        setError('');
      } else {
        setError(certsRes.reason?.response?.data?.message || 'Failed to load certificates');
      }
      if (usersRes.status === 'fulfilled') setUsers(usersRes.value.data.data || []);
      if (eventsRes.status === 'fulfilled') {
        const list = eventsRes.value.data.data || [];
        setEventsList(list);
        setSelectedEventId((prev) => prev || list[0]?._id || '');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  useEffect(() => {
    if (!selectedEventId) return undefined;
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingAttendees(true);
      try {
        const res = await getEventCertificateAttendees(selectedEventId);
        if (active) setAttendeesInfo(res.data?.data || null);
      } catch {
        if (active) setAttendeesInfo(null);
      } finally {
        if (active) setLoadingAttendees(false);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedEventId]);

  useSocketEvent('certificates:updated', loadData);
  useSocketEvent('events:updated', loadData);
  useSocketEvent('bulk-certificates:progress', (progress) => {
    if (!progress?.bulkJobId) return;
    setPreparedJob((prev) => {
      if (!prev || prev.bulkJobId !== progress.bulkJobId) return prev;
      const resultMap = new Map(
        (progress.results || []).map((r) => [String(r._id), r.deliveryStatus])
      );
      return {
        ...prev,
        batches: (prev.batches || []).map((b) =>
          b.batchNumber === progress.batchNumber
            ? {
                ...b,
                items: b.items.map((item) => ({
                  ...item,
                  deliveryStatus: resultMap.get(String(item._id)) || item.deliveryStatus,
                })),
              }
            : b
        ),
      };
    });
  });

  const handleDownloadTemplate = async () => {
    if (!selectedEventId) return;
    setDownloadingTemplate(true);
    try {
      await downloadCertificateMappingTemplate(selectedEventId);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download mapping Excel sheet');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handlePrepareBulk = async (e) => {
    e.preventDefault();
    setPrepareError('');
    setBatchNotice('');

    if (!selectedEventId) {
      setPrepareError('Please select an event.');
      return;
    }
    if (!zipFile) {
      setPrepareError('Please attach the ZIP archive of numbered certificates (1..N).');
      return;
    }
    if (!excelFile) {
      setPrepareError('Please attach the Excel (.xlsx) or CSV mapping sheet.');
      return;
    }

    setPreparing(true);
    try {
      const fd = new FormData();
      fd.append('eventId', selectedEventId);
      fd.append('title', bulkTitle.trim() || 'Certificate of Participation');
      fd.append('zip', zipFile);
      fd.append('excel', excelFile);

      const res = await bulkPrepareCertificates(fd);
      const job = res.data?.data;
      setPreparedJob(job);
      setEmailSubject(`Your ${bulkTitle.trim() || 'Certificate of Participation'} — ${job?.event?.name || ''}`);
      await loadData();
    } catch (err) {
      setPrepareError(err.response?.data?.message || 'Failed to process ZIP and Excel sheet.');
    } finally {
      setPreparing(false);
    }
  };

  const handleSendSingleBatch = async (batchNumber) => {
    if (!preparedJob?.bulkJobId) return;
    setSendingBatchNum(batchNumber);
    setBatchNotice('');
    try {
      const res = await sendCertificateBatch(preparedJob.bulkJobId, {
        batchNumber,
        subject: emailSubject.trim(),
        messageTemplate: emailBody,
      });
      const summary = res.data?.data;
      if (summary) {
        const resultMap = new Map(
          (summary.results || []).map((r) => [String(r._id), r.deliveryStatus])
        );
        setPreparedJob((prev) =>
          prev
            ? {
                ...prev,
                batches: (prev.batches || []).map((b) =>
                  b.batchNumber === batchNumber
                    ? {
                        ...b,
                        items: b.items.map((item) => ({
                          ...item,
                          deliveryStatus: resultMap.get(String(item._id)) || item.deliveryStatus,
                        })),
                      }
                    : b
                ),
              }
            : prev
        );
        const modeLabel =
          summary.provider === 'console'
            ? 'Simulated in dev mode (configure SMTP_HOST or RESEND_API_KEY in backend/.env for live email delivery)'
            : `Sent via ${summary.provider}`;
        setBatchNotice(
          `Batch ${batchNumber} complete (${summary.batchSize} emails): ${summary.sentCount} delivered, ${summary.simulatedCount} simulated, ${summary.failedCount} failed — ${modeLabel}.`
        );
      }
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || `Failed to send Batch ${batchNumber}`);
    } finally {
      setSendingBatchNum(null);
    }
  };

  const handleSendAllBatches = async () => {
    if (!preparedJob?.batches?.length) return;
    setSendingAll(true);
    try {
      for (const batch of preparedJob.batches) {
        const hasPending = batch.items.some((i) => i.deliveryStatus === 'pending' || i.deliveryStatus === 'failed');
        if (!hasPending) continue;
        await handleSendSingleBatch(batch.batchNumber);
      }
    } finally {
      setSendingAll(false);
    }
  };

  const handleDownloadRenamedZip = async () => {
    if (!preparedJob?.bulkJobId) return;
    setDownloadingRenamed(true);
    try {
      await downloadRenamedCertificatesZip(preparedJob.bulkJobId);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download renamed ZIP archive');
    } finally {
      setDownloadingRenamed(false);
    }
  };

  const filteredCerts = certificates.filter((c) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      c.title?.toLowerCase().includes(q) ||
      c.fileName?.toLowerCase().includes(q) ||
      c.recipientName?.toLowerCase().includes(q) ||
      c.recipientEmail?.toLowerCase().includes(q) ||
      c.userId?.name?.toLowerCase().includes(q) ||
      c.userId?.rollNo?.toLowerCase().includes(q) ||
      c.eventId?.name?.toLowerCase().includes(q)
    );
  });

  const openModal = (cert = null) => {
    setSingleCertFile(null);
    if (cert) {
      setEditingCert(cert);
      setCertForm({
        userId: cert.userId?._id || cert.userId || '',
        eventId: cert.eventId?._id || cert.eventId || '',
        title: cert.title || '',
      });
    } else {
      setEditingCert(null);
      setCertForm({
        userId: users.find((u) => !u.isSuperAdminLocked)?._id || '',
        eventId: eventsList[0]?._id || '',
        title: '',
      });
    }
    setIsCertModalOpen(true);
  };

  const handleSaveCert = async (e) => {
    e.preventDefault();
    if (!editingCert && !singleCertFile) {
      alert('Please choose a certificate file to upload (.pdf, .png, .jpg).');
      return;
    }
    setSavingCert(true);
    try {
      const fd = new FormData();
      fd.append('title', certForm.title.trim());
      if (certForm.eventId) fd.append('eventId', certForm.eventId);
      if (singleCertFile) fd.append('file', singleCertFile);

      if (editingCert) {
        await updateCertificate(editingCert._id, fd);
      } else {
        fd.append('userId', certForm.userId);
        await createCertificate(fd);
      }
      setIsCertModalOpen(false);
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save certificate');
    } finally {
      setSavingCert(false);
    }
  };

  const handleDeleteCert = async (id) => {
    if (!window.confirm('Revoke and delete this certificate?')) return;
    try {
      await deleteCertificate(id);
      setCertificates((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete certificate');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
            <HiAcademicCap className="text-primary" /> Certificates
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Bulk distribute numbered certificates from a ZIP file using an Excel name/email mapping sheet in batches of 50.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => openModal(null)} className="self-start sm:self-auto">
          <HiPlus className="w-5 h-5 mr-1.5" /> Add Single Certificate
        </Button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap gap-3 border-b border-slate-200/20 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('bulk')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'bulk'
              ? 'bg-primary text-white shadow-md'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500'
          }`}
        >
          Bulk Send via ZIP &amp; Excel (Batches of 50)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'ledger'
              ? 'bg-primary text-white shadow-md'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500'
          }`}
        >
          Issued Certificates ({certificates.length})
        </button>
      </div>

      {/* TAB 1: BULK ZIP + EXCEL + BATCHES OF 50 */}
      {activeTab === 'bulk' && (
        <div className="space-y-6">
          <Card className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/10 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-800 dark:text-white">
                  1. Select Event &amp; Download Attended Mapping Sheet
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Download the Excel sheet numbered 1–N matching attended participants, or upload your own mapping Excel sheet.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={downloadingTemplate}
                disabled={!selectedEventId}
                onClick={handleDownloadTemplate}
              >
                <HiArrowDownTray className="w-4 h-4 mr-1.5" />
                Download Attended Excel (.xlsx)
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Target Event</label>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {eventsList.map((ev) => (
                    <option key={ev._id} value={ev._id}>
                      {ev.name} ({new Date(ev.date).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400">Attended Participants</p>
                  <p className="text-xl font-black text-primary">
                    {loadingAttendees ? '...' : attendeesInfo?.attendedCount ?? 0}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-bold uppercase text-slate-400">Suggested File Order</p>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {attendeesInfo?.attendedCount > 0
                      ? `1 to ${attendeesInfo.attendedCount} (${attendeesInfo.totalBatches} batch${attendeesInfo.totalBatches === 1 ? '' : 'es'} of 50)`
                      : 'No attended marked yet'}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-slate-800 dark:text-white">
                2. Attach Certificates ZIP (1–N) &amp; Excel Mapping Sheet
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ZIP files named <code className="text-primary font-mono">1.pdf, 2.pdf, ..., N.pdf</code> (or PNG/JPG) are automatically matched to your Excel <code className="text-primary font-mono">FileNo / Name / Email</code> columns and renamed to each participant&apos;s name.
              </p>
            </div>

            {prepareError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                {prepareError}
              </div>
            )}

            <form onSubmit={handlePrepareBulk} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Default Certificate Title</label>
                <input
                  type="text"
                  value={bulkTitle}
                  onChange={(e) => setBulkTitle(e.target.value)}
                  placeholder="Certificate of Participation"
                  className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
                  required
                />
              </div>

              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => zipInputRef.current?.click()}
                  className="p-5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary/60 bg-slate-50/60 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                >
                  <HiArchiveBoxArrowDown className="w-8 h-8 text-primary" />
                  <span className="text-sm font-bold text-slate-700 dark:text-white">
                    {zipFile ? zipFile.name : 'Choose Certificates ZIP (.zip)'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {zipFile ? `${(zipFile.size / 1024 / 1024).toFixed(2)} MB selected` : 'Files named 1.pdf, 2.pdf, ... up to 50MB'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="p-5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary/60 bg-slate-50/60 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                >
                  <HiDocumentText className="w-8 h-8 text-emerald-500" />
                  <span className="text-sm font-bold text-slate-700 dark:text-white">
                    {excelFile ? excelFile.name : 'Choose Mapping Excel (.xlsx / .csv)'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Columns: FileNo (or FileName), Name, Email
                  </span>
                </button>
              </div>

              <Button type="submit" variant="primary" loading={preparing} className="w-full py-3">
                Map ZIP Files, Rewrite with Participant Names &amp; Create Batches of 50
              </Button>
            </form>
          </Card>

          {/* Step 3: Batch Send Controls */}
          {preparedJob && (
            <Card className="space-y-6 border border-primary/20">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/10 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-800 dark:text-white">
                    3. Review Renamed Certificates &amp; Send in Batches of 50
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Matched <strong>{preparedJob.matchedCount}</strong> file(s) from <strong>{preparedJob.zipFileCount}</strong> ZIP entries · Divided into{' '}
                    <strong>{preparedJob.totalBatches}</strong> batch(es) (50 per send).
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={downloadingRenamed}
                    onClick={handleDownloadRenamedZip}
                  >
                    <HiArrowDownTray className="w-4 h-4 mr-1.5" />
                    Download Renamed ZIP
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={sendingAll}
                    onClick={handleSendAllBatches}
                  >
                    <HiPaperAirplane className="w-4 h-4 mr-1.5" />
                    Send All Batches (50 per send)
                  </Button>
                </div>
              </div>

              {preparedJob.unmatchedRows?.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <HiExclamationTriangle className="w-4 h-4" /> {preparedJob.unmatchedRows.length} Excel row(s) skipped:
                  </p>
                  <ul className="text-[11px] text-amber-700 dark:text-amber-300 list-disc pl-5 space-y-0.5">
                    {preparedJob.unmatchedRows.slice(0, 6).map((u, i) => (
                      <li key={i}>
                        Row {u.rowNumber} ({u.fileKey || '—'} · {u.name || '—'}): {u.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {batchNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
                  <HiCheckCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{batchNotice}</span>
                </div>
              )}

              {/* Email Subject & Body Template */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200/40 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Email Subject</label>
                  <input
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Email Body (<code className="text-[11px] text-primary">{'{{name}}'}</code>, <code className="text-[11px] text-primary">{'{{event}}'}</code>)
                  </label>
                  <textarea
                    rows={2}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* Batches of 50 Cards */}
              <div className="space-y-5">
                {(preparedJob.batches || []).map((batch) => {
                  const sentInBatch = batch.items.filter(
                    (i) => i.deliveryStatus === 'sent' || i.deliveryStatus === 'simulated'
                  ).length;
                  const isSendingThis = sendingBatchNum === batch.batchNumber;

                  return (
                    <div
                      key={batch.batchNumber}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                    >
                      <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                          <Badge variant="primary">Batch {batch.batchNumber}</Badge>
                          <span className="text-sm font-bold text-slate-800 dark:text-white">
                            Participants {batch.range} ({batch.count} recipients)
                          </span>
                          <span className="text-xs text-slate-500">
                            {sentInBatch}/{batch.count} processed
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          loading={isSendingThis}
                          disabled={sendingAll}
                          onClick={() => handleSendSingleBatch(batch.batchNumber)}
                        >
                          <HiPaperAirplane className="w-4 h-4 mr-1.5" />
                          Send Batch {batch.batchNumber} ({batch.count})
                        </Button>
                      </div>

                      <div className="overflow-x-auto max-h-72 overflow-y-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-white dark:bg-slate-950 border-b border-slate-200/20 sticky top-0">
                            <tr>
                              <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase">Original File</th>
                              <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase">Renamed File</th>
                              <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase">Recipient Name</th>
                              <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase">Email</th>
                              <th className="px-4 py-2.5 text-center font-bold text-slate-400 uppercase">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/10">
                            {batch.items.map((item) => (
                              <tr key={item._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/30">
                                <td className="px-4 py-2.5 font-mono text-slate-500">{item.originalFileName}</td>
                                <td className="px-4 py-2.5 font-mono font-bold text-primary">{item.fileName}</td>
                                <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-white">
                                  <p>{item.recipientName}</p>
                                  <div className="flex flex-wrap gap-1 mt-0.5">
                                    {item.hasLoginMatch && (
                                      <span className="text-[10px] text-emerald-500 font-semibold">Login linked</span>
                                    )}
                                    {item.hasLeaderCopy && (
                                      <span className="text-[10px] text-primary font-semibold">
                                        {item.teamName ? `Team ${item.teamName} Leader linked` : 'Team Leader linked'}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-2.5 text-slate-500">{item.recipientEmail}</td>
                                <td className="px-4 py-2.5 text-center">
                                  <Badge variant={statusBadgeVariant(item.deliveryStatus)}>
                                    {item.deliveryStatus}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: ISSUED CERTIFICATES LEDGER */}
      {activeTab === 'ledger' && (
        <div className="space-y-5">
          <div className="relative max-w-sm">
            <input
              type="text"
              placeholder="Search certificate, filename, student, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full py-2.5 pl-11 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
            <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          </div>

          <Card className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                    <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase">Certificate / File</th>
                    <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase">Recipient</th>
                    <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Event</th>
                    <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase hidden sm:table-cell">Delivery</th>
                    <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/10">
                  {filteredCerts.map((cert, idx) => (
                    <motion.tr
                      key={cert._id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.02 }}
                      className="hover:bg-slate-50 dark:hover:bg-slate-900/30"
                    >
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-800 dark:text-white">{cert.title}</p>
                        {cert.fileName && (
                          <p className="text-[11px] text-primary font-mono">{cert.fileName}</p>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            downloadCertificateFile(cert._id, cert.fileName || `${cert.title}.pdf`)
                          }
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-primary hover:underline mt-0.5 cursor-pointer"
                        >
                          <HiArrowDownTray className="w-3.5 h-3.5" /> Download File
                        </button>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          {cert.recipientName || cert.userId?.name || 'Participant'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {cert.recipientEmail || cert.userId?.email || cert.userId?.rollNo || ''}
                        </p>
                        {cert.teamName && (
                          <p className="text-[10px] text-emerald-500 font-semibold mt-0.5">
                            Team: {cert.teamName} (leader login linked)
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-500 hidden md:table-cell">
                        <p>{cert.eventId?.name || 'General Achievement'}</p>
                        <p className="text-[10px] text-slate-400">
                          {cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString() : '—'}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-center hidden sm:table-cell">
                        <Badge variant={statusBadgeVariant(cert.deliveryStatus)}>
                          {cert.deliveryStatus || 'issued'}
                        </Badge>
                        {cert.batchNumber && cert.bulkJobId && (
                          <p className="text-[10px] text-slate-400 mt-0.5">Batch {cert.batchNumber}</p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openModal(cert)}
                            className="p-2 rounded-lg text-primary hover:bg-primary/10 cursor-pointer"
                            title="Edit Certificate"
                          >
                            <HiPencilSquare className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCert(cert._id)}
                            className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title="Revoke Certificate"
                          >
                            <HiTrash className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                  {filteredCerts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-14 text-center text-slate-400">
                        <HiAcademicCap className="w-12 h-12 mx-auto mb-3 opacity-30" />
                        <p className="font-semibold">No certificates issued yet</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Single Certificate Modal */}
      <Modal
        isOpen={isCertModalOpen}
        onClose={() => setIsCertModalOpen(false)}
        title={editingCert ? 'Edit Certificate' : 'Issue Single Certificate'}
      >
        <form onSubmit={handleSaveCert} className="space-y-4">
          {!editingCert && (
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Recipient</label>
              <select
                value={certForm.userId}
                onChange={(e) => setCertForm((p) => ({ ...p, userId: e.target.value }))}
                className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                required
              >
                <option value="">Select user...</option>
                {users
                  .filter((u) => !u.isSuperAdminLocked)
                  .map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({u.rollNo} · {u.role})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Associated Event (Optional)</label>
            <select
              value={certForm.eventId}
              onChange={(e) => setCertForm((p) => ({ ...p, eventId: e.target.value }))}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
            >
              <option value="">General Achievement</option>
              {eventsList.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Certificate Title</label>
            <input
              type="text"
              value={certForm.title}
              onChange={(e) => setCertForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. 1st Prize — GPREC Code Sprint"
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              required
            />
          </div>

          <input
            ref={singleCertInputRef}
            type="file"
            accept=".pdf,application/pdf,image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => setSingleCertFile(e.target.files?.[0] || null)}
            className="hidden"
          />

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              {editingCert ? 'Replace Certificate File (Optional)' : 'Upload Certificate File (.pdf, .png, .jpg)'}
            </label>
            <button
              type="button"
              onClick={() => singleCertInputRef.current?.click()}
              className="w-full p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary/60 bg-slate-50/70 dark:bg-slate-900/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-colors"
            >
              <HiArchiveBoxArrowDown className="w-6 h-6 text-primary" />
              <span className="text-xs font-bold text-slate-700 dark:text-white">
                {singleCertFile
                  ? singleCertFile.name
                  : editingCert?.fileName
                  ? `Current: ${editingCert.fileName} (click to replace)`
                  : 'Click to upload certificate file'}
              </span>
              <span className="text-[10px] text-slate-400">
                Automatically pushed to recipient&apos;s login (and Team Leader&apos;s login for team events)
              </span>
            </button>
          </div>

          <Button type="submit" variant="primary" loading={savingCert} className="w-full py-3">
            {editingCert ? 'Save Certificate' : 'Upload & Issue to Login'}
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default CertificateManagement;
