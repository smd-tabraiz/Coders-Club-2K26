import { NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { HiArrowRightOnRectangle, HiChevronLeft, HiChevronRight, HiXMark } from 'react-icons/hi2';
import { SUPERADMIN_MENU, SUPERADMIN_ROLE_CONFIG } from '../../pages/superadmin/superAdminMenu';
import { ADMIN_MENU, ADMIN_ROLE_CONFIG } from '../../pages/admin/adminMenu';
import { MEMBER_MENU, MEMBER_ROLE_CONFIG } from '../../pages/member/memberMenu';
import { STUDENT_MENU, STUDENT_ROLE_CONFIG } from '../../pages/student/studentMenu';
import ClubLogo from '../ui/ClubLogo';

const ROLE_SIDEBAR_MAP = {
  superadmin: { menu: SUPERADMIN_MENU, cfg: SUPERADMIN_ROLE_CONFIG },
  admin:      { menu: ADMIN_MENU,      cfg: ADMIN_ROLE_CONFIG },
  member:     { menu: MEMBER_MENU,     cfg: MEMBER_ROLE_CONFIG },
  student:    { menu: STUDENT_MENU,    cfg: STUDENT_ROLE_CONFIG },
};

const Sidebar = ({ isOpen, toggleSidebar, isMobile = false }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const role = user?.role || 'student';
  const { menu, cfg } = ROLE_SIDEBAR_MAP[role] || ROLE_SIDEBAR_MAP.student;

  const handleLogout = () => {
    logout();
    if (isMobile) toggleSidebar();
    navigate('/login');
  };

  return (
    <motion.aside
      animate={{ width: isMobile ? 260 : isOpen ? 260 : 80 }}
      transition={{ duration: 0.3, ease: 'easeInOut' }}
      className={`${
        isMobile
          ? 'flex w-[260px]'
          : 'hidden md:flex fixed left-0 top-0 z-30'
      } flex-col h-screen bg-slate-950 border-r border-slate-800/60 text-slate-400 shadow-2xl select-none overflow-hidden`}
    >
      {/* Brand + Collapse Toggle */}
      <div className={`flex items-center justify-between gap-2 h-[72px] border-b border-slate-800/60 flex-shrink-0 ${isOpen ? 'px-4' : 'px-2.5'}`}>
        <NavLink
          to="/"
          onClick={isMobile ? toggleSidebar : undefined}
          className="flex items-center gap-3 min-w-0"
        >
          <ClubLogo size={isOpen ? 'md' : 'sm'} className="transition-all" />
          <AnimatePresence>
            {isOpen && (
              <motion.div initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }} exit={{ opacity: 0, width: 0 }} className="overflow-hidden min-w-0">
                <p className="font-bold text-white text-sm whitespace-nowrap">Coders Club</p>
                <p className="text-[10px] text-slate-500 whitespace-nowrap">GPREC</p>
              </motion.div>
            )}
          </AnimatePresence>
        </NavLink>

        <button
          onClick={toggleSidebar}
          aria-label={isMobile ? 'Close menu' : isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          title={isMobile ? 'Close' : isOpen ? 'Collapse' : 'Expand'}
          className="flex-shrink-0 p-1.5 rounded-lg hover:bg-slate-800/70 text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          {isMobile ? (
            <HiXMark className="w-5 h-5" />
          ) : isOpen ? (
            <HiChevronLeft className="w-4 h-4" />
          ) : (
            <HiChevronRight className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-3 overflow-y-auto space-y-0.5">
        {menu.map((item, idx) => {
          if (item.label) {
            return (
              <AnimatePresence key={`label-${idx}`}>
                {isOpen ? (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="px-3 pt-4 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-600"
                  >
                    {item.label}
                  </motion.p>
                ) : (
                  <div key={`sep-${idx}`} className="my-2 border-t border-slate-800/50" />
                )}
              </AnimatePresence>
            );
          }

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={isMobile ? toggleSidebar : undefined}
              title={!isOpen ? item.name : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all duration-200 group ${
                  isActive
                    ? `bg-gradient-to-r ${cfg.gradient} text-white shadow-md`
                    : 'hover:bg-slate-800/60 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-white'}`} />
                  <AnimatePresence>
                    {isOpen && (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="text-sm whitespace-nowrap overflow-hidden"
                      >
                        {item.name}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Logout */}
      <div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-rose-500/10 hover:text-rose-400 text-slate-500 transition-all duration-200 cursor-pointer"
          title={!isOpen ? 'Logout' : undefined}
        >
          <HiArrowRightOnRectangle className="w-5 h-5 flex-shrink-0" />
          <AnimatePresence>
            {isOpen && (
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm whitespace-nowrap">
                Logout
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>
    </motion.aside>
  );
};

export default Sidebar;
