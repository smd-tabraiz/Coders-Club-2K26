import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  HiBuildingOffice2,
  HiPlus,
  HiTrash,
  HiArrowDownTray,
  HiPaperAirplane,
  HiCheckCircle,
  HiMagnifyingGlass,
  HiPencilSquare,
  HiClipboardDocumentCheck,
  HiCheck,
  HiXMark,
  HiArrowPath,
  HiEnvelope,
  HiCalendarDays,
  HiExclamationTriangle,
  HiChevronRight,
} from 'react-icons/hi2';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { getAllEvents } from '../../api/event.service';
import {
  getAllRegistrations,
  allocateEventVenues,
  updateRegistrationVenue,
  downloadVenueAllocationSheets,
  sendVenueDetailsToParticipants,
  updateRegistrationStatus,
} from '../../api/registration.service';

const DEFAULT_DRAFT_TEMPLATE = `Hi {{name}},

Your venue for {{event}} has been allocated!

• Assigned Venue: {{venue}} ({{seat}})
• Date & Time: {{date}} at {{time}}
• Ticket ID: {{ticketId}}
• Team / Entry: {{team}}

Please report to your assigned venue 15 minutes before the event starts with your college ID card.

Regards,
Coders Club GPREC`;

const PLACEHOLDER_CHIPS = [
  { token: '{{name}}', label: 'Name' },
  { token: '{{venue}}', label: 'Venue' },
  { token: '{{seat}}', label: 'Seat' },
  { token: '{{event}}', label: 'Event' },
  { token: '{{ticketId}}', label: 'Ticket ID' },
  { token: '{{date}}', label: 'Date' },
  { token: '{{time}}', label: 'Time' },
  { token: '{{team}}', label: 'Team' },
];

const renderPreview = (template, reg, event) => {
  if (!reg) return template;
  const formattedDate = event?.date
    ? new Date(event.date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Date TBA';

  return String(template || '')
    .replace(/\{\{\s*name\s*\}\}/gi, reg.name || reg.userId?.name || 'Participant')
    .replace(/\{\{\s*venue\s*\}\}/gi, reg.allocatedVenue || 'CSE Lab 1')
    .replace(/\{\{\s*seat\s*\}\}/gi, reg.venueSeatLabel || 'CSE Lab 1 #1')
    .replace(/\{\{\s*event\s*\}\}/gi, event?.name || 'Coders Club Event')
    .replace(/\{\{\s*ticketId\s*\}\}/gi, reg.ticketId || 'CC-GPREC-0001')
    .replace(/\{\{\s*date\s*\}\}/gi, formattedDate)
    .replace(/\{\{\s*time\s*\}\}/gi, event?.time || 'TBA')
    .replace(/\{\{\s*team\s*\}\}/gi, reg.teamName || 'Individual');
};

const normalizeStatus = (status) => {
  if (!status || status === 'pending' || status === 'approved') return 'registered';
  return status;
};

const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const VenueAllocation = () => {
  const [eventsList, setEventsList] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [activeTab, setActiveTab] = useState('allocate'); // 'allocate' | 'message' | 'roster'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Custom venues builder state
  const [venues, setVenues] = useState([
    { name: 'CSE Lab 1', capacity: '30', seatPrefix: 'L1' },
    { name: 'CSE Lab 2', capacity: '30', seatPrefix: 'L2' },
  ]);
  const [capacityUnit, setCapacityUnit] = useState('seats');
  const [sortBy, setSortBy] = useState('rollNo');
  const [allocating, setAllocating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [allocationResult, setAllocationResult] = useState(null);

  // Drafted message state
  const [venueFilter, setVenueFilter] = useState('all');
  const [subject, setSubject] = useState('');
  const [messageTemplate, setMessageTemplate] = useState(DEFAULT_DRAFT_TEMPLATE);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [sendResult, setSendResult] = useState('');

  // Roster filter & inline edit state
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterVenueFilter, setRosterVenueFilter] = useState('all');
  const [editingRegId, setEditingRegId] = useState(null);
  const [editVenueName, setEditVenueName] = useState('');
  const [editSeatLabel, setEditSeatLabel] = useState('');
  const [savingVenueId, setSavingVenueId] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [eventsRes, regsRes] = await Promise.all([
        getAllEvents(),
        getAllRegistrations({ limit: 500 }),
      ]);
      const evs = eventsRes.data?.data || [];
      setEventsList(evs);
      setRegistrations((regsRes.data?.data || []).filter((r) => r.status !== 'rejected'));
      setSelectedEventId((prev) => prev || evs[0]?._id || '');
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load events and registrations');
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

  const effectiveEventId = selectedEventId || eventsList[0]?._id || '';
  const selectedEvent = useMemo(
    () => eventsList.find((ev) => String(ev._id) === String(effectiveEventId)) || null,
    [eventsList, effectiveEventId]
  );

  const eventRegs = useMemo(
    () =>
      registrations.filter(
        (r) => String(r.eventId?._id || r.eventId) === String(effectiveEventId)
      ),
    [registrations, effectiveEventId]
  );

  const totalStudents = useMemo(
    () =>
      eventRegs.reduce(
        (sum, r) => sum + 1 + (Array.isArray(r.teamMembers) ? r.teamMembers.length : 0),
        0
      ),
    [eventRegs]
  );

  const allocatedSummary = useMemo(() => {
    const map = new Map();
    for (const r of eventRegs) {
      if (!r.allocatedVenue) continue;
      const headcount = 1 + (Array.isArray(r.teamMembers) ? r.teamMembers.length : 0);
      const prev = map.get(r.allocatedVenue) || {
        venue: r.allocatedVenue,
        entries: 0,
        students: 0,
        attended: 0,
      };
      prev.entries += 1;
      prev.students += headcount;
      if (r.status === 'attended') prev.attended += 1;
      map.set(r.allocatedVenue, prev);
    }
    return Array.from(map.values()).sort((a, b) => a.venue.localeCompare(b.venue));
  }, [eventRegs]);

  const allocatedStudentsTotal = allocatedSummary.reduce((sum, item) => sum + item.students, 0);
  const allocatedEntriesTotal = allocatedSummary.reduce((sum, item) => sum + item.entries, 0);
  const attendedCountTotal = useMemo(
    () => eventRegs.filter((r) => r.status === 'attended').length,
    [eventRegs]
  );

  const totalConfiguredCapacity = venues.reduce(
    (sum, v) => sum + (parseInt(v.capacity, 10) || 0),
    0
  );
  const requiredCapacity = capacityUnit === 'entries' ? eventRegs.length : totalStudents;
  const capacityRatio =
    requiredCapacity > 0
      ? Math.min(100, Math.round((totalConfiguredCapacity / requiredCapacity) * 100))
      : 100;
  const hasCapacityDeficit = requiredCapacity > 0 && totalConfiguredCapacity < requiredCapacity;

  const firstAllocatedReg = useMemo(
    () =>
      eventRegs.find(
        (r) =>
          r.allocatedVenue &&
          (venueFilter === 'all' || r.allocatedVenue === venueFilter)
      ) || eventRegs[0],
    [eventRegs, venueFilter]
  );

  const messageTargetCount = useMemo(() => {
    if (venueFilter === 'all') return allocatedEntriesTotal;
    return allocatedSummary.find((v) => v.venue === venueFilter)?.entries || 0;
  }, [venueFilter, allocatedEntriesTotal, allocatedSummary]);

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.toLowerCase();
    return eventRegs.filter((r) => {
      const name = r.name || r.userId?.name || '';
      const roll = r.rollNo || r.userId?.rollNo || '';
      const matchQuery =
        !q ||
        name.toLowerCase().includes(q) ||
        roll.toLowerCase().includes(q) ||
        (r.teamName || '').toLowerCase().includes(q) ||
        (r.ticketId || '').toLowerCase().includes(q) ||
        (r.allocatedVenue || '').toLowerCase().includes(q);
      const matchVenue =
        rosterVenueFilter === 'all'
          ? true
          : rosterVenueFilter === '__unassigned__'
          ? !r.allocatedVenue
          : r.allocatedVenue === rosterVenueFilter;
      return matchQuery && matchVenue;
    });
  }, [eventRegs, rosterSearch, rosterVenueFilter]);

  const handleAddVenue = () => {
    setVenues((prev) => [
      ...prev,
      { name: '', capacity: '30', seatPrefix: `V${prev.length + 1}` },
    ]);
  };

  const handleUpdateVenueRow = (idx, field, val) => {
    setVenues((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const handleRemoveVenue = (idx) => {
    setVenues((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleAllocate = async (e) => {
    e.preventDefault();
    if (!effectiveEventId) return;
    setAllocating(true);
    setError('');
    setAllocationResult(null);
    try {
      const cleaned = venues
        .map((v) => ({
          name: String(v.name || '').trim(),
          capacity: parseInt(v.capacity, 10) || 0,
          seatPrefix: String(v.seatPrefix || '').trim(),
        }))
        .filter((v) => v.name && v.capacity > 0);

      if (cleaned.length === 0) {
        setError('Enter at least one venue name and a positive capacity count.');
        setAllocating(false);
        return;
      }

      const res = await allocateEventVenues(effectiveEventId, {
        venues: cleaned,
        capacityUnit,
        sortBy,
      });
      setAllocationResult(res.data?.data || null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to allocate venues');
    } finally {
      setAllocating(false);
    }
  };

  const handleDownloadSheets = async (specificVenue) => {
    if (!effectiveEventId) return;
    setDownloading(true);
    setError('');
    try {
      const target =
        typeof specificVenue === 'string'
          ? specificVenue
          : rosterVenueFilter !== 'all'
          ? rosterVenueFilter
          : undefined;
      await downloadVenueAllocationSheets(effectiveEventId, target);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download venue Excel sheets');
    } finally {
      setDownloading(false);
    }
  };

  const handleSendVenueDetails = async (e) => {
    e.preventDefault();
    if (!effectiveEventId || !messageTemplate.trim()) return;
    setSendingMsg(true);
    setError('');
    setSendResult('');
    try {
      const res = await sendVenueDetailsToParticipants(effectiveEventId, {
        subject: subject.trim() || undefined,
        messageTemplate,
        venueFilter,
      });
      setSendResult(res.data?.message || 'Venue details sent to participants.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send venue details');
    } finally {
      setSendingMsg(false);
    }
  };

  const startInlineEdit = (reg) => {
    setEditingRegId(reg._id);
    setEditVenueName(reg.allocatedVenue || '');
    setEditSeatLabel(reg.venueSeatLabel || '');
  };

  const cancelInlineEdit = () => {
    setEditingRegId(null);
    setEditVenueName('');
    setEditSeatLabel('');
  };

  const saveInlineVenueEdit = async (regId) => {
    setSavingVenueId(regId);
    try {
      await updateRegistrationVenue(regId, {
        allocatedVenue: editVenueName.trim(),
        venueSeatLabel: editSeatLabel.trim(),
      });
      setEditingRegId(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update venue');
    } finally {
      setSavingVenueId(null);
    }
  };

  const handleQuickAttendance = async (id, nextStatus) => {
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
      setError(err.response?.data?.message || 'Failed to update attendance');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    );
  }

  const eventDateLabel = selectedEvent?.date
    ? new Date(selectedEvent.date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Date TBA';

  const allocatedPct =
    totalStudents > 0 ? Math.round((allocatedStudentsTotal / totalStudents) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Page Header & Event Command Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <HiBuildingOffice2 className="w-4 h-4" />
            <span>Logistics &amp; Seating Workspace</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Venue Allocation
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <HiCalendarDays className="w-3.5 h-3.5 text-slate-400" />
              {eventDateLabel}
              {selectedEvent?.time ? ` · ${selectedEvent.time}` : ''}
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              {totalStudents} total students across {eventRegs.length} registrations
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative w-full sm:w-auto sm:min-w-[260px]">
            <select
              aria-label="Select event"
              value={effectiveEventId}
              onChange={(e) => {
                setSelectedEventId(e.target.value);
                setAllocationResult(null);
                setSendResult('');
                setVenueFilter('all');
                setRosterVenueFilter('all');
                setEditingRegId(null);
                setError('');
              }}
              className="w-full py-2.5 px-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-white shadow-sm outline-none focus:ring-2 focus:ring-primary/40"
            >
              {eventsList.length === 0 ? (
                <option value="">No events available</option>
              ) : (
                eventsList.map((ev) => (
                  <option key={ev._id} value={ev._id}>
                    {ev.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <Button
            type="button"
            variant="outline"
            loading={downloading}
            onClick={() => handleDownloadSheets()}
            disabled={eventRegs.length === 0}
            className="py-2.5 px-4 text-sm whitespace-nowrap"
          >
            <HiArrowDownTray className="w-4 h-4 mr-1.5" />
            Export Sheets (.xlsx)
          </Button>
        </div>
      </div>

      {/* Unified Error Banner */}
      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs sm:text-sm text-rose-500 font-medium">
          <div className="flex items-center gap-2">
            <HiExclamationTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            className="p-1 rounded-lg hover:bg-rose-500/15 cursor-pointer"
          >
            <HiXMark className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Unified Enterprise Metric Strip */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Registrations
            </span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {eventRegs.length}
              </span>
              <span className="text-xs text-slate-500">Entries</span>
            </div>
          </div>

          <div className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Total Headcount
            </span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums text-primary">
                {totalStudents}
              </span>
              <span className="text-xs text-slate-500">Students</span>
            </div>
          </div>

          <div className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Seated Allocation
              </span>
              <span className="text-[11px] font-semibold text-emerald-500 tabular-nums">
                {allocatedPct}%
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums text-emerald-500">
                {allocatedStudentsTotal}
              </span>
              <span className="text-xs text-slate-500">
                of {totalStudents} seated
              </span>
            </div>
          </div>

          <div className="p-5 flex flex-col justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Rooms &amp; Attendance
            </span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {allocatedSummary.length}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {attendedCountTotal} present
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sleek Horizontal Underline Tab Navigation */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="flex gap-6 overflow-x-auto" aria-label="Venue workflow tabs">
          {[
            {
              id: 'allocate',
              label: '1. Venues & Seating Plan',
              count: `${venues.length}`,
              icon: HiBuildingOffice2,
            },
            {
              id: 'message',
              label: '2. Participant Dispatch',
              count: allocatedEntriesTotal > 0 ? `${allocatedEntriesTotal}` : '0',
              icon: HiPaperAirplane,
            },
            {
              id: 'roster',
              label: '3. Roster & Attendance',
              count: `${eventRegs.length}`,
              icon: HiClipboardDocumentCheck,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-3.5 px-1 inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: VENUES & SEATING PLAN */}
      {activeTab === 'allocate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Rules & Room Table */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Seating Rules &amp; Room Capacities
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure allocation rules and enter capacity counts per room.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddVenue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/15 cursor-pointer transition-colors"
              >
                <HiPlus className="w-3.5 h-3.5" /> Add Room
              </button>
            </div>

            <form onSubmit={handleAllocate} className="p-6 space-y-6">
              {/* Allocation Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Allocation Basis
                  </label>
                  <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setCapacityUnit('seats')}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        capacityUnit === 'seats'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                      }`}
                    >
                      Student Seats
                    </button>
                    <button
                      type="button"
                      onClick={() => setCapacityUnit('entries')}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        capacityUnit === 'entries'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                      }`}
                    >
                      Team Entries
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {capacityUnit === 'seats'
                      ? 'Counts individual seats while keeping team members together.'
                      : 'Counts each registration or team as 1 slot.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Student Sort Order
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="w-full py-2.5 px-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="rollNo">Roll Number (Ascending)</option>
                    <option value="branch">Department / Branch, then Roll No</option>
                    <option value="registeredAt">Registration Timestamp</option>
                  </select>
                  <p className="text-[11px] text-slate-400">
                    Determines the order filled across rooms and Excel sheets.
                  </p>
                </div>
              </div>

              {/* Clean Bordered Room Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full min-w-[460px] text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3 text-left w-10">#</th>
                      <th className="px-3 py-3 text-left">Room / Venue Name</th>
                      <th className="px-3 py-3 text-left w-28">
                        {capacityUnit === 'entries' ? 'Entries' : 'Seats'}
                      </th>
                      <th className="px-3 py-3 text-left w-28">Prefix</th>
                      <th className="px-3 py-3 text-right w-12" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {venues.map((v, idx) => (
                      <tr key={idx} className="bg-white dark:bg-slate-900/40">
                        <td className="px-4 py-2.5 text-xs font-semibold text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={v.name}
                            onChange={(e) => handleUpdateVenueRow(idx, 'name', e.target.value)}
                            placeholder={`CSE Lab ${idx + 1}`}
                            required
                            className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/40"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={1}
                            value={v.capacity}
                            onChange={(e) => handleUpdateVenueRow(idx, 'capacity', e.target.value)}
                            placeholder="30"
                            required
                            className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium tabular-nums text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/40"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={v.seatPrefix}
                            onChange={(e) => handleUpdateVenueRow(idx, 'seatPrefix', e.target.value)}
                            placeholder="L1"
                            className="w-full py-1.5 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-mono text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-primary/40"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveVenue(idx)}
                            disabled={venues.length <= 1}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer transition-colors"
                            title="Remove room"
                          >
                            <HiTrash className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <span className="text-xs text-slate-500">
                  Total configured:{' '}
                  <strong className="text-slate-800 dark:text-white tabular-nums">
                    {totalConfiguredCapacity}
                  </strong>{' '}
                  {capacityUnit === 'entries' ? 'entries' : 'seats'}
                </span>

                <Button
                  type="submit"
                  variant="primary"
                  loading={allocating}
                  disabled={!effectiveEventId || eventRegs.length === 0}
                  className="px-6 py-2.5 text-sm"
                >
                  <HiBuildingOffice2 className="w-4 h-4 mr-1.5" />
                  Allocate Venues &amp; Prepare Sheets
                </Button>
              </div>
            </form>
          </div>

          {/* Right 5 Cols: Capacity Gauge & Allocated Room Breakdown */}
          <div className="lg:col-span-5 space-y-5">
            {/* Capacity Readiness Card */}
            <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Capacity Coverage
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    hasCapacityDeficit
                      ? 'bg-amber-500/10 text-amber-500'
                      : 'bg-emerald-500/10 text-emerald-500'
                  }`}
                >
                  {hasCapacityDeficit ? 'Shortfall' : 'Sufficient'}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">
                    Required ({capacityUnit === 'entries' ? 'entries' : 'students'})
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-white tabular-nums">
                    {totalConfiguredCapacity} / {requiredCapacity} ({capacityRatio}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      hasCapacityDeficit ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${capacityRatio}%` }}
                  />
                </div>
              </div>

              {hasCapacityDeficit && (
                <p className="text-xs text-amber-500 leading-relaxed">
                  Add {requiredCapacity - totalConfiguredCapacity} more{' '}
                  {capacityUnit === 'entries' ? 'entry slots' : 'seats'} so every participant receives a venue.
                </p>
              )}

              {allocationResult && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500">
                    <HiCheckCircle className="w-4 h-4 shrink-0" />
                    <span>
                      Allocated {allocationResult.allocatedCount} entries (
                      {allocationResult.allocatedStudents}/{allocationResult.totalStudents} students)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('message')}
                    className="w-full py-2 px-3 rounded-xl bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/15 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <span>Proceed to Participant Dispatch</span>
                    <HiChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Active Rooms Card */}
            <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Allocated Rooms ({allocatedSummary.length})
                </h3>
                {allocatedSummary.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDownloadSheets()}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Download All
                  </button>
                )}
              </div>

              {allocatedSummary.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No rooms allocated yet for this event. Configure venues on the left and run allocation.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {allocatedSummary.map((room) => (
                    <div
                      key={room.venue}
                      className="px-6 py-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">
                          {room.venue}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                          {room.students} students · {room.entries} entries · {room.attended} present
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRosterVenueFilter(room.venue);
                            setActiveTab('roster');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-primary/40 cursor-pointer"
                        >
                          Roster
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSheets(room.venue)}
                          className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer"
                          title={`Download ${room.venue} Excel sheet`}
                        >
                          <HiArrowDownTray className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PARTICIPANT DISPATCH */}
      {activeTab === 'message' && (
        <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            {/* Left 7 Cols: Message Composer */}
            <form onSubmit={handleSendVenueDetails} className="lg:col-span-7 p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Compose Venue Notification
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Delivered via In-App Notification and Email to allocated participants.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMessageTemplate(DEFAULT_DRAFT_TEMPLATE)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-primary cursor-pointer"
                >
                  <HiArrowPath className="w-3.5 h-3.5" /> Reset
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Target Audience
                  </label>
                  <select
                    value={venueFilter}
                    onChange={(e) => setVenueFilter(e.target.value)}
                    className="w-full py-2.5 px-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="all">
                      All Allocated Venues ({allocatedEntriesTotal} recipients)
                    </option>
                    {allocatedSummary.map((item) => (
                      <option key={item.venue} value={item.venue}>
                        {item.venue} ({item.students} students)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Email Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={`Venue Allocation: {{venue}} — ${selectedEvent?.name || 'Event'}`}
                    className="w-full py-2.5 px-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Message Template
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {PLACEHOLDER_CHIPS.map((chip) => (
                      <button
                        key={chip.token}
                        type="button"
                        onClick={() =>
                          setMessageTemplate((prev) =>
                            `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${chip.token}`
                          )
                        }
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-primary/10 hover:text-primary text-[11px] font-medium cursor-pointer transition-colors"
                        title={`Insert ${chip.token}`}
                      >
                        +{chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={10}
                  value={messageTemplate}
                  onChange={(e) => setMessageTemplate(e.target.value)}
                  required
                  className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              {sendResult && (
                <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 text-xs font-semibold flex items-center gap-2">
                  <HiCheckCircle className="w-4 h-4 shrink-0" />
                  <span>{sendResult}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 pt-1">
                <span className="text-xs text-slate-500">
                  Sending to <strong className="tabular-nums">{messageTargetCount}</strong>{' '}
                  {messageTargetCount === 1 ? 'entry' : 'entries'}
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  loading={sendingMsg}
                  disabled={allocatedSummary.length === 0}
                  className="px-6 py-2.5 text-sm"
                >
                  <HiPaperAirplane className="w-4 h-4 mr-1.5" />
                  Send Dispatch
                </Button>
              </div>
            </form>

            {/* Right 5 Cols: Realistic Email Frame Preview */}
            <div className="lg:col-span-5 p-6 sm:p-7 bg-slate-50/60 dark:bg-slate-950/40 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <HiEnvelope className="w-4 h-4" />
                  <span>Message Preview</span>
                </div>
                {firstAllocatedReg?.allocatedVenue && (
                  <Badge variant="secondary">{firstAllocatedReg.allocatedVenue}</Badge>
                )}
              </div>

              {firstAllocatedReg ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex gap-2">
                      <span className="text-slate-400 w-14 shrink-0">From:</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Coders Club GPREC
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <span className="text-slate-400 w-14 shrink-0">To:</span>
                      <span className="text-slate-600 dark:text-slate-300 truncate">
                        {firstAllocatedReg.name || firstAllocatedReg.userId?.name} &lt;
                        {firstAllocatedReg.email || firstAllocatedReg.userId?.email}&gt;
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <span className="text-slate-400 w-14 shrink-0">Subject:</span>
                      <span className="font-semibold text-slate-800 dark:text-white">
                        {renderPreview(
                          subject.trim() ||
                            `Venue Allocation: {{venue}} — ${selectedEvent?.name || 'Event'}`,
                          firstAllocatedReg,
                          selectedEvent
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="p-5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {renderPreview(messageTemplate, firstAllocatedReg, selectedEvent)}
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center space-y-3 text-slate-400">
                  <HiBuildingOffice2 className="w-8 h-8 mx-auto opacity-40" />
                  <p className="text-xs">
                    Allocate venues in Tab 1 first to preview personalized dispatches.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('allocate')}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Configure Venues →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ROSTER & ATTENDANCE */}
      {activeTab === 'roster' && (
        <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {/* Toolbar */}
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Participant Roster &amp; Attendance
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing <span className="font-semibold tabular-nums">{filteredRoster.length}</span>{' '}
                  of {eventRegs.length} entries · Click a venue badge to edit seat assignment inline.
                </p>
              </div>

              <div className="relative w-full sm:w-auto sm:min-w-[260px]">
                <input
                  type="text"
                  placeholder="Search student, roll no, ticket..."
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  className="w-full py-2 pl-9 pr-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-primary/40"
                />
                <HiMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              </div>
            </div>

            {/* Quick Venue Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRosterVenueFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  rosterVenueFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                All ({eventRegs.length})
              </button>
              <button
                type="button"
                onClick={() => setRosterVenueFilter('__unassigned__')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  rosterVenueFilter === '__unassigned__'
                    ? 'bg-amber-500 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                Unassigned
              </button>
              {allocatedSummary.map((item) => (
                <button
                  key={item.venue}
                  type="button"
                  onClick={() => setRosterVenueFilter(item.venue)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    rosterVenueFilter === item.venue
                      ? 'bg-primary text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.venue} ({item.entries})
                </button>
              ))}
            </div>
          </div>

          {/* Data Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3.5 text-left">Participant / Team</th>
                  <th className="px-4 py-3.5 text-left hidden sm:table-cell">Roll No</th>
                  <th className="px-4 py-3.5 text-left">Venue &amp; Seat</th>
                  <th className="px-6 py-3.5 text-right">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRoster.map((r) => {
                  const displayName = r.name || r.userId?.name || 'Participant';
                  const teamCount = 1 + (Array.isArray(r.teamMembers) ? r.teamMembers.length : 0);
                  const isTeam = Boolean(r.teamName) || teamCount > 1;
                  const displayStatus = normalizeStatus(r.status);
                  const isEditing = editingRegId === r._id;

                  return (
                    <tr
                      key={r._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors"
                    >
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(displayName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {displayName}
                              </p>
                              {isTeam && (
                                <Badge variant="primary">
                                  {r.teamName || 'Team'} · {teamCount}
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {r.email || r.userId?.email} · {r.ticketId}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs font-mono text-slate-500 hidden sm:table-cell">
                        {r.rollNo || r.userId?.rollNo || '—'}
                      </td>

                      <td className="px-4 py-3.5">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={editVenueName}
                              onChange={(e) => setEditVenueName(e.target.value)}
                              placeholder="Venue"
                              className="w-32 py-1 px-2.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs outline-none focus:ring-2 focus:ring-primary/40"
                            />
                            <input
                              type="text"
                              value={editSeatLabel}
                              onChange={(e) => setEditSeatLabel(e.target.value)}
                              placeholder="Seat"
                              className="w-24 py-1 px-2.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs outline-none focus:ring-2 focus:ring-primary/40"
                            />
                            <button
                              type="button"
                              disabled={savingVenueId === r._id}
                              onClick={() => saveInlineVenueEdit(r._id)}
                              className="p-1.5 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer"
                              title="Save"
                            >
                              <HiCheck className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelInlineEdit}
                              className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                              title="Cancel"
                            >
                              <HiXMark className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startInlineEdit(r)}
                            className="inline-flex items-center gap-2 text-left cursor-pointer group"
                            title="Edit venue or seat"
                          >
                            {r.allocatedVenue ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="secondary">{r.allocatedVenue}</Badge>
                                {r.venueSeatLabel && (
                                  <span className="text-xs font-mono text-slate-500">
                                    {r.venueSeatLabel}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 hover:text-primary underline">
                                Assign venue
                              </span>
                            )}
                            <HiPencilSquare className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        )}
                      </td>

                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-1 rounded-xl">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickAttendance(
                                r._id,
                                displayStatus === 'attended' ? 'registered' : 'attended'
                              )
                            }
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              displayStatus === 'attended'
                                ? 'bg-emerald-500 text-white shadow-sm'
                                : 'text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400'
                            }`}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickAttendance(
                                r._id,
                                displayStatus === 'absent' ? 'registered' : 'absent'
                              )
                            }
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              displayStatus === 'absent'
                                ? 'bg-rose-500 text-white shadow-sm'
                                : 'text-slate-500 hover:text-rose-500'
                            }`}
                          >
                            Absent
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredRoster.length === 0 && (
              <div className="py-16 text-center text-slate-400 text-xs">
                No registrations match the current event or venue filter.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default VenueAllocation;
