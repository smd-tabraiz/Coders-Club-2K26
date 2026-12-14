import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  getNotifications,
  markAsRead as markNotificationRead,
  markAllAsRead as markAllNotificationsRead,
} from '../api/services';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';

const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveAlert, setLiveAlert] = useState(null);
  const dismissTimerRef = useRef(null);

  const dismissLiveAlert = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setLiveAlert(null);
  }, []);

  const showLiveAlert = useCallback((item) => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }
    setLiveAlert(item);
    dismissTimerRef.current = setTimeout(() => {
      setLiveAlert(null);
      dismissTimerRef.current = null;
    }, 9000);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await getNotifications();
      const list = res.data.data || [];
      setNotifications(list);
      setUnreadCount(res.data.unreadCount ?? list.filter((n) => !n.read).length);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;

    const loadInitial = async () => {
      try {
        const res = await getNotifications();
        if (!active) return;
        const list = res.data.data || [];
        setNotifications(list);
        setUnreadCount(res.data.unreadCount ?? list.filter((n) => !n.read).length);
      } catch {
        if (!active) return;
        setNotifications([]);
        setUnreadCount(0);
      }
    };

    const handleWindowFocus = () => {
      if (active) loadInitial();
    };

    loadInitial();
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      active = false;
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [user]);

  useEffect(() => {
    if (!user || !socket) return undefined;

    const handleNewNotification = (payload) => {
      if (!payload) return;
      setNotifications((prev) => {
        const alreadyExists = prev.some((n) => n._id === payload._id);
        if (alreadyExists) return prev;
        const next = [payload, ...prev];
        setUnreadCount(next.filter((n) => !n.read).length);
        return next;
      });
      showLiveAlert(payload);
    };

    const handleNotificationsUpdated = () => {
      fetchNotifications();
    };

    socket.on('notification:new', handleNewNotification);
    socket.on('notifications:updated', handleNotificationsUpdated);
    socket.on('connect', handleNotificationsUpdated);

    return () => {
      socket.off('notification:new', handleNewNotification);
      socket.off('notifications:updated', handleNotificationsUpdated);
      socket.off('connect', handleNotificationsUpdated);
    };
  }, [user, socket, showLiveAlert, fetchNotifications]);

  const markAsRead = async (id) => {
    try {
      await markNotificationRead(id);
      await fetchNotifications();
    } catch {
      // ignore failed mark-as-read
    }
  };

  const markAllAsRead = async () => {
    try {
      await markAllNotificationsRead();
      await fetchNotifications();
    } catch {
      // ignore failed mark-all-read
    }
  };

  const activeNotifications = user ? notifications : [];
  const activeUnreadCount = user ? unreadCount : 0;
  const activeLiveAlert = user ? liveAlert : null;

  return (
    <NotificationContext.Provider
      value={{
        notifications: activeNotifications,
        unreadCount: activeUnreadCount,
        liveAlert: activeLiveAlert,
        dismissLiveAlert,
        markAsRead,
        markAllAsRead,
        fetchNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useNotifications = () => useContext(NotificationContext);
