import { useState } from 'react';
import { Outlet, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { HiOutlineMegaphone, HiXMark, HiArrowRight } from 'react-icons/hi2';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import Sidebar from './Sidebar';
import SuperAdminNavbar from '../../pages/superadmin/SuperAdminNavbar';
import AdminNavbar from '../../pages/admin/AdminNavbar';
import MemberNavbar from '../../pages/member/MemberNavbar';
import StudentNavbar from '../../pages/student/StudentNavbar';
import Badge from '../ui/Badge';

const ROLE_NAVBAR = {
  superadmin: SuperAdminNavbar,
  admin: AdminNavbar,
  member: MemberNavbar,
  student: StudentNavbar,
};

const DashboardLayout = () => {
  const { user } = useAuth();
  const { liveAlert, dismissLiveAlert, markAsRead } = useNotifications();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const toggleMobileSidebar = () => setMobileSidebarOpen(!mobileSidebarOpen);

  const RoleNavbar = ROLE_NAVBAR[user?.role] || StudentNavbar;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex transition-colors duration-300">
      {/* Sidebar for Desktop */}
      <Sidebar isOpen={sidebarOpen} toggleSidebar={toggleSidebar} />

      {/* Mobile Sidebar Overlay with Backdrop */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-40 md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={toggleMobileSidebar}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25 }}
              className="relative z-10 w-[260px]"
            >
              <Sidebar isOpen={true} isMobile toggleSidebar={toggleMobileSidebar} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Pane */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-screen transition-all duration-300 ${
          sidebarOpen ? 'md:pl-[260px]' : 'md:pl-[80px]'
        }`}
      >
        <RoleNavbar onMobileToggle={toggleMobileSidebar} />

        {/* Real-time Event & Announcement Toast */}
        <AnimatePresence>
          {liveAlert && (
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.96 }}
              className="fixed top-24 right-4 sm:right-6 z-40 w-[calc(100vw-2rem)] max-w-md glass rounded-2xl border border-primary/40 shadow-2xl p-4"
            >
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-primary/15 text-primary flex-shrink-0">
                  <HiOutlineMegaphone className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant={liveAlert.type === 'event' ? 'primary' : 'secondary'}>
                      {liveAlert.type === 'event' ? 'New Event' : liveAlert.type || 'Announcement'}
                    </Badge>
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-white leading-snug">
                    {liveAlert.title || 'New Club Update'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-300 mt-1 line-clamp-2">
                    {liveAlert.message}
                  </p>
                  <div className="mt-2.5 flex items-center gap-3">
                    <Link
                      to={liveAlert.link || '/dashboard/notifications'}
                      onClick={() => {
                        if (liveAlert._id) markAsRead(liveAlert._id);
                        dismissLiveAlert();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                    >
                      {liveAlert.type === 'event' ? 'View Event' : 'Open'} <HiArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissLiveAlert}
                  aria-label="Dismiss announcement"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/30 cursor-pointer"
                >
                  <HiXMark className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 p-4 sm:p-6 md:p-8 overflow-y-auto overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
