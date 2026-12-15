import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HiWrenchScrewdriver } from 'react-icons/hi2';
import { getPublicSettings } from '../../api/services';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import UnderConstruction from './UnderConstruction';

const MaintenanceGate = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [settings, setSettings] = useState(() => {
    try {
      const cached = localStorage.getItem('cc_public_settings');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });

  const applySettings = useCallback((data) => {
    if (!data) return;
    setSettings(data);
    try {
      localStorage.setItem('cc_public_settings', JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const loadSettings = useCallback(() => {
    getPublicSettings()
      .then((res) => {
        if (res.data?.data) applySettings(res.data.data);
      })
      .catch(() => {
        // fail-open if transient network error
      });
  }, [applySettings]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useSocketEvent('settings:updated', (payload) => {
    if (payload?.settings) {
      applySettings(payload.settings);
    } else {
      loadSettings();
    }
  });

  const isMaintenanceOn = Boolean(settings?.underConstruction);
  const isPrivileged = ['admin', 'superadmin'].includes(user?.role);
  const isAuthBypassRoute =
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/forgot-password') ||
    location.pathname.startsWith('/reset-password');

  if (isMaintenanceOn && !isPrivileged && !isAuthBypassRoute) {
    return <UnderConstruction settings={settings} user={user} onLogout={logout} />;
  }

  return (
    <>
      {isMaintenanceOn && isPrivileged && (
        <div className="sticky top-0 z-[60] w-full bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-bold flex flex-wrap items-center justify-center gap-3 shadow-sm">
          <span className="inline-flex items-center gap-1.5">
            <HiWrenchScrewdriver className="w-4 h-4" />
            Application Under Construction mode is ACTIVE — public visitors and students see the maintenance page.
          </span>
          <Link
            to="/dashboard/admin/settings"
            className="underline hover:opacity-80 font-extrabold"
          >
            Manage in Site Settings
          </Link>
        </div>
      )}
      {children}
    </>
  );
};

export default MaintenanceGate;
