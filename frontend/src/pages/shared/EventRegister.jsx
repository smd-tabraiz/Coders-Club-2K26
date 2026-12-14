import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  HiArrowLeft,
  HiCalendarDays,
  HiMapPin,
  HiUserGroup,
  HiCurrencyRupee,
  HiCheckCircle,
} from 'react-icons/hi2';
import { useAuth } from '../../context/AuthContext';
import { getEventById } from '../../api/event.service';
import { getMyRegistrations } from '../../api/registration.service';
import EventRegistrationForm from '../../components/events/EventRegistrationForm';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';

const getTeamSummary = (evt) => {
  const cfg = evt?.teamConfig || { mode: 'individual', minSize: 1, maxSize: 1 };
  const minSize = Number(cfg.minSize) || 1;
  const maxSize = Number(cfg.maxSize) || 1;
  if (cfg.mode === 'fixed' && minSize > 1) return `Fixed Team of ${minSize}`;
  if (cfg.mode === 'range' && maxSize > 1) return `Team of ${minSize}–${maxSize}`;
  if (maxSize > 1) return `Team (up to ${maxSize})`;
  return 'Individual (1)';
};

const EventRegister = () => {
  const { id } = useParams();
  const { user } = useAuth();

  const [event, setEvent] = useState(null);
  const [existingReg, setExistingReg] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.allSettled([getEventById(id), getMyRegistrations()])
      .then(([eventRes, myRegsRes]) => {
        if (!active) return;
        if (eventRes.status === 'fulfilled') {
          setEvent(eventRes.value.data.data);
          setError('');
        } else {
          setError(eventRes.reason?.response?.data?.message || 'Unable to load event details.');
        }

        if (myRegsRes.status === 'fulfilled') {
          const match = (myRegsRes.value.data.data || []).find(
            (r) => String(r.eventId?._id || r.eventId) === String(id) && r.status !== 'rejected'
          );
          if (match) setExistingReg(match);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-40">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-rose-500 font-bold">{error || 'Event not found.'}</p>
        <Link to="/dashboard/events" className="inline-block text-primary font-semibold hover:underline">
          ← Back to Events
        </Link>
      </div>
    );
  }

  const isTeam = (event.teamConfig?.maxSize || 1) > 1 || event.teamConfig?.mode !== 'individual';
  const isUpcoming = event.status === 'upcoming';

  const displayedTicket =
    ticket ||
    (existingReg
      ? {
          ticketId: existingReg.ticketId,
          eventName: event.name,
          teamName: existingReg.teamName || '',
          teamCount: 1 + (Array.isArray(existingReg.teamMembers) ? existingReg.teamMembers.length : 0),
          name: existingReg.name || user?.name,
          rollNo: existingReg.rollNo || user?.rollNo,
          venue: event.venue,
          date: event.date,
        }
      : null);

  return (
    <div className="space-y-8 max-w-6xl select-none">
      {/* Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/dashboard/events/${event._id}`}
          className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors text-sm font-bold"
        >
          <HiArrowLeft /> Back to {event.name}
        </Link>
        <Link
          to="/dashboard/events"
          className="text-xs font-semibold text-primary hover:underline"
        >
          Browse All Events →
        </Link>
      </div>

      {/* Event Summary Header Card */}
      <Card className="p-0 overflow-hidden border border-slate-200/20">
        <div className="flex flex-col md:flex-row">
          <div className="md:w-64 h-44 md:h-auto relative bg-slate-900 flex-shrink-0">
            <img src={event.banner} alt={event.name} className="w-full h-full object-cover" />
          </div>
          <div className="p-6 flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">{event.category}</Badge>
              <Badge variant="secondary">{getTeamSummary(event)}</Badge>
              <Badge variant={event.registrationFee === 0 ? 'success' : 'warning'}>
                {event.registrationFee === 0 ? 'Free Entry' : `₹${event.registrationFee}`}
              </Badge>
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-800 dark:text-white">
                {isTeam ? `Team Registration · ${event.name}` : `Register · ${event.name}`}
              </h1>
              <p className="text-xs text-slate-500 mt-1 line-clamp-2">{event.description}</p>
            </div>
            <div className="flex flex-wrap gap-5 text-xs text-slate-500 font-medium pt-1">
              <span className="flex items-center gap-1.5">
                <HiCalendarDays className="w-4 h-4 text-primary" />
                {new Date(event.date).toDateString()} {event.time ? `· ${event.time}` : ''}
              </span>
              <span className="flex items-center gap-1.5">
                <HiMapPin className="w-4 h-4 text-accent" />
                {event.venue}
              </span>
              <span className="flex items-center gap-1.5">
                <HiUserGroup className="w-4 h-4 text-secondary" />
                {getTeamSummary(event)}
              </span>
              <span className="flex items-center gap-1.5">
                <HiCurrencyRupee className="w-4 h-4 text-emerald-500" />
                {event.registrationFee === 0 ? 'Free' : `₹${event.registrationFee}`}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Ticket Confirmed View or Registration Form */}
      {displayedTicket ? (
        <Card className="max-w-xl mx-auto border border-emerald-500/30 bg-emerald-500/5 text-center space-y-6 p-8">
          <div className="space-y-2">
            <HiCheckCircle className="w-12 h-12 text-emerald-500 mx-auto" />
            <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white">
              {existingReg && !ticket ? 'Already Registered' : 'Registration Confirmed!'}
            </h2>
            <p className="text-xs text-slate-500">
              Show this ticket check-in code at the venue entry.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-left">
            <div className="text-xs text-primary font-mono font-bold uppercase tracking-wider">
              {displayedTicket.ticketId}
            </div>
            <h3 className="font-bold text-base text-slate-800 dark:text-white">
              {displayedTicket.eventName}
            </h3>
            <div className="text-xs text-slate-500 pt-2 border-t border-dashed border-slate-200 dark:border-slate-800 space-y-1.5">
              {displayedTicket.teamName && (
                <p>
                  <strong className="text-slate-700 dark:text-slate-300">Team:</strong>{' '}
                  {displayedTicket.teamName} ({displayedTicket.teamCount} members)
                </p>
              )}
              <p>
                <strong className="text-slate-700 dark:text-slate-300">Leader:</strong>{' '}
                {displayedTicket.name} ({displayedTicket.rollNo})
              </p>
              <p>
                <strong className="text-slate-700 dark:text-slate-300">Venue:</strong>{' '}
                {displayedTicket.venue}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link to="/dashboard/events" className="flex-1">
              <Button variant="outline" className="w-full text-xs">
                Browse More Events
              </Button>
            </Link>
            <Link to={`/dashboard/events/${event._id}`} className="flex-1">
              <Button variant="primary" className="w-full text-xs">
                View Event Details
              </Button>
            </Link>
          </div>
        </Card>
      ) : !isUpcoming ? (
        <Card className="max-w-xl mx-auto text-center space-y-4 p-8">
          <h2 className="text-xl font-bold text-slate-800 dark:text-white">Registrations Closed</h2>
          <p className="text-sm text-slate-500">
            This event is currently marked as <span className="font-semibold capitalize">{event.status}</span> and is no longer accepting new registrations.
          </p>
          <Link to="/dashboard/events" className="inline-block">
            <Button variant="primary">Browse Upcoming Events</Button>
          </Link>
        </Card>
      ) : (
        <EventRegistrationForm
          key={`${event._id}-${user?._id || 'anon'}`}
          event={event}
          user={user}
          onSuccess={(createdTicket) => {
            setTicket(createdTicket);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
    </div>
  );
};

export default EventRegister;
