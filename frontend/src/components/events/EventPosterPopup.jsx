import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiXMark,
  HiChevronLeft,
  HiChevronRight,
  HiCalendarDays,
  HiClock,
  HiMapPin,
  HiArrowRight,
  HiSparkles,
} from 'react-icons/hi2';

const DEFAULT_EVENT_BANNER =
  'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&auto=format&fit=crop&q=60';

const getEventPopupMedia = (ev) => {
  if (!ev) return [];
  const posters = Array.isArray(ev.posters) ? ev.posters.filter(Boolean) : [];
  const customBanner =
    ev.banner && ev.banner !== DEFAULT_EVENT_BANNER && !posters.includes(ev.banner)
      ? [ev.banner]
      : [];
  if (posters.length > 0) {
    return [...posters, ...customBanner];
  }
  return ev.banner ? [ev.banner] : [];
};

const formatPopupDate = (value) => {
  if (!value) return 'Date TBA';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Date TBA';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Automatically pops up on the landing page for active (non-completed) hosted events,
 * prioritizing uploaded event posters and falling back to the event banner.
 */
const EventPosterPopup = ({ events = [], user, onClose }) => {
  const [eventIndex, setEventIndex] = useState(0);
  const [mediaIndex, setMediaIndex] = useState(0);

  const isOpen = Array.isArray(events) && events.length > 0;

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const safeEventIndex = isOpen ? Math.min(eventIndex, events.length - 1) : 0;
  const currentEvent = isOpen ? events[safeEventIndex] : null;
  const mediaList = getEventPopupMedia(currentEvent);
  const safeMediaIndex = mediaList.length > 0 ? Math.min(mediaIndex, mediaList.length - 1) : 0;
  const activeImage = mediaList[safeMediaIndex] || '';

  const handleSelectEvent = (nextIdx) => {
    if (!isOpen) return;
    const wrapped = (nextIdx + events.length) % events.length;
    setEventIndex(wrapped);
    setMediaIndex(0);
  };

  const handleSelectMedia = (nextIdx) => {
    if (mediaList.length <= 1) return;
    setMediaIndex((nextIdx + mediaList.length) % mediaList.length);
  };

  const isOngoing = currentEvent?.status === 'ongoing';

  return (
    <AnimatePresence>
      {isOpen && currentEvent && (
        <div
          key="event-poster-popup"
          role="dialog"
          aria-modal="true"
          aria-label={`Event poster: ${currentEvent.name}`}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 18 }}
          transition={{ type: 'spring', stiffness: 280, damping: 26 }}
          className="relative z-10 w-full max-w-2xl rounded-2xl overflow-hidden bg-slate-900 border border-white/15 shadow-2xl shadow-black/60 text-white"
        >
          {/* Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3.5 bg-slate-950/90 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                  isOngoing
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-primary/20 text-primary-300 border border-primary/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                    isOngoing ? 'bg-emerald-400' : 'bg-accent-300'
                  }`}
                />
                {isOngoing ? 'Ongoing Event' : 'Upcoming Event'}
              </span>
              {currentEvent.category && (
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200 text-[11px] font-semibold capitalize">
                  {currentEvent.category}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[11px] font-bold">
                {currentEvent.registrationFee > 0 ? `₹${currentEvent.registrationFee}` : 'Free'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {events.length > 1 && (
                <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-1.5 py-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSelectEvent(safeEventIndex - 1)}
                    aria-label="Previous hosted event"
                    className="p-1 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <HiChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-1 font-semibold text-slate-200 tabular-nums">
                    {safeEventIndex + 1} / {events.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectEvent(safeEventIndex + 1)}
                    aria-label="Next hosted event"
                    className="p-1 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <HiChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close event poster popup"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                <HiXMark className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Poster / Banner Showcase */}
          <div className="relative bg-slate-950 flex items-center justify-center min-h-[240px] max-h-[58vh]">
            {activeImage ? (
              <img
                src={activeImage}
                alt={`${currentEvent.name} poster`}
                className="w-full max-h-[58vh] object-contain"
              />
            ) : (
              <div className="py-16 flex flex-col items-center justify-center text-slate-400">
                <HiSparkles className="w-12 h-12 text-primary mb-2" />
                <p className="text-sm font-medium">Event Hosted</p>
              </div>
            )}

            {mediaList.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectMedia(safeMediaIndex - 1)}
                  aria-label="Previous poster image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-white transition-colors cursor-pointer"
                >
                  <HiChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMedia(safeMediaIndex + 1)}
                  aria-label="Next poster image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-white transition-colors cursor-pointer"
                >
                  <HiChevronRight className="w-5 h-5" />
                </button>

                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/75 border border-white/10">
                  {mediaList.map((src, idx) => (
                    <button
                      key={`${src}-${idx}`}
                      type="button"
                      onClick={() => setMediaIndex(idx)}
                      aria-label={`View poster ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === safeMediaIndex ? 'w-5 bg-primary-400' : 'w-2 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Event Details & Actions */}
          <div className="p-5 sm:p-6 bg-slate-900 border-t border-white/10 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                {currentEvent.name}
              </h3>
              {currentEvent.description && (
                <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">
                  {currentEvent.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <HiCalendarDays className="w-4 h-4 text-primary-400" />
                {formatPopupDate(currentEvent.date)}
              </span>
              {currentEvent.time && (
                <span className="inline-flex items-center gap-1.5">
                  <HiClock className="w-4 h-4 text-accent-300" />
                  {currentEvent.time}
                </span>
              )}
              {currentEvent.venue && (
                <span className="inline-flex items-center gap-1.5">
                  <HiMapPin className="w-4 h-4 text-secondary-400" />
                  {currentEvent.venue}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
              <Link
                to={user ? `/dashboard/events/${currentEvent._id}` : '/login'}
                onClick={onClose}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white text-sm font-bold shadow-lg shadow-primary/30 hover:opacity-95 transition-all"
              >
                View Event &amp; Register
                <HiArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default EventPosterPopup;
