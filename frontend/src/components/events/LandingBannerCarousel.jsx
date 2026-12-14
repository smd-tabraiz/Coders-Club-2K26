import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiChevronLeft,
  HiChevronRight,
  HiArrowRight,
  HiSparkles,
} from 'react-icons/hi2';

const getMotionProps = (effect, direction) => {
  switch (effect) {
    case 'fade':
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.55, ease: 'easeInOut' },
      };
    case 'zoom':
      return {
        initial: { opacity: 0, scale: 1.08 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.94 },
        transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
      };
    case 'flip':
      return {
        initial: { opacity: 0, rotateY: direction > 0 ? 35 : -35, scale: 0.94 },
        animate: { opacity: 1, rotateY: 0, scale: 1 },
        exit: { opacity: 0, rotateY: direction > 0 ? -35 : 35, scale: 0.94 },
        transition: { duration: 0.55, ease: 'easeOut' },
      };
    case 'slide':
    default:
      return {
        initial: { x: direction > 0 ? '100%' : '-100%', opacity: 0.35 },
        animate: { x: 0, opacity: 1 },
        exit: { x: direction > 0 ? '-100%' : '100%', opacity: 0.35 },
        transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
      };
  }
};

/**
 * Animated carousel for admin-managed event posters & banners displayed on the landing page.
 */
const LandingBannerCarousel = ({
  banners = [],
  autoPlay = true,
  intervalSeconds = 4,
  animationEffect = 'slide',
  user,
}) => {
  const activeBanners = (Array.isArray(banners) ? banners : []).filter(
    (item) => item && item.isActive !== false && String(item.imageUrl || '').trim()
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);

  const intervalMs = Math.min(30, Math.max(2, Number(intervalSeconds) || 4)) * 1000;
  const count = activeBanners.length;

  useEffect(() => {
    if (!autoPlay || count <= 1 || paused) return undefined;
    const timer = setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % count);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [autoPlay, count, paused, intervalMs]);

  if (count === 0) {
    return null;
  }

  const safeIndex = activeIndex % count;
  const current = activeBanners[safeIndex];
  const slideKey = `${current._id || safeIndex}-${current.imageUrl.slice(0, 48)}`;
  const motionProps = getMotionProps(animationEffect, direction);

  const goPrev = () => {
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = () => {
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % count);
  };

  const goTo = (idx) => {
    if (idx === safeIndex) return;
    setDirection(idx > safeIndex ? 1 : -1);
    setActiveIndex(idx);
  };

  const resolveDestination = () => {
    if (current.eventId) {
      return {
        type: 'internal',
        to: user ? `/dashboard/events/${current.eventId}` : '/login',
      };
    }
    const rawUrl = String(current.linkUrl || '').trim();
    if (!rawUrl) return null;
    if (rawUrl.startsWith('/')) {
      return { type: 'internal', to: rawUrl };
    }
    return { type: 'external', href: rawUrl };
  };

  const destination = resolveDestination();
  const hasOverlayContent = Boolean(current.title || current.subtitle || destination);

  return (
    <section
      id="featured-posters"
      aria-label="Featured Event Posters and Banners"
      className="py-16 max-w-7xl mx-auto px-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary dark:text-primary-300 text-xs font-bold uppercase tracking-widest">
            <HiSparkles className="w-3.5 h-3.5" />
            Event Spotlight
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-2">
            Featured Event Posters &amp; Banners
          </h2>
        </div>

        {count > 1 && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums mr-1">
              {safeIndex + 1} / {count}
            </span>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous event banner"
              className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
            >
              <HiChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next event banner"
              className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
            >
              <HiChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      {/* Animated Carousel Stage */}
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="relative rounded-3xl overflow-hidden bg-slate-950 border border-slate-200/20 dark:border-slate-800 shadow-2xl"
        style={{ perspective: '1200px' }}
      >
        <div className="relative h-[320px] sm:h-[420px] md:h-[500px] w-full overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={slideKey}
              initial={motionProps.initial}
              animate={motionProps.animate}
              exit={motionProps.exit}
              transition={motionProps.transition}
              className="absolute inset-0 w-full h-full flex items-center justify-center bg-slate-950"
            >
              {/* Soft blurred backdrop so portrait posters fill wide frames cleanly */}
              <img
                src={current.imageUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 pointer-events-none"
              />

              {/* Crisp uncropped poster/banner foreground */}
              <img
                src={current.imageUrl}
                alt={current.title || 'Coders Club Event Banner'}
                className="relative z-10 max-w-full max-h-full w-full h-full object-contain p-2 sm:p-4"
              />

              {/* Subtle gradient overlay */}
              {hasOverlayContent && (
                <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent z-20 pointer-events-none" />
              )}

              {/* Badge top-left */}
              {current.badgeText && (
                <div className="absolute top-4 left-4 z-30">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-white/15 text-accent-300 text-xs font-bold uppercase tracking-wider shadow-lg">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-300 animate-pulse" />
                    {current.badgeText}
                  </span>
                </div>
              )}

              {/* Bottom Caption & CTA */}
              {hasOverlayContent && (
                <div className="absolute inset-x-0 bottom-0 z-30 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    {current.title && (
                      <h3 className="text-lg sm:text-2xl font-extrabold text-white drop-shadow">
                        {current.title}
                      </h3>
                    )}
                    {current.subtitle && (
                      <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 drop-shadow">
                        {current.subtitle}
                      </p>
                    )}
                  </div>

                  {destination && (
                    destination.type === 'internal' ? (
                      <Link
                        to={destination.to}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-xs sm:text-sm shadow-lg shadow-primary/30 hover:opacity-95 transition-all shrink-0 self-start sm:self-auto"
                      >
                        {current.ctaLabel || 'View Event'}
                        <HiArrowRight className="w-4 h-4" />
                      </Link>
                    ) : (
                      <a
                        href={destination.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-xs sm:text-sm shadow-lg shadow-primary/30 hover:opacity-95 transition-all shrink-0 self-start sm:self-auto"
                      >
                        {current.ctaLabel || 'Learn More'}
                        <HiArrowRight className="w-4 h-4" />
                      </a>
                    )
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* In-frame left/right arrows */}
          {count > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/15 text-white transition-all cursor-pointer"
              >
                <HiChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/15 text-white transition-all cursor-pointer"
              >
                <HiChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Auto-play animated progress bar & dot controls */}
        {count > 1 && (
          <div className="bg-slate-900/95 border-t border-white/10 px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              {activeBanners.map((banner, idx) => (
                <button
                  key={`${banner._id || idx}-dot`}
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-label={`Show banner ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === safeIndex
                      ? 'w-7 bg-gradient-to-r from-primary to-accent'
                      : 'w-2.5 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>

            {autoPlay && (
              <div className="w-28 sm:w-40 h-1 rounded-full bg-white/10 overflow-hidden shrink-0">
                <motion.div
                  key={`${slideKey}-${paused ? 'paused' : 'play'}`}
                  initial={{ width: '0%' }}
                  animate={{ width: paused ? '0%' : '100%' }}
                  transition={{ duration: paused ? 0 : intervalMs / 1000, ease: 'linear' }}
                  className="h-full bg-gradient-to-r from-primary via-secondary to-accent"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default LandingBannerCarousel;
