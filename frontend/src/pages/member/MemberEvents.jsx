import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { motion } from 'framer-motion';
import { HiCalendarDays, HiMagnifyingGlass, HiEye } from 'react-icons/hi2';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { getAllEvents } from '../../api/event.service';

const categoryColors = {
  competition: 'primary',
  workshop: 'secondary',
  hackathon: 'warning',
  seminar: 'success',
};

const MemberEvents = () => {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    try {
      const res = await getAllEvents();
      setEvents(res.data.data || []);
    } catch (error) {
      console.error('Failed to fetch events:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadEvents();
    });
    return () => {
      active = false;
    };
  }, [loadEvents]);

  useSocketEvent('events:updated', loadEvents);
  useSocketEvent('registrations:updated', loadEvents);

  const filtered = events.filter((e) => {
    const matchSearch = e.name?.toLowerCase().includes(search.toLowerCase()) || false;
    const matchStatus = filterStatus === 'all' || e.status === filterStatus;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
          <HiCalendarDays className="text-primary" /> All Events (View Only)
        </h1>
        <p className="text-sm text-slate-500 mt-1">Read-only overview of all scheduled and completed club events.</p>
      </div>

      <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
        👁️ Club Member — Read-Only View. Contact an admin to create, edit, or delete events.
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search events..."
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
          <option value="upcoming">Upcoming</option>
          <option value="ongoing">Ongoing</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase">Event</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Category</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden sm:table-cell">Date</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Status</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {filtered.map((ev, idx) => (
                <motion.tr
                  key={ev._id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.03 }}
                  className="hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors"
                >
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-800 dark:text-white">{ev.name}</p>
                    <p className="text-[10px] text-slate-500">{ev.venue}</p>
                  </td>
                  <td className="px-5 py-4 hidden md:table-cell">
                    <Badge variant={categoryColors[ev.category] || 'secondary'}>{ev.category}</Badge>
                  </td>
                  <td className="px-5 py-4 text-slate-500 text-xs hidden sm:table-cell">{new Date(ev.date).toDateString()}</td>
                  <td className="px-5 py-4 text-center">
                    <Badge variant={ev.status === 'upcoming' ? 'primary' : 'success'}>{ev.status}</Badge>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <Link to={`/dashboard/events/${ev._id}`} className="inline-flex p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 transition-colors" title="View">
                      <HiEye className="w-4 h-4" />
                    </Link>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {loading ? (
            <div className="py-16 text-center text-slate-400">Loading events...</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              <HiCalendarDays className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-semibold">No events found</p>
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
};

export default MemberEvents;
