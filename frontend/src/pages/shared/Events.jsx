import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { motion } from 'framer-motion';
import {
  HiPlus,
  HiMagnifyingGlass,
  HiCalendarDays,
  HiMapPin,
  HiUserGroup,
  HiCheckCircle,
  HiArrowRight,
  HiClock,
  HiShieldCheck,
} from 'react-icons/hi2';
import { getAllEvents } from '../../api/event.service';
import { getMyRegistrations } from '../../api/registration.service';
import { formatRuleLabel } from '../../utils/eventFormatters';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';

const getTeamSummary = (evt) => {
  const cfg = evt?.teamConfig || { mode: 'individual', minSize: 1, maxSize: 1 };
  const minSize = Number(cfg.minSize) || 1;
  const maxSize = Number(cfg.maxSize) || 1;
  if (cfg.mode === 'fixed' && minSize > 1) return `Team of ${minSize}`;
  if (cfg.mode === 'range' && maxSize > 1) return `${minSize}–${maxSize} Members`;
  if (maxSize > 1) return `Up to ${maxSize} Members`;
  return 'Individual';
};

const Events = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [registeredMap, setRegisteredMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadEventsData = useCallback(async () => {
    const params = {};
    if (categoryFilter !== 'All') params.category = categoryFilter;
    if (statusFilter !== 'all') params.status = statusFilter;

    try {
      const [eventsRes, myRegsRes] = await Promise.allSettled([
        getAllEvents(params),
        getMyRegistrations(),
      ]);
      setEvents(eventsRes.status === 'fulfilled' ? eventsRes.value.data.data || [] : []);
      if (myRegsRes.status === 'fulfilled') {
        const map = {};
        for (const reg of myRegsRes.value.data.data || []) {
          const evId = reg.eventId?._id || reg.eventId;
          if (evId && reg.status !== 'rejected') {
            map[String(evId)] = reg.ticketId || 'Registered';
          }
        }
        setRegisteredMap(map);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadEventsData();
    });
    return () => {
      active = false;
    };
  }, [loadEventsData]);

  useSocketEvent('events:updated', loadEventsData);
  useSocketEvent('registrations:updated', loadEventsData);

  const categories = useMemo(() => {
    const base = ['workshop', 'hackathon', 'competition', 'seminar', 'webinar'];
    const dynamic = events
      .map((e) => e.category)
      .filter((c) => c && !base.includes(c.toLowerCase()));
    return [...new Set([...base, ...dynamic])];
  }, [events]);

  const filteredEvents = events.filter((evt) =>
    evt.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    evt.venue?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    evt.category?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isAdmin = user && (user.role === 'admin' || user.role === 'superadmin');

  return (
    <div className="space-y-8 select-none">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">Coding Events</h1>
          <p className="text-sm text-slate-500">Explore technical sessions, hackathons, workshops, and register instantly</p>
        </div>

        {isAdmin && (
          <Link
            to="/dashboard/events/create"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-bold shadow-lg shadow-primary/25 hover:shadow-xl transition-all hover:-translate-y-0.5 text-sm"
          >
            <HiPlus className="w-5 h-5" />
            Create Event
          </Link>
        )}
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center">
        <div className="relative max-w-sm w-full">
          <input
            type="text"
            placeholder="Search events by name, category, or venue..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full py-2.5 pl-11 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm transition-all"
          />
          <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="py-2.5 px-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-semibold rounded-xl outline-none focus:ring-2 focus:ring-primary text-slate-700 dark:text-slate-200 capitalize"
          >
            <option value="All">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat} className="capitalize">
                {cat}
              </option>
            ))}
          </select>

          <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded-xl flex gap-1 border border-slate-200/20 dark:border-slate-800">
            {['all', 'upcoming', 'ongoing', 'completed'].map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
                  statusFilter === status
                    ? 'bg-primary text-white shadow-md'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Events Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="text-center py-20 glass rounded-2xl border border-slate-200/10">
          <p className="text-slate-500 font-medium">No events found matching current criteria.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredEvents.map((evt, index) => {
            const regCount = evt.registrations || 0;
            const maxSeats = evt.maxParticipants || 100;
            const isFull = regCount >= maxSeats;
            const isUpcoming = evt.status === 'upcoming';
            const isAlreadyRegistered = Boolean(registeredMap[String(evt._id)]);
            const isTeam = (evt.teamConfig?.maxSize || 1) > 1;
            const yearRules = evt.teamConstraints?.yearRules || [];

            return (
              <motion.div
                key={evt._id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(index * 0.05, 0.25) }}
                className="flex"
              >
                <div className="group flex flex-col justify-between overflow-hidden rounded-2xl w-full border border-slate-200/70 dark:border-slate-800/80 bg-white dark:bg-slate-900/95 shadow-sm hover:shadow-2xl hover:shadow-primary/10 hover:border-primary/40 transition-all duration-300 hover:-translate-y-1">
                  {/* Banner Area */}
                  <div className="h-48 relative bg-slate-100 dark:bg-slate-950 overflow-hidden">
                    <img
                      src={evt.banner}
                      alt={evt.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />

                    {/* Top Floating Pills */}
                    <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-md text-[11px] font-bold uppercase tracking-wider text-white border border-white/10">
                        {evt.category}
                      </span>
                      <Badge
                        variant={
                          evt.status === 'upcoming'
                            ? 'primary'
                            : evt.status === 'ongoing'
                            ? 'warning'
                            : 'success'
                        }
                      >
                        {evt.status}
                      </Badge>
                    </div>

                    {/* Bottom Banner Metadata Pills */}
                    <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-md text-white text-[11px] font-semibold border border-white/15">
                        <HiUserGroup className="w-3.5 h-3.5" />
                        {getTeamSummary(evt)}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-extrabold backdrop-blur-md border ${
                          evt.registrationFee === 0
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                            : 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                        }`}
                      >
                        {evt.registrationFee === 0 ? 'FREE' : `₹${evt.registrationFee}`}
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <h3 className="text-lg font-extrabold text-slate-800 dark:text-white line-clamp-1 group-hover:text-primary transition-colors">
                        {evt.name}
                      </h3>
                      <p className="text-slate-500 dark:text-slate-400 text-xs line-clamp-2 leading-relaxed">
                        {evt.description}
                      </p>

                      {yearRules.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {yearRules.slice(0, 2).map((rule, rIdx) => (
                            <span
                              key={rIdx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-bold"
                            >
                              <HiShieldCheck className="w-3 h-3" />
                              {formatRuleLabel(rule)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      {/* Schedule & Venue */}
                      <div className="grid grid-cols-1 gap-1.5 pt-3 border-t border-slate-200/60 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 font-medium">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 truncate">
                            <HiCalendarDays className="text-primary w-4 h-4 flex-shrink-0" />
                            {new Date(evt.date).toDateString()}
                          </span>
                          {evt.time && (
                            <span className="flex items-center gap-1 text-[11px] text-slate-400 flex-shrink-0">
                              <HiClock className="w-3.5 h-3.5" />
                              {evt.time}
                            </span>
                          )}
                        </div>
                        <span className="flex items-center gap-2 truncate">
                          <HiMapPin className="text-accent w-4 h-4 flex-shrink-0" />
                          {evt.venue}
                        </span>
                      </div>

                      {/* Card Footer CTAs */}
                      <div className="flex items-center gap-2.5 pt-1">
                        <Link
                          to={`/dashboard/events/${evt._id}`}
                          className="py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors text-center"
                        >
                          Details
                        </Link>

                        {isAlreadyRegistered ? (
                          <Link
                            to={`/dashboard/events/${evt._id}/register`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold hover:bg-emerald-500/20 transition-colors"
                          >
                            <HiCheckCircle className="w-4 h-4" />
                            Registered
                          </Link>
                        ) : isUpcoming && !isFull ? (
                          <Link
                            to={`/dashboard/events/${evt._id}/register`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-gradient-to-r from-primary to-secondary hover:opacity-95 text-white text-xs font-extrabold shadow-md shadow-primary/25 hover:shadow-lg transition-all"
                          >
                            {isTeam ? 'Register Team' : 'Register Now'}
                            <HiArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="flex-1 py-2.5 px-4 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 text-slate-400 text-xs font-bold cursor-not-allowed"
                          >
                            {isFull ? 'Seats Full' : 'Registration Closed'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Events;
