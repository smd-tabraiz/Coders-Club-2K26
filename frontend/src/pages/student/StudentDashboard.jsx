import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineCalendar, HiOutlineTicket, HiOutlineAcademicCap, HiArrowDownTray,
} from 'react-icons/hi2';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/DashboardCards';
import { getAllEvents } from '../../api/event.service';
import { getMyRegistrations } from '../../api/registration.service';
import { getMyCertificates, downloadCertificateFile } from '../../api/services';

const StudentDashboard = () => {
  const { user, refreshUser } = useAuth();
  const { notifications } = useNotifications();
  const [data, setData] = useState({
    upcomingCount: 0,
    myRegistrations: [],
    certificates: [],
  });

  const loadStudentData = useCallback(async () => {
    const [eventsRes, regsRes, certsRes] = await Promise.allSettled([
      getAllEvents({ status: 'upcoming' }),
      getMyRegistrations(),
      getMyCertificates(),
    ]);
    setData({
      upcomingCount: eventsRes.status === 'fulfilled' ? (eventsRes.value.data.data || []).length : 0,
      myRegistrations: regsRes.status === 'fulfilled' ? regsRes.value.data.data || [] : [],
      certificates: certsRes.status === 'fulfilled' ? certsRes.value.data.data || [] : [],
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadStudentData();
    });
    return () => {
      active = false;
    };
  }, [loadStudentData]);

  useSocketEvent('events:updated', loadStudentData);
  useSocketEvent('registrations:updated', loadStudentData);
  useSocketEvent('certificates:updated', loadStudentData);
  useSocketEvent('users:updated', () => {
    refreshUser?.();
  });

  const announcements = notifications.slice(0, 5);

  const stats = [
    { label: 'Upcoming Events', value: data.upcomingCount, icon: HiOutlineCalendar, gradient: 'from-primary to-secondary' },
    { label: 'My Registrations', value: data.myRegistrations.length, icon: HiOutlineTicket, gradient: 'from-secondary to-accent' },
    { label: 'Certificates', value: data.certificates.length, icon: HiOutlineAcademicCap, gradient: 'from-emerald-400 to-teal-500' },
  ];

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-8 rounded-2xl bg-gradient-to-tr from-slate-900 to-primary/70 text-white relative overflow-hidden shadow-xl"
      >
        <div className="absolute right-6 bottom-0 text-[10rem] font-black opacity-5 select-none leading-none">{'</>'}</div>
        <div className="relative z-10 max-w-xl space-y-3">
          <h1 className="text-3xl font-extrabold">Student Developer Hub</h1>
          <p className="text-slate-300 text-sm">Track your registrations, browse upcoming events, and level up your skills with Coders Club GPREC.</p>
          <div className="flex flex-wrap gap-3 mt-4">
            <Link to="/dashboard/events" className="px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-sm font-semibold transition-all">Browse Events →</Link>
            <Link to="/dashboard/my-registrations" className="px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-sm font-semibold transition-all">My Registrations →</Link>
            <Link to="/dashboard/my-certificates" className="px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-sm font-semibold transition-all">My Certificates →</Link>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {stats.map((s, i) => <StatCard key={s.label} {...s} delay={i * 0.06} />)}
      </div>

      {user?.badges?.length > 0 && (
        <Card>
          <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4">My Badges</h3>
          <div className="flex flex-wrap gap-3">
            {user.badges.map((b, i) => (
              <div key={b._id || i} className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary dark:text-primary-300 border border-primary/20 text-sm font-semibold">
                <span>{b.icon || '🏅'}</span> {b.name}
              </div>
            ))}
          </div>
        </Card>
      )}

      {data.certificates.length > 0 && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-white">
              My &amp; Team Certificates ({data.certificates.length})
            </h3>
            <Link to="/dashboard/profile" className="text-xs text-primary font-semibold hover:underline">
              View All
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.certificates.map((cert) => (
              <div
                key={cert._id}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{cert.title}</p>
                    {cert.isTeamMemberCopy && (
                      <Badge variant="secondary">
                        Team: {cert.recipientName || cert.userId?.name || 'Member'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {cert.eventId?.name || 'Coders Club GPREC'}
                    {cert.fileName ? ` · ${cert.fileName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCertificateFile(cert._id, cert.fileName || `${cert.title}.pdf`)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:opacity-90 transition-opacity flex-shrink-0 cursor-pointer"
                >
                  <HiArrowDownTray className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-base font-bold text-slate-800 dark:text-white">My Event Registrations</h3>
          <Card className="p-0 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                  <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase">Event</th>
                  <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase hidden sm:table-cell">Date</th>
                  <th className="px-5 py-3 text-center text-xs font-bold text-slate-400 uppercase">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Ticket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/10">
                {data.myRegistrations.slice(0, 5).map((reg) => (
                  <tr key={reg._id} className="hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors">
                    <td className="px-5 py-3 font-semibold text-slate-800 dark:text-white">{reg.eventId?.name || 'Event'}</td>
                    <td className="px-5 py-3 text-slate-500 text-xs hidden sm:table-cell">
                      {reg.eventId?.date ? new Date(reg.eventId.date).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <Badge variant={reg.status === 'absent' ? 'warning' : 'success'}>
                        {['pending', 'approved'].includes(reg.status) ? 'registered' : (reg.status || 'registered')}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs font-mono hidden md:table-cell">{reg.ticketId}</td>
                  </tr>
                ))}
                {data.myRegistrations.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-slate-400 text-xs">
                      You have not registered for any events yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-white">Announcements</h3>
            <Link to="/dashboard/notifications" className="text-xs text-primary font-semibold hover:underline">
              View All
            </Link>
          </div>
          <Card className="space-y-4">
            {announcements.map((a) => (
              <Link
                key={a._id}
                to={a.link || '/dashboard/notifications'}
                className="flex items-start justify-between pb-4 last:pb-0 last:border-b-0 border-b border-slate-200/20 gap-3 hover:opacity-90 transition-opacity"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 dark:text-white line-clamp-1">{a.title || a.message}</p>
                  {a.title && <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{a.message}</p>}
                  <p className="text-[11px] text-slate-400 mt-1">{new Date(a.createdAt).toLocaleDateString()}</p>
                </div>
                <Badge variant={a.type === 'result' ? 'success' : a.type === 'event' ? 'primary' : 'secondary'}>
                  {a.type}
                </Badge>
              </Link>
            ))}
            {announcements.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-4">No announcements yet.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;
