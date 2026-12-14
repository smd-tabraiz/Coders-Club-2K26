import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  HiClipboardDocumentList,
  HiMagnifyingGlass,
  HiArrowDownTray,
  HiEye,
} from 'react-icons/hi2';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import RegistrationDetailsModal from '../../components/ui/RegistrationDetailsModal';
import { getAllRegistrations, downloadRegistrationsCsv } from '../../api/registration.service';
import { getAllEvents } from '../../api/event.service';

const normalizeStatus = (status) => {
  if (!status || status === 'pending' || status === 'approved') return 'registered';
  return status;
};

const MemberRegistrations = () => {
  const [registrations, setRegistrations] = useState([]);
  const [eventsList, setEventsList] = useState([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterEvent, setFilterEvent] = useState('all');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedReg, setSelectedReg] = useState(null);
  const [error, setError] = useState('');

  const loadRegistrations = useCallback(async () => {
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
      if (active) void loadRegistrations();
    });
    return () => {
      active = false;
    };
  }, [loadRegistrations]);

  useSocketEvent('registrations:updated', loadRegistrations);
  useSocketEvent('events:updated', loadRegistrations);

  const filtered = registrations.filter((r) => {
    const studentName = r.name || r.userId?.name || '';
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
      memberMatch;
    const matchStatus = filterStatus === 'all' || normalized === filterStatus;
    const matchEvent = filterEvent === 'all' || regEventId === filterEvent;
    return matchSearch && matchStatus && matchEvent;
  });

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

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
            <HiClipboardDocumentList className="text-primary" /> All Registrations (View Only)
          </h1>
          <p className="text-sm text-slate-500 mt-1">Read-only view of officially registered students across {eventsList.length} events.</p>
        </div>

        <Button
          type="button"
          variant="primary"
          loading={exporting}
          onClick={handleDownloadCsv}
          className="self-start sm:self-auto"
        >
          <HiArrowDownTray className="w-4 h-4 mr-1.5" />
          Download CSV
        </Button>
      </div>

      <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
        👁️ Club Member — Read-Only View of officially registered students and teams.
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 font-semibold">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search by name, team, or roll number..."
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

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase">Student / Team</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden sm:table-cell">Roll No</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Event</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Status</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {filtered.map((r, idx) => {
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
                    <td className="px-5 py-4 text-slate-600 dark:text-slate-300 hidden md:table-cell text-xs">{r.eventId?.name || 'Event'}</td>
                    <td className="px-5 py-4 text-center">
                      <Badge variant={displayStatus === 'absent' ? 'warning' : 'success'}>
                        {displayStatus}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedReg(r)}
                        className="p-2 rounded-lg hover:bg-slate-200/40 dark:hover:bg-slate-800 text-slate-500 transition-colors cursor-pointer"
                        title="Inspect Student & Team Details"
                      >
                        <HiEye className="w-4 h-4" />
                      </button>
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
    </div>
  );
};

export default MemberRegistrations;
