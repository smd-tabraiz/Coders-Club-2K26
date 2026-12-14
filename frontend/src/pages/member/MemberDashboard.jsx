import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineCalendar, HiOutlineTrophy, HiOutlineUsers, HiOutlineChartBar,
  HiOutlineUserGroup, HiOutlinePhoto, HiOutlineEye, HiOutlineClipboardDocumentList,
} from 'react-icons/hi2';
import { useNotifications } from '../../context/NotificationContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { StatCard, QuickAction } from '../../components/ui/DashboardCards';
import { getAnalyticsOverview } from '../../api/services';

const MemberDashboard = () => {
  const { notifications } = useNotifications();
  const [ov, setOv] = useState({ totalEvents: 0, totalRegistrations: 0, activeMembers: 0, totalMembers: 0 });
  const announcements = notifications.slice(0, 4);

  const loadOverview = useCallback(async () => {
    try {
      const res = await getAnalyticsOverview();
      if (res.data.data) setOv(res.data.data);
    } catch {
      // keep existing state on transient error
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadOverview();
    });
    return () => {
      active = false;
    };
  }, [loadOverview]);

  useSocketEvent('events:updated', loadOverview);
  useSocketEvent('registrations:updated', loadOverview);
  useSocketEvent('users:updated', loadOverview);
  useSocketEvent('stats:updated', loadOverview);

  const stats = [
    { label: 'Total Events', value: ov.totalEvents, icon: HiOutlineCalendar, gradient: 'from-primary to-secondary' },
    { label: 'Total Registrations', value: ov.totalRegistrations, icon: HiOutlineClipboardDocumentList, gradient: 'from-secondary to-accent' },
    { label: 'Active Members', value: ov.activeMembers, icon: HiOutlineUsers, gradient: 'from-emerald-400 to-teal-500' },
    { label: 'Total Members', value: ov.totalMembers, icon: HiOutlineTrophy, gradient: 'from-amber-400 to-orange-500' },
  ];

  const viewActions = [
    { title: 'View All Events', desc: 'Browse all club events (read-only)', to: '/dashboard/member/events', icon: HiOutlineEye, gradient: 'from-primary to-secondary' },
    { title: 'View Registrations', desc: 'See all student registrations', to: '/dashboard/member/registrations', icon: HiOutlineClipboardDocumentList, gradient: 'from-secondary to-accent' },
    { title: 'View Analytics', desc: 'Platform-wide stats & reports', to: '/dashboard/analytics', icon: HiOutlineChartBar, gradient: 'from-emerald-400 to-teal-500' },
    { title: 'Teams', desc: 'Add & manage team batches & coordinators', to: '/dashboard/teams', icon: HiOutlineUserGroup, gradient: 'from-violet-500 to-purple-600' },
    { title: 'Gallery', desc: 'Upload & manage event domain photos', to: '/dashboard/gallery', icon: HiOutlinePhoto, gradient: 'from-pink-500 to-rose-500' },
  ];

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-8 rounded-2xl bg-gradient-to-tr from-slate-900 via-emerald-900/30 to-teal-900/30 text-white relative overflow-hidden shadow-xl border border-emerald-500/20"
      >
        <div className="absolute right-6 bottom-0 text-[10rem] font-black opacity-5 select-none leading-none">👁</div>
        <div className="relative z-10 max-w-xl space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold uppercase tracking-wider border border-emerald-500/30 mb-2">
            <HiOutlineEye className="w-4 h-4" /> Club Member Workspace
          </div>
          <h1 className="text-3xl font-extrabold">Club Operations Hub</h1>
          <p className="text-slate-300 text-sm">Browse all club events, student registrations, analytics, and manage Teams &amp; Gallery media in real time.</p>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((s, i) => <StatCard key={s.label} {...s} delay={i * 0.06} />)}
      </div>

      <div>
        <h3 className="text-base font-bold text-slate-800 dark:text-white mb-4">Workspace Links</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {viewActions.map(a => <QuickAction key={a.title} {...a} />)}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-800 dark:text-white">Latest Announcements</h3>
          <Link to="/dashboard/notifications" className="text-xs text-primary font-semibold hover:underline">
            View All
          </Link>
        </div>
        <Card className="space-y-3">
          {announcements.map((a) => (
            <Link
              key={a._id}
              to={a.link || '/dashboard/notifications'}
              className="flex items-start justify-between pb-3 last:pb-0 last:border-b-0 border-b border-slate-200/20 gap-3 hover:opacity-90 transition-opacity"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-800 dark:text-white line-clamp-1">{a.title || a.message}</p>
                {a.title && <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{a.message}</p>}
                <p className="text-[11px] text-slate-400 mt-1">{new Date(a.createdAt).toLocaleDateString()}</p>
              </div>
              <Badge variant={a.type === 'event' ? 'primary' : 'secondary'}>{a.type}</Badge>
            </Link>
          ))}
          {announcements.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-4">No announcements yet.</p>
          )}
        </Card>
      </div>
    </div>
  );
};

export default MemberDashboard;
