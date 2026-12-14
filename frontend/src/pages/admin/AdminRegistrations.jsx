import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  HiClipboardDocumentList,
  HiMagnifyingGlass,
  HiArrowDownTray,
  HiEye,
  HiTrash,
  HiArrowPath,
  HiDocumentText,
} from 'react-icons/hi2';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import RegistrationDetailsModal from '../../components/ui/RegistrationDetailsModal';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  getAllRegistrations,
  updateRegistrationStatus,
  cancelRegistration,
  downloadRegistrationsCsv,
} from '../../api/registration.service';
import {
  getAllEvents,
  downloadEventParticipantsExcel,
  downloadParticipantsTemplate,
  syncEventParticipantsExcel,
} from '../../api/event.service';

const normalizeStatus = (status) => {
  if (!status || status === 'pending' || status === 'approved') return 'registered';
  return status;
};

const AdminRegistrations = () => {
  const { can } = useAuth();
  const canEdit = can?.editContent;
  const [registrations, setRegistrations] = useState([]);
  const [eventsList, setEventsList] = useState([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterEvent, setFilterEvent] = useState('all');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedReg, setSelectedReg] = useState(null);
  const [error, setError] = useState('');
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [syncEventId, setSyncEventId] = useState('');
  const [syncExcelFile, setSyncExcelFile] = useState(null);
  const [syncingExcel, setSyncingExcel] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [regsRes, eventsRes] = await Promise.all([
        getAllRegistrations({ limit: 100 }),
        getAllEvents(),
      ]);
      setRegistrations((regsRes.data.data || []).filter((r) => r.status !== 'rejected'));
      setEventsList(eventsRes.data.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load registrations');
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

  useSocketEvent('registrations:updated', loadData);
  useSocketEvent('events:updated', loadData);

  const filtered = registrations.filter((r) => {
    const studentName = r.name || r.student || r.userId?.name || '';
    const studentRoll = r.rollNo || r.userId?.rollNo || '';
    const regEventId = r.eventId?._id || r.eventId || '';
    const q = search.toLowerCase();
    const normalized = normalizeStatus(r.status);

    const memberMatch = (r.teamMembers || []).some((m) =>
      typeof m === 'string'
        ? m.toLowerCase().includes(q)
        : (m?.name || '').toLowerCase().includes(q) || (m?.rollNo || '').toLowerCase().includes(q)
    );

    const matchSearch =
      studentName.toLowerCase().includes(q) ||
      studentRoll.toLowerCase().includes(q) ||
      (r.teamName || '').toLowerCase().includes(q) ||
      (r.ticketId || '').toLowerCase().includes(q) ||
      memberMatch;

    const matchStatus = filterStatus === 'all' || normalized === filterStatus;
    const matchEvent = filterEvent === 'all' || regEventId === filterEvent;
    return matchSearch && matchStatus && matchEvent;
  });

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await updateRegistrationStatus(id, nextStatus);
      setRegistrations((prev) =>
        prev.map((r) => (r._id === id ? { ...r, status: nextStatus } : r))
      );
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update registration status');
    }
  };

  const handleRemoveRegistration = async (id) => {
    if (!window.confirm('Remove this registration? This will free up the slot.')) return;
    try {
      await cancelRegistration(id);
      setRegistrations((prev) => prev.filter((r) => r._id !== id));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove registration');
    }
  };

  const handleDownloadCsv = async () => {
    setExporting(true);
    try {
      await downloadRegistrationsCsv(
        {
          event: filterEvent !== 'all' ? filterEvent : undefined,
          status: filterStatus !== 'all' ? filterStatus : undefined,
          search: search.trim() || undefined,
        },
        'coders-club-registrations.csv'
      );
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to export registrations CSV');
    } finally {
      setExporting(false);
    }
  };

  const counts = {
    total: filtered.length,
    registered: filtered.filter((r) => normalizeStatus(r.status) === 'registered').length,
    attended: filtered.filter((r) => normalizeStatus(r.status) === 'attended').length,
    teams: filtered.filter(
      (r) => Boolean(r.teamName) || (Array.isArray(r.teamMembers) && r.teamMembers.length > 0)
    ).length,
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
            <HiClipboardDocumentList className="text-primary" /> Registrations
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            View officially registered students &amp; teams, update attendance, and download CSV across {eventsList.length} events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {canEdit && eventsList.length > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSyncEventId(filterEvent !== 'all' ? filterEvent : eventsList[0]?._id || '');
                setSyncExcelFile(null);
                setSyncMessage('');
                setIsSyncOpen(true);
              }}
            >
              <HiArrowPath className="w-4 h-4 mr-1.5" />
              Sync Excel
            </Button>
          )}
          {filterEvent !== 'all' && (
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadEventParticipantsExcel(filterEvent)}
            >
              <HiDocumentText className="w-4 h-4 mr-1.5" />
              Export Excel (.xlsx)
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            loading={exporting}
            onClick={handleDownloadCsv}
          >
            <HiArrowDownTray className="w-4 h-4 mr-1.5" />
            Download CSV
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 font-semibold">
          {error}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Registrations', value: counts.total, color: 'text-slate-700 dark:text-white' },
          { label: 'Officially Registered', value: counts.registered, color: 'text-emerald-500' },
          { label: 'Attended', value: counts.attended, color: 'text-primary' },
          { label: 'Team Entries', value: counts.teams, color: 'text-amber-500' },
        ].map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="text-center py-4">
              <p className={`text-3xl font-black ${s.color}`}>{s.value}</p>
              <p className="text-xs text-slate-500 font-semibold mt-1">{s.label}</p>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search by name, team, roll no, or ticket..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full py-2.5 pl-11 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
          <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Status</option>
          <option value="registered">Registered</option>
          <option value="attended">Attended</option>
          <option value="absent">Absent</option>
        </select>
        <select
          value={filterEvent}
          onChange={(e) => setFilterEvent(e.target.value)}
          className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Events ({eventsList.length})</option>
          {eventsList.map((ev) => (
            <option key={ev._id} value={ev._id}>
              {ev.name} ({ev.registrations ?? 0})
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase">Student / Team</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden sm:table-cell">Roll No</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Event</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden lg:table-cell">Dept / Year</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Status</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {filtered.map((r, idx) => {
                const yearVal = r.year || r.userId?.year;
                const deptVal = r.branch || r.userId?.department;
                const teamCount = 1 + (Array.isArray(r.teamMembers) ? r.teamMembers.length : 0);
                const isTeam = Boolean(r.teamName) || teamCount > 1;
                const displayStatus = normalizeStatus(r.status);
                return (
                  <motion.tr
                    key={r._id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    className="hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors"
                  >
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800 dark:text-white">{r.name || r.userId?.name}</p>
                      <p className="text-[10px] text-slate-500">{r.email || r.userId?.email}</p>
                      {isTeam && (
                        <div className="mt-1">
                          <Badge variant="primary">
                            {r.teamName || 'Team'} · {teamCount} members
                          </Badge>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-slate-500 text-xs hidden sm:table-cell font-mono">{r.rollNo || r.userId?.rollNo}</td>
                    <td className="px-5 py-4 text-slate-600 dark:text-slate-300 hidden md:table-cell text-xs">
                      <p>{r.eventId?.name || r.eventId?.title || r.event}</p>
                      {r.ticketId && <p className="text-[10px] text-slate-400 font-mono">{r.ticketId}</p>}
                    </td>
                    <td className="px-5 py-4 hidden lg:table-cell">
                      <Badge variant="secondary">
                        {deptVal}{yearVal ? ` · Y${yearVal}` : ''}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-center">
                      {canEdit ? (
                        <select
                          value={displayStatus}
                          onChange={(e) => handleStatusChange(r._id, e.target.value)}
                          className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 outline-none capitalize cursor-pointer"
                        >
                          <option value="registered">registered</option>
                          <option value="attended">attended</option>
                          <option value="absent">absent</option>
                        </select>
                      ) : (
                        <Badge variant={displayStatus === 'absent' ? 'warning' : 'success'}>
                          {displayStatus}
                        </Badge>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedReg(r)}
                          className="p-2 rounded-lg hover:bg-slate-200/40 dark:hover:bg-slate-800 text-slate-500 transition-colors cursor-pointer"
                          title="Inspect Student & Team Details"
                        >
                          <HiEye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRegistration(r._id)}
                            className="p-2 rounded-lg hover:bg-rose-500/10 text-rose-500 transition-colors cursor-pointer"
                            title="Remove Registration"
                          >
                            <HiTrash className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
          {loading ? (
            <div className="py-16 text-center text-slate-400">Loading registrations...</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              <HiClipboardDocumentList className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-semibold">No registrations found</p>
            </div>
          ) : null}
        </div>
      </Card>

      <RegistrationDetailsModal
        registration={selectedReg}
        onClose={() => setSelectedReg(null)}
      />

      <Modal
        isOpen={isSyncOpen}
        onClose={() => setIsSyncOpen(false)}
        title="Synchronize Participants Excel Sheet"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!syncEventId || !syncExcelFile) return;
            setSyncingExcel(true);
            setSyncMessage('');
            try {
              const fd = new FormData();
              fd.append('participantsExcel', syncExcelFile);
              const res = await syncEventParticipantsExcel(syncEventId, fd);
              setSyncMessage(res.data?.message || 'Participants synchronized.');
              await loadData();
              setSyncExcelFile(null);
            } catch (err) {
              alert(err.response?.data?.message || 'Failed to synchronize Excel sheet');
            } finally {
              setSyncingExcel(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Target Event</label>
            <select
              value={syncEventId}
              onChange={(e) => setSyncEventId(e.target.value)}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              required
            >
              {eventsList.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">Need the live Excel format?</span>
            <button
              type="button"
              onClick={() =>
                syncEventId
                  ? downloadEventParticipantsExcel(syncEventId)
                  : downloadParticipantsTemplate()
              }
              className="text-primary font-bold hover:underline cursor-pointer"
            >
              Download Event Excel (.xlsx)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Upload Participants Sheet (.xlsx, .xls, .csv)
            </label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => setSyncExcelFile(e.target.files?.[0] || null)}
              className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs"
              required
            />
          </div>

          {syncMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              {syncMessage}
            </div>
          )}

          <Button type="submit" variant="primary" loading={syncingExcel} className="w-full py-3">
            Synchronize Participants Live
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default AdminRegistrations;
