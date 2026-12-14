import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineCalendar, HiOutlineUsers, HiOutlineCog6Tooth,
  HiOutlineShieldCheck, HiOutlineClipboardDocumentList,
  HiOutlinePlusCircle, HiOutlineEnvelope, HiArrowRight, HiLockClosed,
  HiOutlineChartBar, HiOutlineAcademicCap,
} from 'react-icons/hi2';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { StatCard, QuickAction } from '../../components/ui/DashboardCards';
import { getAllUsers } from '../../api/user.service';
import { getAnalyticsOverview } from '../../api/services';

const SuperAdminDashboard = () => {
  const { user } = useAuth();
  const [data, setData] = useState({
    totalUsers: 0,
    totalEvents: 0,
    adminCount: 0,
    totalRegistrations: 0,
    recentUsers: [],
  });

  const loadDashboard = useCallback(async () => {
    const [overviewRes, usersRes, adminRes] = await Promise.allSettled([
      getAnalyticsOverview(),
      getAllUsers({ limit: 5 }),
      getAllUsers({ role: 'admin', limit: 1 }),
    ]);
    const ov = overviewRes.status === 'fulfilled' ? overviewRes.value.data.data : {};
    const recentUsers = usersRes.status === 'fulfilled' ? usersRes.value.data.data || [] : [];
    const adminCount = adminRes.status === 'fulfilled' ? adminRes.value.data.total || 0 : 0;
    setData({
      totalUsers: ov.totalUsers ?? 0,
      totalEvents: ov.totalEvents ?? 0,
      adminCount,
      totalRegistrations: ov.totalRegistrations ?? 0,
      recentUsers,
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
    { label: 'Total Users', value: data.totalUsers, icon: HiOutlineUsers, gradient: 'from-primary to-secondary' },
    { label: 'Total Events', value: data.totalEvents, icon: HiOutlineCalendar, gradient: 'from-secondary to-accent' },
    { label: 'Admin Accounts', value: data.adminCount, icon: HiOutlineShieldCheck, gradient: 'from-amber-400 to-rose-500' },
    { label: 'Registrations', value: data.totalRegistrations, icon: HiOutlineClipboardDocumentList, gradient: 'from-emerald-400 to-teal-500' },
  ];

  const actions = [
    { title: 'User Management', desc: 'Manage users, roles, stats & badges', to: '/dashboard/superadmin/users', icon: HiOutlineUsers, gradient: 'from-primary to-secondary' },
    { title: 'Certificates', desc: 'Issue, edit & revoke verifiable certificates', to: '/dashboard/superadmin/certificates', icon: HiOutlineAcademicCap, gradient: 'from-teal-500 to-emerald-600' },
    { title: 'Site Content & Settings', desc: 'Edit public landing, contact & global rules', to: '/dashboard/superadmin/settings', icon: HiOutlineCog6Tooth, gradient: 'from-slate-600 to-slate-800' },
    { title: 'Create Event', desc: 'Schedule a new event', to: '/dashboard/events/create', icon: HiOutlinePlusCircle, gradient: 'from-secondary to-accent' },
    { title: 'Manage Events', desc: 'Edit, delete, publish events', to: '/dashboard/admin/events', icon: HiOutlineCalendar, gradient: 'from-violet-500 to-purple-600' },
    { title: 'Registrations', desc: 'View registered students & export CSV', to: '/dashboard/admin/registrations', icon: HiOutlineClipboardDocumentList, gradient: 'from-rose-500 to-pink-500' },
    { title: 'Contact Inquiries', desc: 'Review & respond to visitor inquiries', to: '/dashboard/admin/messages', icon: HiOutlineEnvelope, gradient: 'from-amber-500 to-orange-500' },
  ];

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-2xl bg-slate-900 text-white border border-slate-800 shadow-2xl"
      >
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(148,163,184,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.2) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-primary/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 p-7 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[11px] font-bold uppercase tracking-wider border border-amber-500/25">
                <HiOutlineShieldCheck className="w-3.5 h-3.5" /> Super Admin
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 text-slate-300 text-[11px] font-semibold border border-white/10">
                <HiLockClosed className="w-3 h-3 text-amber-400" /> Locked Authority
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300">
                  Executive Command Center
                </span>
              </h1>
              <p className="text-slate-400 text-sm leading-relaxed max-w-xl">
                Central governance for Coders Club GPREC. Oversee user roles, public website sections, events, registrations, and real-time platform settings.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/dashboard/superadmin/users"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:opacity-95 text-white text-sm font-bold shadow-lg shadow-amber-500/20 transition-all"
              >
                <HiOutlineUsers className="w-4 h-4" /> Manage Users <HiArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/dashboard/superadmin/settings"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-sm font-semibold transition-all"
              >
                <HiOutlineCog6Tooth className="w-4 h-4 text-slate-300" /> Site Content &amp; Settings
              </Link>
              <Link
                to="/dashboard/analytics"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-sm font-semibold transition-all"
              >
                <HiOutlineChartBar className="w-4 h-4 text-slate-300" /> Analytics
              </Link>
            </div>
          </div>

          <div className="lg:w-72 shrink-0 rounded-xl bg-slate-950/75 border border-slate-800/90 p-5 space-y-3.5 backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Platform Status
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Operational
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left">
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <p className="text-[10px] font-semibold uppercase text-slate-400">Admins</p>
                <p className="text-lg font-extrabold text-white mt-0.5">{data.adminCount}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/5">
                <p className="text-[10px] font-semibold uppercase text-slate-400">Events</p>
                <p className="text-lg font-extrabold text-white mt-0.5">{data.totalEvents}</p>
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>{user?.department || 'Faculty'}</span>
              <span>{todayLabel}</span>
            </div>
          </div>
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
          <h3 className="text-base font-bold text-slate-800 dark:text-white">Recent Users</h3>
          <Link to="/dashboard/superadmin/users" className="text-sm text-primary font-semibold hover:underline flex items-center gap-1">View All <HiArrowRight className="w-4 h-4" /></Link>
        </div>
        <Card className="p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase">Name</th>
                <th className="px-5 py-3 text-center text-xs font-bold text-slate-400 uppercase">Role</th>
                <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Dept</th>
                <th className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase hidden lg:table-cell">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {data.recentUsers.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors">
                  <td className="px-5 py-3 font-semibold text-slate-800 dark:text-white">{u.name}</td>
                  <td className="px-5 py-3 text-center"><Badge variant={u.role === 'admin' ? 'primary' : u.role === 'member' ? 'success' : 'secondary'}>{u.role}</Badge></td>
                  <td className="px-5 py-3 text-slate-500 text-xs hidden md:table-cell">{u.department}</td>
                  <td className="px-5 py-3 text-slate-500 text-xs hidden lg:table-cell">{new Date(u.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
              {data.recentUsers.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-slate-400 text-xs">No users found yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
};

export default SuperAdminDashboard;
