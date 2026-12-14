import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  HiBell,
  HiCheckCircle,
  HiPaperAirplane,
  HiTrash,
  HiPencilSquare,
} from 'react-icons/hi2';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import {
  sendNotification,
  getSentBroadcasts,
  updateBroadcast,
  deleteBroadcast,
} from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';

const TYPES = ['general', 'event', 'result', 'announcement', 'warning'];
const TARGETS = ['All Participants', 'All Members', 'All Admins', 'All of them'];

const AdminNotifications = () => {
  const [form, setForm] = useState({ title: '', message: '', type: 'general', target: 'All of them' });
  const [sent, setSent] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ title: '', message: '', type: 'general' });
  const [savingEdit, setSavingEdit] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const res = await getSentBroadcasts();
      setHistory(res.data?.data || []);
    } catch {
      // ignore initial empty load issues
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadHistory();
    });
    return () => {
      active = false;
    };
  }, [loadHistory]);

  useSocketEvent('notifications:updated', loadHistory);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSend = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) return;

    setLoading(true);
    setError('');
    try {
      const res = await sendNotification(form);
      setSent(true);
      setSentCount(Number(res.data?.count) || 0);
      setForm({ title: '', message: '', type: 'general', target: 'All of them' });
      await loadHistory();
      setTimeout(() => setSent(false), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send notification. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (item) => {
    setEditing(item);
    setEditForm({
      title: item.title || '',
      message: item.message || '',
      type: item.type || 'general',
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    const key = editing.broadcastId || editing._id;
    setSavingEdit(true);
    try {
      await updateBroadcast(key, editForm);
      setEditing(null);
      await loadHistory();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update broadcast');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (item) => {
    const key = item.broadcastId || item._id;
    if (!window.confirm('Delete this broadcast for all recipients?')) return;
    try {
      await deleteBroadcast(key);
      setHistory((prev) => prev.filter((n) => (n.broadcastId || n._id) !== key));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete broadcast');
    }
  };

  const typeColor = (type) => {
    switch (type) {
      case 'event':
        return 'primary';
      case 'result':
        return 'success';
      case 'warning':
        return 'warning';
      case 'announcement':
        return 'secondary';
      default:
        return 'secondary';
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
          <HiBell className="text-primary" /> Announcements &amp; Notifications
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Broadcast announcements in real time via Socket.IO, or edit and recall previously sent notices.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card>
          <h3 className="font-bold text-slate-800 dark:text-white mb-5 text-base">Compose Notification</h3>
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
              {error}
            </div>
          )}
          <form onSubmit={handleSend} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Title</label>
              <input
                type="text"
                name="title"
                value={form.title}
                onChange={handleChange}
                placeholder="e.g. Hackathon Registration Open"
                required
                className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Message</label>
              <textarea
                name="message"
                value={form.message}
                onChange={handleChange}
                rows={4}
                placeholder="Type your announcement here..."
                required
                className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Type</label>
                <select
                  name="type"
                  value={form.type}
                  onChange={handleChange}
                  className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm capitalize"
                >
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Send To</label>
                <select
                  name="target"
                  value={form.target}
                  onChange={handleChange}
                  className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                >
                  {TARGETS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-primary to-secondary text-white font-bold rounded-xl shadow-lg shadow-primary/30 hover:shadow-xl transition-all disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              <HiPaperAirplane className="w-5 h-5" /> {loading ? 'Sending...' : 'Send Live Notification'}
            </motion.button>

            {sent && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 text-emerald-500 font-semibold text-sm justify-center"
              >
                <HiCheckCircle className="w-5 h-5" /> Broadcast pushed live to {sentCount} recipient(s)!
              </motion.div>
            )}
          </form>
        </Card>

        <div className="space-y-4">
          <h3 className="font-bold text-slate-800 dark:text-white text-base">Sent Broadcasts ({history.length})</h3>
          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {loadingHistory ? (
              <div className="py-12 text-center text-slate-400 text-sm">Loading sent broadcasts...</div>
            ) : history.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <HiBell className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No announcements sent yet</p>
              </div>
            ) : (
              history.map((n, idx) => (
                <motion.div
                  key={n.broadcastId || n._id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.03 }}
                >
                  <Card className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <p className="font-bold text-slate-800 dark:text-white text-sm">{n.title}</p>
                          <Badge variant={typeColor(n.type)}>{n.type}</Badge>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed whitespace-pre-wrap">{n.message}</p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(n)}
                          className="p-1.5 rounded-lg hover:bg-primary/10 text-primary transition-colors cursor-pointer"
                          title="Edit broadcast for all recipients"
                        >
                          <HiPencilSquare className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(n)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500 transition-colors cursor-pointer"
                          title="Delete broadcast for all recipients"
                        >
                          <HiTrash className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1.5 border-t border-slate-200/10">
                      <span>
                        {n.target || 'Club Broadcast'} · {n.recipientCount || 1} recipient(s)
                      </span>
                      <span>{n.createdAt ? new Date(n.createdAt).toLocaleString() : '—'}</span>
                    </div>
                  </Card>
                </motion.div>
              ))
            )}
          </div>
        </div>
      </div>

      <Modal isOpen={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Broadcast">
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Title</label>
            <input
              type="text"
              value={editForm.title}
              onChange={(e) => setEditForm((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Type</label>
            <select
              value={editForm.type}
              onChange={(e) => setEditForm((prev) => ({ ...prev, type: e.target.value }))}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50 capitalize"
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Message</label>
            <textarea
              value={editForm.message}
              onChange={(e) => setEditForm((prev) => ({ ...prev, message: e.target.value }))}
              rows={4}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
              required
            />
          </div>
          <Button type="submit" variant="primary" loading={savingEdit} className="w-full py-3">
            Update Broadcast
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default AdminNotifications;
