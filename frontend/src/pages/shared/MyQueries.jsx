import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  HiChatBubbleLeftRight,
  HiCheckCircle,
  HiClock,
  HiEnvelope,
} from 'react-icons/hi2';
import { getMyContactMessages } from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';

const queryStatusBadge = (status) => {
  if (status === 'resolved') return { label: 'Resolved', variant: 'success' };
  if (status === 'read') return { label: 'Reviewed', variant: 'primary' };
  return { label: 'Pending', variant: 'warning' };
};

const MyQueries = () => {
  const [queries, setQueries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMyQueries = useCallback(async () => {
    try {
      const res = await getMyContactMessages();
      setQueries(res.data?.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your queries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadMyQueries();
    });
    return () => {
      active = false;
    };
  }, [loadMyQueries]);

  useSocketEvent('contact:updated', loadMyQueries);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-8 select-none max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
            <HiChatBubbleLeftRight className="text-primary" /> My Queries &amp; Responses
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track inquiries you submitted and view replies from club admins in real time.
          </p>
        </div>
        <Link
          to="/dashboard/contact"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-xs sm:text-sm shadow-lg shadow-primary/25 hover:opacity-95 transition-all self-start sm:self-auto"
        >
          <HiEnvelope className="w-4 h-4" />
          New Query
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      {queries.length === 0 ? (
        <Card className="py-16 text-center space-y-3">
          <HiChatBubbleLeftRight className="w-12 h-12 mx-auto text-slate-400 opacity-50" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            You haven&apos;t submitted any queries yet.
          </p>
          <p className="text-xs text-slate-500">
            Need help or have a question? Send an inquiry via the Contact page.
          </p>
          <div className="pt-2">
            <Link
              to="/dashboard/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:opacity-90 transition-opacity"
            >
              <HiEnvelope className="w-4 h-4" /> Go to Contact Page
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {queries.map((q) => {
            const badge = queryStatusBadge(q.status);
            return (
              <Card
                key={q._id}
                className="flex flex-col justify-between gap-4 border border-slate-200/10"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-bold text-slate-800 dark:text-white text-base">
                      {q.subject}
                    </h3>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {q.message}
                  </p>

                  {q.adminNotes ? (
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-1.5">
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <HiCheckCircle className="w-4 h-4 shrink-0" /> Admin Response
                      </p>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {q.adminNotes}
                      </p>
                      {q.respondedAt && (
                        <p className="text-[10px] text-slate-400">
                          Replied on {new Date(q.respondedAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-amber-600 dark:text-amber-400 italic">
                      Awaiting admin response...
                    </p>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-3 border-t border-slate-200/10">
                  <HiClock className="w-3.5 h-3.5" />
                  Submitted {q.createdAt ? new Date(q.createdAt).toLocaleString() : '—'}
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyQueries;
