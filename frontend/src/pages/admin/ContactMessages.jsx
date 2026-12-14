import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  HiEnvelope,
  HiMagnifyingGlass,
  HiTrash,
  HiCheckCircle,
  HiClock,
} from 'react-icons/hi2';
import {
  getContactMessages,
  updateContactMessage,
  deleteContactMessage,
} from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';

const statusVariant = (status) => {
  if (status === 'resolved') return 'success';
  if (status === 'read') return 'primary';
  return 'warning';
};

const ContactMessages = () => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selected, setSelected] = useState(null);
  const [editStatus, setEditStatus] = useState('new');
  const [adminNotes, setAdminNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadMessages = useCallback(async () => {
    try {
      const res = await getContactMessages();
      setMessages(res.data?.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load contact inquiries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadMessages();
    });
    return () => {
      active = false;
    };
  }, [loadMessages]);

  useSocketEvent('contact:updated', loadMessages);

  const openManageModal = (msg) => {
    setSelected(msg);
    setEditStatus(msg.status || 'new');
    setAdminNotes(msg.adminNotes || '');
  };

  const handleSaveUpdate = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await updateContactMessage(selected._id, {
        status: editStatus,
        adminNotes,
      });
      const updated = res.data?.data;
      if (updated) {
        setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
      }
      setSelected(null);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update inquiry');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this contact inquiry permanently?')) return;
    try {
      await deleteContactMessage(id);
      setMessages((prev) => prev.filter((m) => m._id !== id));
      if (selected?._id === id) setSelected(null);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete inquiry');
    }
  };

  const filtered = messages.filter((m) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      m.name?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q) ||
      m.subject?.toLowerCase().includes(q) ||
      m.message?.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || (m.status || 'new') === statusFilter;
    return matchSearch && matchStatus;
  });

  const counts = {
    total: messages.length,
    unread: messages.filter((m) => !m.status || m.status === 'new').length,
    resolved: messages.filter((m) => m.status === 'resolved').length,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
          <HiEnvelope className="text-primary" /> Contact Inquiries
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Review messages submitted through the landing page and dashboard contact portal.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-3 gap-4 max-w-lg">
        {[
          { label: 'Total Messages', value: counts.total, color: 'text-slate-800 dark:text-white' },
          { label: 'New / Unread', value: counts.unread, color: 'text-amber-500' },
          { label: 'Resolved', value: counts.resolved, color: 'text-emerald-500' },
        ].map((s) => (
          <Card key={s.label} className="text-center py-3">
            <p className={`text-2xl font-black ${s.color}`}>{s.value}</p>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">{s.label}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search sender, email, subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full py-2.5 pl-11 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
          <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Status</option>
          <option value="new">New</option>
          <option value="read">Read</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <Card className="py-16 text-center text-slate-400">
          <HiEnvelope className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="font-semibold">No contact inquiries found.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((msg, idx) => (
            <motion.div
              key={msg._id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
            >
              <Card className="h-full flex flex-col justify-between gap-4 border border-slate-200/10">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-800 dark:text-white text-base line-clamp-1">
                        {msg.subject}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        From <strong className="text-slate-700 dark:text-slate-200">{msg.name}</strong> ({msg.email})
                      </p>
                    </div>
                    <Badge variant={statusVariant(msg.status)}>{msg.status || 'new'}</Badge>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {msg.message}
                  </p>

                  {msg.adminNotes && (
                    <div className="p-3 rounded-xl bg-primary/5 border border-primary/15 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <p>
                        <span className="font-bold text-primary">Admin Response:</span> {msg.adminNotes}
                      </p>
                      {msg.respondedAt && (
                        <p className="text-[10px] text-slate-400">
                          Replied {new Date(msg.respondedAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200/10">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                    <HiClock className="w-3.5 h-3.5" />
                    {msg.createdAt ? new Date(msg.createdAt).toLocaleString() : '—'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => openManageModal(msg)}>
                      <HiCheckCircle className="w-4 h-4 mr-1" /> Update
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDelete(msg._id)}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete inquiry"
                    >
                      <HiTrash className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Manage Inquiry · ${selected?.subject || ''}`}
      >
        <form onSubmit={handleSaveUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Status</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
            >
              <option value="new">New</option>
              <option value="read">Read</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Response to User (sent to student&apos;s My Queries, Notifications &amp; Email)
            </label>
            <textarea
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              rows={4}
              placeholder="Write your reply to the student or user..."
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>
          <Button type="submit" variant="primary" loading={saving} className="w-full py-3">
            Send Response &amp; Save Status
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default ContactMessages;
