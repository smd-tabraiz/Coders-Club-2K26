import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiClipboardDocumentList,
  HiMagnifyingGlass,
  HiArrowDownTray,
  HiEye,
  HiTrash,
  HiArrowPath,
  HiDocumentText,
  HiBuildingOffice2,
  HiCheckCircle,
  HiXCircle,
  HiQrCode,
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
  bulkUpdateAttendance,
  checkInParticipant,
  updateRegistrationVenue,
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
  const [filterVenue, setFilterVenue] = useState('all');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedReg, setSelectedReg] = useState(null);
  const [error, setError] = useState('');

  // Quick Attendance Check-In & Bulk Attendance State
  const [quickCheckInInput, setQuickCheckInInput] = useState('');
  const [quickCheckingIn, setQuickCheckingIn] = useState(false);
  const [attendanceNotice, setAttendanceNotice] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkSaving, setBulkSaving] = useState(false);

  // Excel Sync Modal
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [syncEventId, setSyncEventId] = useState('');
  const [syncExcelFile, setSyncExcelFile] = useState(null);
  const [syncingExcel, setSyncingExcel] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [regsRes, eventsRes] = await Promise.all([
        getAllRegistrations({ limit: 500 }),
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

  const availableVenues = useMemo(() => {
    const set = new Set();
    for (const r of registrations) {
      const regEventId = r.eventId?._id || r.eventId || '';
      if (filterEvent !== 'all' && regEventId !== filterEvent) continue;
      if (r.allocatedVenue) set.add(r.allocatedVenue);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [registrations, filterEvent]);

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
      (r.allocatedVenue || '').toLowerCase().includes(q) ||
      memberMatch;

    const matchStatus = filterStatus === 'all' || normalized === filterStatus;
    const matchEvent = filterEvent === 'all' || regEventId === filterEvent;
    const matchVenue =
      filterVenue === 'all'
        ? true
        : filterVenue === '__unassigned__'
        ? !r.allocatedVenue
        : r.allocatedVenue === filterVenue;

    return matchSearch && matchStatus && matchEvent && matchVenue;
  });

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await updateRegistrationStatus(id, nextStatus);
      setRegistrations((prev) =>
        prev.map((r) =>
          r._id === id
            ? { ...r, status: nextStatus, checkedIn: nextStatus === 'attended' }
            : r
        )
      );
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update registration status');
    }
  };

  const handleBulkAttendance = async (nextStatus) => {
    const targetIds = selectedIds.filter((id) => filtered.some((r) => r._id === id));
    if (targetIds.length === 0) return;

    setBulkSaving(true);
    setAttendanceNotice(null);
    try {
      const res = await bulkUpdateAttendance({
        registrationIds: targetIds,
        status: nextStatus,
      });
      setRegistrations((prev) =>
        prev.map((r) =>
          targetIds.includes(r._id)
            ? { ...r, status: nextStatus, checkedIn: nextStatus === 'attended' }
            : r
        )
      );
      setSelectedIds([]);
      setAttendanceNotice({
        type: 'success',
        text: res.data?.message || `Updated ${targetIds.length} registration(s) to ${nextStatus}.`,
      });
    } catch (err) {
      setAttendanceNotice({
        type: 'error',
        text: err.response?.data?.message || 'Bulk attendance update failed',
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const handleQuickCheckIn = async (e) => {
    e.preventDefault();
    const code = quickCheckInInput.trim();
    if (!code) return;

    setQuickCheckingIn(true);
    setAttendanceNotice(null);
    try {
      const res = await checkInParticipant({
        ticketId: code,
        ...(filterEvent !== 'all' ? { eventId: filterEvent } : {}),
      });
      const updated = res.data?.data;
      if (updated?._id) {
        setRegistrations((prev) =>
          prev.map((r) =>
            r._id === updated._id
              ? { ...r, status: 'attended', checkedIn: true }
              : r
          )
        );
      }
      setAttendanceNotice({
        type: 'success',
        text: res.data?.message || `Marked ${code} as Present!`,
      });
      setQuickCheckInInput('');
    } catch (err) {
      setAttendanceNotice({
        type: 'error',
        text: err.response?.data?.message || 'Check-in failed. Check Ticket ID or Roll No.',
      });
    } finally {
      setQuickCheckingIn(false);
    }
  };

  const handleInlineVenueEdit = async (reg) => {
    const nextVenue = window.prompt(
      `Assign venue for ${reg.name || reg.userId?.name}:`,
      reg.allocatedVenue || ''
    );
    if (nextVenue === null) return;
    try {
      const res = await updateRegistrationVenue(reg._id, {
        allocatedVenue: nextVenue.trim(),
        venueSeatLabel: reg.venueSeatLabel || '',
      });
      const updated = res.data?.data;
      if (updated) {
        setRegistrations((prev) =>
          prev.map((r) =>
            r._id === reg._id
              ? { ...r, allocatedVenue: updated.allocatedVenue }
              : r
          )
        );
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update venue');
    }
  };

  const handleRemoveRegistration = async (id) => {
    if (!window.confirm('Remove this registration? This will free up the slot.')) return;
    try {
      await cancelRegistration(id);
      setRegistrations((prev) => prev.filter((r) => r._id !== id));
      setSelectedIds((prev) => prev.filter((sid) => sid !== id));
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

  const filteredIds = filtered.map((r) => r._id);
  const allVisibleSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const counts = {
    total: filtered.length,
    registered: filtered.filter((r) => normalizeStatus(r.status) === 'registered').length,
    attended: filtered.filter((r) => normalizeStatus(r.status) === 'attended').length,
    absent: filtered.filter((r) => normalizeStatus(r.status) === 'absent').length,
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
            <HiClipboardDocumentList className="text-primary" /> Registrations &amp; Attendance
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Allocate custom venues, export printable venue sheets, send venue notices, and mark attendance in one click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {canEdit && eventsList.length > 0 && (
            <Link
              to="/dashboard/admin/venue-allocation"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-secondary text-white font-semibold text-sm shadow-lg shadow-secondary/20 hover:opacity-95 transition-all"
            >
              <HiBuildingOffice2 className="w-4 h-4" />
              Venue Allocation
            </Link>
          )}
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
          { label: 'Total Entries', value: counts.total, color: 'text-slate-700 dark:text-white' },
          { label: 'Registered (Pending)', value: counts.registered, color: 'text-primary' },
          { label: 'Present / Attended', value: counts.attended, color: 'text-emerald-500' },
          { label: 'Absent', value: counts.absent, color: 'text-amber-500' },
        ].map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="text-center py-4">
              <p className={`text-3xl font-black ${s.color}`}>{s.value}</p>
              <p className="text-xs text-slate-500 font-semibold mt-1">{s.label}</p>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Quick Attendance Check-In Bar */}
      {canEdit && (
        <Card className="p-4 border border-primary/20 bg-primary/[0.03] space-y-3">
          <form onSubmit={handleQuickCheckIn} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="flex items-center gap-2 text-xs font-bold text-primary shrink-0">
              <HiQrCode className="w-5 h-5" />
              <span>Quick Check-In:</span>
            </div>
            <input
              type="text"
              value={quickCheckInInput}
              onChange={(e) => setQuickCheckInInput(e.target.value)}
              placeholder="Scan Ticket ID (CC-GPREC-...) or type Roll No (e.g. 23911A0501) and press Enter"
              className="flex-1 py-2 px-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
            />
            <Button type="submit" variant="primary" size="sm" loading={quickCheckingIn}>
              <HiCheckCircle className="w-4 h-4 mr-1" />
              Mark Present
            </Button>
          </form>

          {attendanceNotice && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                attendanceNotice.type === 'success'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-500'
              }`}
            >
              {attendanceNotice.text}
            </div>
          )}
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px]">
          <input
            type="text"
            placeholder="Search name, team, roll no, ticket, or venue..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full py-2.5 pl-11 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
          <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        </div>
        <select
          value={filterEvent}
          onChange={(e) => {
            setFilterEvent(e.target.value);
            setFilterVenue('all');
          }}
          className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Events ({eventsList.length})</option>
          {eventsList.map((ev) => (
            <option key={ev._id} value={ev._id}>
              {ev.name} ({ev.registrations ?? 0})
            </option>
          ))}
        </select>
        <select
          value={filterVenue}
          onChange={(e) => setFilterVenue(e.target.value)}
          className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Venues</option>
          <option value="__unassigned__">Unassigned Venue</option>
          {availableVenues.map((v) => (
            <option key={v} value={v}>
              Venue: {v}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Attendance</option>
          <option value="registered">Registered (Unmarked)</option>
          <option value="attended">Present / Attended</option>
          <option value="absent">Absent</option>
        </select>
      </div>

      {/* Bulk Attendance Bar */}
      {canEdit && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-900 text-white border border-slate-800 shadow-lg">
          <span className="text-xs font-bold">
            {selectedIds.filter((id) => filteredIds.includes(id)).length} registration(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={bulkSaving}
              onClick={() => handleBulkAttendance('attended')}
            >
              <HiCheckCircle className="w-4 h-4 mr-1" /> Mark Present
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={bulkSaving}
              onClick={() => handleBulkAttendance('absent')}
            >
              <HiXCircle className="w-4 h-4 mr-1" /> Mark Absent
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={bulkSaving}
              onClick={() => handleBulkAttendance('registered')}
            >
              Reset
            </Button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs text-slate-400 hover:text-white px-2 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                {canEdit && (
                  <th className="pl-5 pr-2 py-4 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all visible registrations"
                      className="w-4 h-4 rounded accent-primary cursor-pointer"
                    />
                  </th>
                )}
                <th className="px-4 py-4 text-left text-xs font-bold text-slate-400 uppercase">Student / Team</th>
                <th className="px-4 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden sm:table-cell">Roll No</th>
                <th className="px-4 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Event</th>
                <th className="px-4 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden lg:table-cell">Assigned Venue</th>
                <th className="px-4 py-4 text-center text-xs font-bold text-slate-400 uppercase">Attendance</th>
                <th className="px-4 py-4 text-center text-xs font-bold text-slate-400 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {filtered.map((r, idx) => {
                const yearVal = r.year || r.userId?.year;
                const deptVal = r.branch || r.userId?.department;
                const teamCount = 1 + (Array.isArray(r.teamMembers) ? r.teamMembers.length : 0);
                const isTeam = Boolean(r.teamName) || teamCount > 1;
                const displayStatus = normalizeStatus(r.status);
                const isSelected = selectedIds.includes(r._id);

                return (
                  <motion.tr
                    key={r._id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(idx * 0.02, 0.3) }}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors ${
                      isSelected ? 'bg-primary/[0.04]' : ''
                    }`}
                  >
                    {canEdit && (
                      <td className="pl-5 pr-2 py-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(r._id)}
                          aria-label={`Select ${r.name || r.userId?.name}`}
                          className="w-4 h-4 rounded accent-primary cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate-800 dark:text-white">{r.name || r.userId?.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {r.email || r.userId?.email} · {deptVal}
                        {yearVal ? ` Y${yearVal}` : ''}
                      </p>
                      {isTeam && (
                        <div className="mt-1">
                          <Badge variant="primary">
                            {r.teamName || 'Team'} · {teamCount} members
                          </Badge>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-slate-500 text-xs hidden sm:table-cell font-mono">
                      {r.rollNo || r.userId?.rollNo}
                    </td>
                    <td className="px-4 py-4 text-slate-600 dark:text-slate-300 hidden md:table-cell text-xs">
                      <p>{r.eventId?.name || r.eventId?.title || r.event}</p>
                      {r.ticketId && <p className="text-[10px] text-slate-400 font-mono">{r.ticketId}</p>}
                    </td>
                    <td className="px-4 py-4 hidden lg:table-cell text-xs">
                      {r.allocatedVenue ? (
                        <button
                          type="button"
                          onClick={() => canEdit && handleInlineVenueEdit(r)}
                          className="text-left group cursor-pointer"
                          title={canEdit ? 'Click to reassign venue' : undefined}
                        >
                          <Badge variant="secondary">{r.allocatedVenue}</Badge>
                          {r.venueSeatLabel && (
                            <p className="text-[10px] text-slate-400 mt-0.5">{r.venueSeatLabel}</p>
                          )}
                        </button>
                      ) : canEdit ? (
                        <button
                          type="button"
                          onClick={() => handleInlineVenueEdit(r)}
                          className="text-[11px] text-slate-400 hover:text-primary underline cursor-pointer"
                        >
                          + Assign Venue
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-center">
                      {canEdit ? (
                        <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
                          <button
                            type="button"
                            onClick={() =>
                              handleStatusChange(
                                r._id,
                                displayStatus === 'attended' ? 'registered' : 'attended'
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                              displayStatus === 'attended'
                                ? 'bg-emerald-500 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-500/15 hover:text-emerald-600'
                            }`}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleStatusChange(
                                r._id,
                                displayStatus === 'absent' ? 'registered' : 'absent'
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                              displayStatus === 'absent'
                                ? 'bg-rose-500 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-500'
                            }`}
                          >
                            Absent
                          </button>
                        </div>
                      ) : (
                        <Badge
                          variant={
                            displayStatus === 'absent'
                              ? 'warning'
                              : displayStatus === 'attended'
                              ? 'success'
                              : 'secondary'
                          }
                        >
                          {displayStatus === 'attended' ? 'Present' : displayStatus}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-4">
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
