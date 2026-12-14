import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  HiAcademicCap,
  HiArrowDownTray,
  HiMagnifyingGlass,
  HiCalendarDays,
  HiUserGroup,
} from 'react-icons/hi2';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { getMyCertificates, downloadCertificateFile } from '../../api/services';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';

const MyCertificates = () => {
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'own' | 'team'
  const [error, setError] = useState('');

  const loadCertificates = useCallback(async () => {
    try {
      const res = await getMyCertificates();
      setCertificates(res.data?.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your certificates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadCertificates();
    });
    return () => {
      active = false;
    };
  }, [loadCertificates]);

  useSocketEvent('certificates:updated', loadCertificates);

  const handleDownload = async (cert) => {
    setDownloadingId(cert._id);
    try {
      await downloadCertificateFile(cert._id, cert.fileName || `${cert.title || 'certificate'}.pdf`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download certificate');
    } finally {
      setDownloadingId(null);
    }
  };

  const ownCount = certificates.filter((c) => !c.isTeamMemberCopy).length;
  const teamCount = certificates.filter((c) => c.isTeamMemberCopy).length;

  const filtered = certificates.filter((c) => {
    if (filterTab === 'own' && c.isTeamMemberCopy) return false;
    if (filterTab === 'team' && !c.isTeamMemberCopy) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      c.title?.toLowerCase().includes(q) ||
      c.fileName?.toLowerCase().includes(q) ||
      c.recipientName?.toLowerCase().includes(q) ||
      c.teamName?.toLowerCase().includes(q) ||
      c.eventId?.name?.toLowerCase().includes(q)
    );
  });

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
          <HiAcademicCap className="text-primary" /> My Certificates
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Download your event certificates directly — Team Leaders can also download all team members&apos; certificates here.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-4 max-w-lg">
        <Card className="text-center py-3">
          <p className="text-2xl font-black text-primary">{certificates.length}</p>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">Total</p>
        </Card>
        <Card className="text-center py-3">
          <p className="text-2xl font-black text-emerald-500">{ownCount}</p>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">Personal</p>
        </Card>
        <Card className="text-center py-3">
          <p className="text-2xl font-black text-amber-500">{teamCount}</p>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">Team Copies</p>
        </Card>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search by event, title, member, or team..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full py-2.5 pl-11 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
          <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        </div>

        <div className="flex gap-2">
          {[
            { id: 'all', label: `All (${certificates.length})` },
            { id: 'own', label: `Mine (${ownCount})` },
            { id: 'team', label: `Team Members (${teamCount})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                filterTab === t.id
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Certificates Grid */}
      {filtered.length === 0 ? (
        <Card className="py-16 text-center space-y-2 border border-slate-200/10">
          <HiAcademicCap className="w-12 h-12 mx-auto text-slate-400 opacity-40" />
          <p className="text-slate-600 dark:text-slate-300 font-bold text-sm">
            No certificates available yet
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Once an admin issues or distributes certificates for an event you attended (or led as a Team Leader), they will appear here automatically for download.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((cert, idx) => (
            <motion.div
              key={cert._id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
            >
              <Card className="h-full flex flex-col justify-between gap-4 border border-slate-200/10">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-slate-800 dark:text-white text-base leading-snug">
                        {cert.title}
                      </h3>
                      {cert.fileName && (
                        <p className="text-xs font-mono text-primary mt-0.5 truncate">
                          {cert.fileName}
                        </p>
                      )}
                    </div>
                    <Badge variant={cert.isTeamMemberCopy ? 'warning' : 'success'}>
                      {cert.isTeamMemberCopy ? 'Team Member' : 'Personal'}
                    </Badge>
                  </div>

                  <div className="space-y-1 text-xs text-slate-500">
                    <p className="flex items-center gap-2">
                      <HiCalendarDays className="w-4 h-4 text-primary flex-shrink-0" />
                      <span>
                        <strong>Event:</strong> {cert.eventId?.name || 'Coders Club GPREC'}
                      </span>
                    </p>
                    {(cert.recipientName || cert.teamName) && (
                      <p className="flex items-center gap-2">
                        <HiUserGroup className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                        <span>
                          <strong>Participant:</strong> {cert.recipientName || cert.userId?.name || '—'}
                          {cert.teamName ? ` (Team ${cert.teamName})` : ''}
                        </span>
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Issued: {cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString() : '—'}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={downloadingId === cert._id}
                  onClick={() => handleDownload(cert)}
                  className="w-full"
                >
                  <HiArrowDownTray className="w-4 h-4 mr-1.5" />
                  Download Certificate
                </Button>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyCertificates;
