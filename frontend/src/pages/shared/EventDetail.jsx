import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  HiArrowLeft,
  HiCalendarDays,
  HiMapPin,
  HiUserGroup,
  HiCurrencyRupee,
  HiArrowDownTray,
  HiShieldCheck,
  HiPencilSquare,
} from 'react-icons/hi2';
import { getEventById } from '../../api/event.service';
import { downloadRegistrationsCsv } from '../../api/registration.service';
import { formatYearLabel, formatRuleLabel } from '../../utils/eventFormatters';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';

const EventDetail = () => {
  const { id } = useParams();
  const { user, can } = useAuth();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [activeTab, setActiveTab] = useState('details');
  const [lightboxPoster, setLightboxPoster] = useState(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const loadEvent = useCallback(async () => {
    try {
      const res = await getEventById(id);
      setFetchError('');
      setEvent(res.data.data);
    } catch (err) {
      setFetchError(err.response?.data?.message || 'Unable to load event details.');
      setEvent(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadEvent();
    });
    return () => {
      active = false;
    };
  }, [loadEvent]);

  useSocketEvent('events:updated', loadEvent);
  useSocketEvent('registrations:updated', loadEvent);

  const teamConfig = event?.teamConfig || { mode: 'individual', minSize: 1, maxSize: 1 };
  const minSize = Math.max(1, Number(teamConfig.minSize) || 1);
  const maxSize = Math.max(minSize, Number(teamConfig.maxSize) || 1);
  const isTeamEvent = maxSize > 1 || teamConfig.mode !== 'individual';
  const constraints = useMemo(() => event?.teamConstraints || {}, [event]);
  const customFields = event?.studentFields?.customFields || [];

  const handleDownloadEventCsv = async () => {
    if (!event) return;
    setExportingCsv(true);
    try {
      const slug = (event.name || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await downloadRegistrationsCsv({ event: event._id }, `${slug}-registrations.csv`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to download registrations CSV');
    } finally {
      setExportingCsv(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-40">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="text-center py-20 space-y-3">
        <p className="text-rose-500 font-bold">{fetchError || 'Event not found.'}</p>
        <Link to="/dashboard/events" className="mt-4 inline-block text-primary font-semibold hover:underline">
          ← Back to Events
        </Link>
      </div>
    );
  }

  const isUpcoming = event.status === 'upcoming';
  const canExport = ['superadmin', 'admin', 'member'].includes(user?.role);
  const canEditEvent = Boolean(can?.editContent) || ['superadmin', 'admin'].includes(user?.role);

  const teamLabel =
    teamConfig.mode === 'individual'
      ? 'Individual (1)'
      : teamConfig.mode === 'fixed'
      ? `Fixed Team of ${minSize}`
      : `Team of ${minSize}–${maxSize}`;

  const hasCustomConstraints =
    (constraints.yearRules?.length || 0) > 0 ||
    (constraints.allowedBranches?.length || 0) > 0 ||
    ((constraints.allowedYears?.length || 0) > 0 && constraints.allowedYears.length < 4) ||
    Boolean(constraints.customNote);

  return (
    <div className="space-y-8 select-none">
      {/* Back Link */}
      <Link to="/dashboard/events" className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors text-sm font-bold">
        <HiArrowLeft /> Back to Events
      </Link>

      {/* Hero Banner Card */}
      <Card className="p-0 overflow-hidden border border-slate-200/10">
        <div className="h-64 relative bg-slate-100 dark:bg-slate-950">
          <img src={event.banner} alt={event.name} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-8 text-white">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant={event.status === 'upcoming' ? 'primary' : 'success'}>
                  {event.status}
                </Badge>
                <Badge variant="secondary">{teamLabel}</Badge>
              </div>
              <h1 className="text-2xl md:text-4xl font-extrabold">{event.name}</h1>
            </div>
          </div>
        </div>
      </Card>

      {/* Info Row Panel */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Date', val: new Date(event.date).toDateString(), icon: HiCalendarDays },
          { label: 'Venue', val: event.venue, icon: HiMapPin },
          { label: 'Team Format', val: teamLabel, icon: HiUserGroup },
          { label: 'Fee', val: event.registrationFee === 0 ? 'Free' : `₹${event.registrationFee}`, icon: HiCurrencyRupee },
        ].map((item, i) => (
          <Card key={i} className="flex items-center gap-4 py-4">
            <div className="p-3 rounded-lg bg-primary/10 text-primary text-xl">
              <item.icon />
            </div>
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase">{item.label}</p>
              <p className="text-sm font-bold text-slate-800 dark:text-white">{item.val}</p>
            </div>
          </Card>
        ))}
      </div>

      {/* Split Tabs Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="flex border-b border-slate-200/20 gap-6">
            {['details', 'rules', 'coordinators'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`pb-3 text-sm font-bold capitalize relative cursor-pointer ${
                  activeTab === tab ? 'text-primary' : 'text-slate-500'
                }`}
              >
                {tab}
                {activeTab === tab && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                )}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {activeTab === 'details' && (
              <div className="space-y-6">
                <Card>
                  <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
                    {event.description}
                  </p>
                </Card>

                {(isTeamEvent || hasCustomConstraints || customFields.length > 0) && (
                  <Card className="space-y-4">
                    <h3 className="font-bold text-slate-800 dark:text-white text-sm uppercase tracking-wider flex items-center gap-2">
                      <HiShieldCheck className="text-primary w-5 h-5" /> Participation &amp; Eligibility Requirements
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="primary">{teamLabel}</Badge>
                      {(constraints.allowedYears || [1, 2, 3, 4]).length < 4 && (
                        <Badge variant="secondary">
                          Years: {constraints.allowedYears.map(formatYearLabel).join(', ')}
                        </Badge>
                      )}
                      {constraints.allowedBranches?.length > 0 && (
                        <Badge variant="secondary">
                          Branches: {constraints.allowedBranches.join(', ')}
                        </Badge>
                      )}
                      {(constraints.yearRules || []).map((rule, idx) => (
                        <Badge key={idx} variant="warning">
                          {formatRuleLabel(rule)}
                        </Badge>
                      ))}
                    </div>
                    {constraints.customNote && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/20">
                        {constraints.customNote}
                      </p>
                    )}
                    {customFields.length > 0 && (
                      <p className="text-xs text-slate-500">
                        Additional details collected: {customFields.map((f) => f.label).join(', ')}
                      </p>
                    )}
                  </Card>
                )}

                {event.posters?.length > 0 && (
                  <Card className="space-y-4">
                    <h3 className="font-bold text-slate-800 dark:text-white text-sm uppercase tracking-wider">
                      Event Posters
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {event.posters.map((posterUrl, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLightboxPoster(posterUrl)}
                          className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 hover:opacity-95 transition-opacity cursor-pointer"
                        >
                          <img
                            src={posterUrl}
                            alt={`${event.name} poster ${idx + 1}`}
                            className="w-full h-56 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </Card>
                )}
              </div>
            )}

            {activeTab === 'rules' && (
              <Card className="space-y-3">
                {event.rules.length === 0 ? (
                  <p className="text-slate-500 text-sm">Standard community participation rules apply.</p>
                ) : (
                  event.rules.map((rule, idx) => (
                    <div key={idx} className="flex gap-3 text-sm text-slate-600 dark:text-slate-300">
                      <span className="font-bold text-primary">{idx + 1}.</span>
                      <p>{rule}</p>
                    </div>
                  ))
                )}
              </Card>
            )}

            {activeTab === 'coordinators' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {event.coordinators.map((coord, idx) => (
                  <Card key={idx} className="space-y-2">
                    <h5 className="font-bold text-slate-800 dark:text-slate-100">{coord.name}</h5>
                    <p className="text-xs text-slate-500">Phone: {coord.phone}</p>
                    {coord.email && <p className="text-xs text-slate-500">Email: {coord.email}</p>}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column Registration Portal */}
        <div className="space-y-4">
          <Card className="space-y-4 text-center">
            <h3 className="font-bold text-slate-800 dark:text-white">Registration Portal</h3>
            <p className="text-xs text-slate-500">
              {isUpcoming
                ? isTeamEvent
                  ? `Form your team (${teamLabel}) and register to secure your slot.`
                  : 'Registration is open. Register immediately to secure your participation slot.'
                : 'Registrations are closed or completed.'}
            </p>

            {isUpcoming ? (
              <Link to={`/dashboard/events/${event._id}/register`} className="block">
                <Button variant="primary" className="w-full">
                  {isTeamEvent ? 'Register Team' : 'Register Now'}
                </Button>
              </Link>
            ) : (
              <Button variant="outline" disabled className="w-full">
                Closed
              </Button>
            )}
          </Card>

          {(canExport || canEditEvent) && (
            <Card className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Organizer Tools</h4>
              {canEditEvent && (
                <Link to={`/dashboard/events/${event._id}/edit`} className="block">
                  <Button type="button" variant="primary" className="w-full text-xs">
                    <HiPencilSquare className="w-4 h-4 mr-1.5" />
                    Edit Event Details
                  </Button>
                </Link>
              )}
              {canExport && (
                <Button
                  type="button"
                  variant="outline"
                  loading={exportingCsv}
                  onClick={handleDownloadEventCsv}
                  className="w-full text-xs"
                >
                  <HiArrowDownTray className="w-4 h-4 mr-1.5" />
                  Download Registered Students (CSV)
                </Button>
              )}
            </Card>
          )}
        </div>
      </div>

      {/* Poster Lightbox Modal */}
      <Modal isOpen={Boolean(lightboxPoster)} onClose={() => setLightboxPoster(null)} title="Event Poster">
        {lightboxPoster && (
          <img src={lightboxPoster} alt="Event poster preview" className="w-full max-h-[75vh] object-contain rounded-xl" />
        )}
      </Modal>
    </div>
  );
};

export default EventDetail;
