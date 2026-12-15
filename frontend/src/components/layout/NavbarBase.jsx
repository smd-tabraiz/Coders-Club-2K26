import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useNotifications } from '../../context/NotificationContext';
import {
  HiBars3,
  HiSun,
  HiMoon,
  HiBell,
  HiMagnifyingGlass,
  HiArrowLeft,
} from 'react-icons/hi2';
import Avatar from '../ui/Avatar';

const NavbarBase = ({
  onMobileToggle,
  title,
  searchPlaceholder = 'Search events, members...',
  showNotifications = true,
  roleLabel,
}) => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { unreadCount } = useNotifications();
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const handleGoBack = () => {
    const isDashboardHome =
      location.pathname === '/dashboard' || location.pathname === '/dashboard/';
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else if (!isDashboardHome) {
      navigate('/dashboard');
    } else {
      navigate('/');
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/dashboard/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  return (
    <header className="sticky top-0 z-20 w-full h-16 sm:h-20 px-4 sm:px-6 glass flex items-center justify-between border-b border-slate-200/20 dark:border-slate-800/10">
      {/* Left: Mobile Menu Toggle + Back Arrow + Role Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMobileToggle}
          aria-label="Open menu"
          className="p-2 -ml-2 rounded-lg hover:bg-slate-200/20 md:hidden dark:text-white cursor-pointer"
        >
          <HiBars3 className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={handleGoBack}
          aria-label="Go back"
          title="Go back"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer flex-shrink-0"
        >
          <HiArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back</span>
        </button>

        {title ? (
          <h2 className="hidden sm:block text-lg font-bold text-slate-800 dark:text-white truncate">
            {title}
          </h2>
        ) : null}
      </div>

      {/* Global Search Bar */}
      <form onSubmit={handleSearchSubmit} className="max-w-md w-full mx-4 relative hidden md:block">
        <input
          type="text"
          placeholder={searchPlaceholder}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full py-2.5 pl-12 pr-4 bg-slate-100 dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm transition-all"
        />
        <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
      </form>

      {/* Controls: Search (mobile), Mode, Notification, Profile */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        <Link
          to="/dashboard/search"
          aria-label="Search"
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors md:hidden"
        >
          <HiMagnifyingGlass className="w-5 h-5" />
        </Link>
        <button
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="p-2 sm:p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <HiSun className="w-5 h-5" /> : <HiMoon className="w-5 h-5" />}
        </button>

        {showNotifications && (
          <Link
            to="/dashboard/notifications"
            aria-label="Notifications"
            className="relative p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <HiBell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-950 animate-pulse">
                {unreadCount}
              </span>
            )}
          </Link>
        )}

        <Link to="/dashboard/profile" className="flex items-center gap-2 select-none cursor-pointer">
          <Avatar src={user?.photo} name={user?.name} size="sm" />
          <div className="hidden lg:block text-left">
            <p className="text-sm font-semibold text-slate-800 dark:text-white leading-tight">
              {user?.name || 'GPREC User'}
            </p>
            <p className="text-[10px] text-slate-500 capitalize">{roleLabel || user?.role || 'Member'}</p>
          </div>
        </Link>
      </div>
    </header>
  );
};

export default NavbarBase;
