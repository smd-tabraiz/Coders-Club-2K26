import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotifications } from '../../context/NotificationContext';
import { HiOutlineBell, HiCheck, HiArrowRight } from 'react-icons/hi2';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

const typeVariant = (type) => {
  if (type === 'event') return 'primary';
  if (type === 'result' || type === 'certificate') return 'success';
  if (type === 'warning') return 'warning';
  return 'secondary';
};

const Notifications = () => {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [filter, setFilter] = useState('all');

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'event') return n.type === 'event';
    if (filter === 'announcement') return n.type === 'announcement' || n.type === 'general';
    return true;
  });

  return (
    <div className="space-y-8 select-none max-w-3xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">Notifications &amp; Announcements</h1>
          <p className="text-sm text-slate-500">Stay up to date with newly released events, announcements, and club updates</p>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllAsRead} className="text-xs">
            <HiCheck /> Mark all read
          </Button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `All (${notifications.length})` },
          { id: 'unread', label: `Unread (${unreadCount})` },
          { id: 'event', label: 'Events' },
          { id: 'announcement', label: 'Announcements' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filter === tab.id
                ? 'bg-primary text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications list */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="text-center py-20 glass rounded-2xl border border-slate-200/10">
            <p className="text-slate-500 font-medium">No notifications found.</p>
          </div>
        ) : (
          filtered.map((notif) => (
            <Card
              key={notif._id}
              onClick={() => !notif.read && markAsRead(notif._id)}
              className={`flex items-start gap-4 p-5 cursor-pointer border border-slate-200/10 ${
                !notif.read ? 'bg-primary/5 dark:bg-primary/5' : 'opacity-85'
              }`}
            >
              <div
                className={`p-2.5 rounded-lg text-lg flex-shrink-0 ${
                  !notif.read ? 'bg-primary/10 text-primary' : 'bg-slate-100 dark:bg-slate-950 text-slate-400'
                }`}
              >
                <HiOutlineBell />
              </div>
              <div className="flex-1 space-y-1.5 text-left min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={typeVariant(notif.type)}>{notif.type || 'general'}</Badge>
                  {notif.title && (
                    <h3 className="text-sm font-bold text-slate-800 dark:text-white">{notif.title}</h3>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-snug">{notif.message}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-slate-400 font-medium">
                    {new Date(notif.createdAt).toLocaleString()}
                  </p>
                  {notif.link && (
                    <Link
                      to={notif.link}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!notif.read) markAsRead(notif._id);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                    >
                      {notif.type === 'event' ? 'View Event' : 'View Details'} <HiArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </div>
              {!notif.read && (
                <div className="w-2.5 h-2.5 rounded-full bg-primary flex-shrink-0 mt-2" />
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

export default Notifications;
