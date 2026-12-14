import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineCalendar, HiOutlineAcademicCap, HiOutlineUsers,
  HiOutlineCog6Tooth, HiOutlineBell, HiOutlineClipboardDocumentList,
  HiOutlinePlusCircle, HiOutlineEnvelope, HiArrowRight,
} from 'react-icons/hi2';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { StatCard, QuickAction } from '../../components/ui/DashboardCards';
import { getAllRegistrations } from '../../api/registration.service';
import { getAnalyticsOverview } from '../../api/services';

const AdminDashboard = () => {
  const [data, setData] = useState({
    totalEvents: 0,
    activeMembers: 0,
    totalRevenue: 0,
    totalRegistrations: 0,
    recentRegs: [],
  });

  const loadDashboard = useCallback(async () => {
    const [overviewRes, regsRes] = await Promise.allSettled([
      getAnalyticsOverview(),
      getAllRegistrations({ limit: 5 }),
    ]);
    const ov = overviewRes.status === 'fulfilled' ? overviewRes.value.data.data : {};
    const recentRegs = regsRes.status === 'fulfilled' ? regsRes.value.data.data || [] : [];
    setData({
      totalEvents: ov.totalEvents ?? 0,
      activeMembers: ov.activeMembers ?? 0,
      totalRevenue: ov.revenue ?? 0,
      totalRegistrations: ov.totalRegistrations ?? 0,
      recentRegs,
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadDashboard();
    });
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  useSocketEvent('events:updated', loadDashboard);
  useSocketEvent('registrations:updated', loadDashboard);
  useSocketEvent('users:updated', loadDashboard);
  useSocketEvent('stats:updated', loadDashboard);

  const stats = [
    { label: 'Total Events', value: data.totalEvents, icon: HiOutlineCalendar, gradient: 'from-primary to-secondary' },
    { label: 'Active Members', value: data.activeMembers, icon: HiOutlineUsers, gradient: 'from-secondary to-accent' },
    { label: 'Total Registrations', value: data.totalRegistrations, icon: HiOutlineAcademicCap, gradient: 'from-emerald-400 to-teal-500' },
    { label: 'Event Revenue', value: `₹${data.totalRevenue}`, icon: HiOutlineClipboardDocumentList, gradient: 'from-amber-400 to-orange-500' },
  ];

  const actions = [
    { title: 'Site Content & Settings', desc: 'Edit hero, pillars, testimonials, contact & footer', to: '/dashboard/admin/settings', icon: HiOutlineCog6Tooth, gradient: 'from-slate-700 to-slate-900' },
    { title: 'User Management', desc: 'Edit student profiles, scores, badges & skills', to: '/dashboard/admin/users', icon: HiOutlineUsers, gradient: 'from-primary to-secondary' },
    { title: 'Certificates', desc: 'Issue, edit & revoke verifiable certificates', to: '/dashboard/admin/certificates', icon: HiOutlineAcademicCap, gradient: 'from-teal-500 to-emerald-600' },
    { title: 'Create Event', desc: 'Schedule a new coding event or hackathon', to: '/dashboard/events/create', icon: HiOutlinePlusCircle, gradient: 'from-secondary to-accent' },
    { title: 'Manage Events', desc: 'Edit, delete, publish & change event status', to: '/dashboard/admin/events', icon: HiOutlineCalendar, gradient: 'from-violet-500 to-purple-600' },
    { title: 'Registrations', desc: 'Inspect teams, update attendance & export CSV', to: '/dashboard/admin/registrations', icon: HiOutlineClipboardDocumentList, gradient: 'from-rose-500 to-pink-500' },
    { title: 'Contact Inquiries', desc: 'Review & resolve public contact messages', to: '/dashboard/admin/messages', icon: HiOutlineEnvelope, gradient: 'from-amber-500 to-orange-500' },
    { title: 'Broadcast Announcements', desc: 'Send, edit & manage live notices', to: '/dashboard/admin/notifications', icon: HiOutlineBell, gradient: 'from-emerald-500 to-teal-500' },
  ];

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-8 rounded-2xl bg-gradient-to-tr from-slate-900 via-primary/50 to-secondary/40 text-white relative overflow-hidden shadow-xl"
      >
        <div className="absolute right-6 bottom-0.5 text-[9rem] font-black opacity-5 select-none leading-none">ADM</div>
        <div className="relative z-10 max-w-2xl space-y-2">
          <h1 className="text-3xl font-extrabold">Admin Control Center</h1>
          <p className="text-slate-300 text-sm">
            Edit public landing content, events, teams, gallery, users, certificates, and live announcements — every update syncs over Socket.IO.
          </p>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((s, i) => <StatCard key={s.label} {...s} delay={i * 0.06} />)}
      </div>

      <div>
        <h3 className="text-base font-bold text-slate-800 dark:text-white mb-4">Quick Actions</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {actions.map(a => <QuickAction key={a.title} {...a} />)}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-800 dark:text-white">Recent Registrations</h3>
          <Link to="/dashboard/admin/registrations" className="text-sm text-primary font-semibold hover:underline flex items-center gap-1">View All <HiArrowRight className="w-4 h-4" /></Link>
        </div>
        <Card className="p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase">Student</th>
                <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase hidden sm:table-cell">Event</th>
                <th className="px-5 py-3 text-center text-xs font-bold text-slate-400 uppercase">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {data.recentRegs.map((r) => (
                <tr key={r._id} className="hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors">
                  <td className="px-5 py-3 font-semibold text-slate-800 dark:text-white">{r.name || r.userId?.name}</td>
                  <td className="px-5 py-3 text-slate-500 text-xs hidden sm:table-cell">{r.eventId?.name || 'Event'}</td>
                  <td className="px-5 py-3 text-center">
                    <Badge variant={r.status === 'absent' ? 'warning' : 'success'}>
                      {['pending', 'approved'].includes(r.status) ? 'registered' : (r.status || 'registered')}
                    </Badge>
                  </td>
                </tr>
              ))}
              {data.recentRegs.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-5 py-8 text-center text-slate-400 text-xs">No registrations yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
};

export default AdminDashboard;
