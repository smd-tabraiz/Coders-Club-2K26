import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiChevronLeft,
  HiChevronRight,
  HiArrowRight,
  HiSparkles,
  HiCommandLine,
  HiRocketLaunch,
  HiAcademicCap,
  HiPause,
  HiPlay,
  HiPhoto,
  HiUsers,
  HiTrophy,
  HiCodeBracket,
  HiCpuChip,
  HiComputerDesktop,
} from 'react-icons/hi2';
import ClubLogo from '../ui/ClubLogo';

const DEFAULT_SHOWCASE_SLIDES = [
  {
    _id: 'showcase-1',
    isShowcase: true,
    badgeText: 'Competitive Track',
    title: 'Weekly Coding Contests & DSA Mastery',
    subtitle:
      'Sharpen problem-solving speed with rated algorithmic rounds, campus leaderboards, and ICPC-style team challenges.',
    ctaLabel: 'Explore Events',
    linkUrl: '#events',
    gradient: 'from-violet-700 via-indigo-800 to-blue-800',
    icon: HiCommandLine,
    highlights: ['Rated Contests', 'Campus Leaderboard', 'Peer Code Reviews'],
  },
  {
    _id: 'showcase-2',
    isShowcase: true,
    badgeText: 'Build & Ship',
    title: 'Full-Stack Bootcamps & Campus Hackathons',
    subtitle:
      'Go from fundamentals to production apps through mentor-led React, Node.js, cloud deployment, and 48-hour build sprints.',
    ctaLabel: 'Meet Core Team',
    linkUrl: '#team',
    gradient: 'from-blue-700 via-cyan-700 to-teal-700',
    icon: HiRocketLaunch,
    highlights: ['React & Node.js', 'AI / ML Labs', '48h Hackathons'],
  },
  {
    _id: 'showcase-3',
    isShowcase: true,
    badgeText: 'Seamless Portal',
    title: 'Instant Passes, Venue Sheets & Verified Certificates',
    subtitle:
      'One-click event registration, automated room & seat allocation notices, and downloadable participation certificates.',
    ctaLabel: "Join Coders' Club",
    linkUrl: '/register',
    gradient: 'from-fuchsia-700 via-primary-700 to-secondary-700',
    icon: HiAcademicCap,
    highlights: ['Digital Ticket Pass', 'Live Room Notices', 'Verified E-Certificates'],
  },
];

const TRACK_ICONS = [HiCodeBracket, HiComputerDesktop, HiCpuChip, HiCommandLine];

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
        initial: { opacity: 0, scale: 1.04 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.96 },
        transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
      };
    case 'flip':
      return {
        initial: { opacity: 0, rotateY: direction > 0 ? 30 : -30, scale: 0.96 },
        animate: { opacity: 1, rotateY: 0, scale: 1 },
        exit: { opacity: 0, rotateY: direction > 0 ? -30 : 30, scale: 0.96 },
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
 * Full-screen responsive animated slideshow rendered directly inside the Home hero stage
 * (or compactly inside Admin Landing Pages preview), with slide controls embedded inside the bottom edge.
 */
const LandingBannerCarousel = ({
  banners = [],
  events = [],
  eventsLoading = false,
  autoPlay = true,
  intervalSeconds = 4,
  animationEffect = 'slide',
  user,
  compact = false,
  heroData = null,
  onOpenPoster = null,
  hasPopupPosters = false,
}) => {
  const customSlides = useMemo(
    () =>
      (Array.isArray(banners) ? banners : []).filter(
        (item) => item && item.isActive !== false && String(item.imageUrl || '').trim()
      ),
    [banners]
  );

  const slides = useMemo(() => {
    const eventSlides = (Array.isArray(events) ? events : [])
      .filter(
        (ev) =>
          ev &&
          String(ev.status || '').toLowerCase() !== 'completed' &&
          ((Array.isArray(ev.posters) && ev.posters.some(Boolean)) || Boolean(ev.banner))
      )
      .slice(0, 5)
      .map((ev) => ({
        _id: `event-${ev._id}`,
        imageUrl: (Array.isArray(ev.posters) && ev.posters.find(Boolean)) || ev.banner,
        title: ev.name,
        subtitle: [ev.venue, ev.time].filter(Boolean).join(' · '),
        badgeText: ev.category ? `${ev.category} · Event` : 'Upcoming Event',
        ctaLabel: 'View Event',
        eventId: ev._id,
        linkUrl: '',
        isActive: true,
      }));

    if (heroData) {
      const fixedHeroSlide = {
        _id: 'home-hero-banner',
        isFixedHomeHero: true,
      };
      let extraSlides = [];
      if (customSlides.length > 0) {
        extraSlides = customSlides;
      } else if (eventSlides.length > 0) {
        extraSlides = eventSlides;
      } else if (!eventsLoading) {
        extraSlides = DEFAULT_SHOWCASE_SLIDES;
      }
      return [fixedHeroSlide, ...extraSlides];
    }

    if (customSlides.length > 0) return customSlides;
    if (eventSlides.length > 0) return eventSlides;
    return eventsLoading ? [] : DEFAULT_SHOWCASE_SLIDES;
  }, [customSlides, events, eventsLoading, heroData]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);

  const intervalMs = Math.min(30, Math.max(2, Number(intervalSeconds) || 4)) * 1000;
  const count = slides.length;
  const isPlaying = autoPlay && !hoverPaused && !manualPaused && count > 1;

  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % count);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, count, intervalMs]);

  if (count === 0) {
    return null;
  }

  const safeIndex = activeIndex % count;
  const current = slides[safeIndex];
  const slideKey = `${current._id || safeIndex}-${safeIndex}`;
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
    if (rawUrl.startsWith('#')) {
      return { type: 'anchor', href: rawUrl };
    }
    if (rawUrl.startsWith('/')) {
      return { type: 'internal', to: rawUrl };
    }
    return { type: 'external', href: rawUrl };
  };

  const destination = resolveDestination();
  const hasOverlayContent = Boolean(current.title || current.subtitle || destination);
  const ShowcaseIcon = current.icon || HiSparkles;

  const renderActionBtn = () => {
    if (!destination) return null;
    const cls =
      'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-xs sm:text-sm shadow-lg shadow-primary/30 hover:opacity-95 transition-all shrink-0 self-start sm:self-auto';
    if (destination.type === 'internal') {
      return (
        <Link to={destination.to} className={cls}>
          {current.ctaLabel || 'Explore'}
          <HiArrowRight className="w-4 h-4" />
        </Link>
      );
    }
    if (destination.type === 'anchor') {
      return (
        <a href={destination.href} className={cls}>
          {current.ctaLabel || 'Explore'}
          <HiArrowRight className="w-4 h-4" />
        </a>
      );
    }
    return (
      <a href={destination.href} target="_blank" rel="noreferrer" className={cls}>
        {current.ctaLabel || 'Learn More'}
        <HiArrowRight className="w-4 h-4" />
      </a>
    );
  };

  return (
    <div
      className={
        compact
          ? 'w-full'
          : 'relative pt-20 sm:pt-24 pb-3 px-3 sm:px-6 bg-slate-50 dark:bg-slate-950 overflow-hidden'
      }
    >
      <div className={compact ? 'w-full relative z-10' : 'max-w-[1440px] mx-auto relative z-10'}>
        {/* Main Full-Screen Hero Slideshow Stage */}
        <div
          onMouseEnter={() => setHoverPaused(true)}
          onMouseLeave={() => setHoverPaused(false)}
          className={`relative overflow-hidden bg-slate-950 shadow-[0_24px_70px_-15px_rgba(15,23,42,0.45)] ${
            compact
              ? 'rounded-2xl border border-slate-200 dark:border-slate-800'
              : 'rounded-3xl border border-slate-200/80 dark:border-slate-800/80'
          }`}
          style={{ perspective: '1200px' }}
        >
          <div
            className={`relative w-full overflow-hidden ${
              compact
                ? 'h-[240px] sm:h-[340px]'
                : 'min-h-[500px] sm:min-h-[540px] lg:h-[calc(100vh-7.25rem)] lg:max-h-[820px]'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={slideKey}
                initial={motionProps.initial}
                animate={motionProps.animate}
                exit={motionProps.exit}
                transition={motionProps.transition}
                className={`${
                  compact
                    ? 'absolute inset-0 w-full h-full'
                    : 'relative lg:absolute lg:inset-0 w-full min-h-[500px] sm:min-h-[540px] lg:h-full'
                } flex items-center justify-center`}
              >
                {current.isFixedHomeHero && heroData ? (
                  /* Slide 1: Crystal-Clear HD Laptop Backdrop + Crisp Retina Vector UI Overlay */
                  <div className="relative w-full h-full min-h-[500px] sm:min-h-[540px] lg:min-h-0 flex items-center overflow-hidden bg-slate-950">
                    {/* Sharp 16:9 HD Developer Workspace Backdrop */}
                    <img
                      src="/hero-coding-bg.jpg"
                      alt="Coders' Club Developer Workspace"
                      className="absolute inset-0 w-full h-full object-cover object-center brightness-95 contrast-105"
                    />
                    {/* Gradient scrim for high text readability while preserving laptop visual clarity */}
                    <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/65 to-slate-950/75" />
                    <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-primary/25 blur-[110px] pointer-events-none" />
                    <div className="absolute -bottom-24 right-1/4 w-96 h-96 rounded-full bg-accent/20 blur-[110px] pointer-events-none" />

                    {/* Foreground Crisp Content */}
                    <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-14 lg:px-16 pb-20 sm:pb-24 pt-6 sm:pt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
                      <div className="lg:col-span-7 space-y-4 sm:space-y-5 text-center lg:text-left">
                        <div className="space-y-2.5 sm:space-y-3">
                          <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
                            <img
                              src="/gprec-logo.png"
                              alt="G. Pulla Reddy Engineering College Logo"
                              className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-white p-1.5 object-contain shadow-xl ring-2 ring-white/30 shrink-0"
                            />
                            <h1 className="text-lg sm:text-2xl lg:text-3xl xl:text-[2.1rem] font-extrabold tracking-tight leading-tight text-white drop-shadow-sm">
                              {heroData.heroTitle || 'G. Pulla Reddy Engineering College'}
                            </h1>
                          </div>

                          <div className="inline-flex items-center gap-2 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] sm:text-xs font-semibold text-accent-200 shadow-sm max-w-full">
                            <span className="relative flex h-2 w-2 shrink-0">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                            </span>
                            <span className="truncate">{heroData.heroBadge}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3">
                          <span className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-primary-300 via-secondary-300 to-accent-300">
                            {heroData.heroHighlight}
                          </span>
                          {heroData.heroDepartment && (
                            <span className="px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 text-slate-100 text-[11px] sm:text-sm font-bold tracking-wider uppercase">
                              {heroData.heroDepartment}
                            </span>
                          )}
                        </div>

                        <p className="text-xs sm:text-base text-slate-200/95 max-w-xl mx-auto lg:mx-0 leading-relaxed lg:border-l-2 lg:border-primary/70 lg:pl-4">
                          {heroData.heroSubtitle}
                        </p>

                        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3 pt-1">
                          <Link
                            to={
                              user
                                ? '/dashboard'
                                : heroData.registrationOpen === false
                                ? '/login'
                                : '/register'
                            }
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-primary via-secondary to-accent text-white font-bold text-xs sm:text-sm shadow-lg shadow-primary/35 hover:opacity-95 hover:-translate-y-0.5 transition-all"
                          >
                            <span>{user ? 'Launch Dashboard' : "Join Coders' Club"}</span>
                            <HiArrowRight className="w-4 h-4" />
                          </Link>
                          <a
                            href="#events"
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 backdrop-blur-md text-white font-semibold text-xs sm:text-sm transition-all"
                          >
                            Explore Events
                          </a>
                          {hasPopupPosters && onOpenPoster && (
                            <button
                              type="button"
                              onClick={onOpenPoster}
                              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-primary/25 hover:bg-primary/35 border border-primary/40 text-white text-xs sm:text-sm font-semibold backdrop-blur-md cursor-pointer transition-colors"
                            >
                              <HiPhoto className="w-4 h-4" />
                              View Poster
                            </button>
                          )}
                        </div>

                        {/* Quick Chapter Highlights */}
                        <div className="hidden sm:flex flex-wrap items-center justify-center lg:justify-start gap-6 pt-2 text-xs text-slate-300">
                          <div className="flex items-center gap-2">
                            <HiUsers className="w-4 h-4 text-accent-300" />
                            <span>
                              <strong className="text-white">
                                {heroData.stats?.activeMembers || 0}
                              </strong>{' '}
                              Active Members
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <HiTrophy className="w-4 h-4 text-primary-300" />
                            <span>
                              <strong className="text-white">
                                {heroData.stats?.totalEvents || 0}
                              </strong>{' '}
                              Events &amp; Hackathons
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <HiCodeBracket className="w-4 h-4 text-secondary-300" />
                            <span>Learn · Build · Grow</span>
                          </div>
                        </div>
                      </div>

                      {/* Right Frosted Glass Chapter Hub Card */}
                      <div className="hidden lg:flex lg:col-span-5 flex-col gap-3.5 p-6 rounded-2xl bg-slate-900/65 backdrop-blur-xl border border-white/15 shadow-2xl">
                        <div className="flex items-center gap-3 pb-3.5 border-b border-white/10">
                          <ClubLogo size="md" alt="Coders' Club Logo" />
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-white truncate">
                              {heroData.heroHighlight}
                            </p>
                            <p className="text-xs font-semibold text-accent-300 truncate">
                              {heroData.heroDepartment || 'Department of ECS'}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                            Our Engineering Tracks
                          </span>
                          {(heroData.heroTracks || []).slice(0, 4).map((track, i) => {
                            const TrackIcon = TRACK_ICONS[i % TRACK_ICONS.length];
                            return (
                              <a
                                key={track}
                                href="#about"
                                className="group flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-primary/50 text-xs font-semibold text-slate-100 transition-all"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="w-6 h-6 rounded-lg bg-primary/30 text-primary-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                                    0{i + 1}
                                  </span>
                                  <TrackIcon className="w-4 h-4 text-accent-300 shrink-0" />
                                  <span className="truncate">{track}</span>
                                </div>
                                <HiChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : current.isShowcase ? (
                  /* Built-in Animated Showcase Slide */
                  <div
                    className={`relative w-full h-full min-h-[500px] sm:min-h-[540px] lg:min-h-0 bg-gradient-to-br ${current.gradient} text-white flex items-center`}
                  >
                    <div
                      className="absolute inset-0 opacity-20 pointer-events-none"
                      style={{
                        backgroundImage:
                          'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
                        backgroundSize: '24px 24px',
                      }}
                    />
                    <div className="relative z-10 w-full max-w-5xl mx-auto px-5 sm:px-16 pt-8 pb-20 sm:pb-24 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 sm:gap-8">
                      <div className="space-y-4 max-w-2xl">
                        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-xs font-bold uppercase tracking-widest">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                          {current.badgeText}
                        </span>
                        <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
                          {current.title}
                        </h2>
                        <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                          {current.subtitle}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {(current.highlights || []).map((tag) => (
                            <span
                              key={tag}
                              className="px-3 py-1 rounded-lg bg-white/15 border border-white/20 text-xs font-semibold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="hidden md:flex flex-col items-center gap-4 shrink-0">
                        <div className="w-28 h-28 rounded-3xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center shadow-2xl">
                          <ShowcaseIcon className="w-14 h-14 text-white" />
                        </div>
                        {renderActionBtn()}
                      </div>

                      <div className="md:hidden">{renderActionBtn()}</div>
                    </div>
                  </div>
                ) : (
                  /* Admin-Uploaded Landing Page Image or Event Poster Slide */
                  <div className="relative w-full h-full min-h-[420px] sm:min-h-[500px] lg:min-h-0 flex items-center justify-center bg-slate-950">
                    <img
                      src={current.imageUrl}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 pointer-events-none"
                    />

                    <img
                      src={current.imageUrl}
                      alt={current.title || 'Coders Club Landing Slide'}
                      className="relative z-10 max-w-full max-h-full w-full h-full object-contain px-4 pt-4 pb-20 sm:px-10 sm:pt-6 sm:pb-24"
                    />

                    {hasOverlayContent && (
                      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-transparent z-20 pointer-events-none" />
                    )}

                    {current.badgeText && (
                      <div className="absolute top-4 left-4 sm:top-6 sm:left-6 z-30">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-white/15 text-accent-300 text-xs font-bold uppercase tracking-wider shadow-lg">
                          <span className="w-1.5 h-1.5 rounded-full bg-accent-300 animate-pulse" />
                          {current.badgeText}
                        </span>
                      </div>
                    )}

                    {hasOverlayContent && (
                      <div className="absolute inset-x-0 bottom-16 sm:bottom-20 z-30 px-6 sm:px-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div className="space-y-1 max-w-2xl">
                          {current.title && (
                            <h2 className="text-lg sm:text-3xl font-extrabold text-white drop-shadow">
                              {current.title}
                            </h2>
                          )}
                          {current.subtitle && (
                            <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 drop-shadow">
                              {current.subtitle}
                            </p>
                          )}
                        </div>

                        {renderActionBtn()}
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* In-frame Left/Right Navigation Arrows */}
            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous slide"
                  className="hidden sm:flex absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-slate-950/65 hover:bg-slate-900 border border-white/20 text-white shadow-lg backdrop-blur-md transition-all cursor-pointer"
                >
                  <HiChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next slide"
                  className="hidden sm:flex absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-slate-950/65 hover:bg-slate-900 border border-white/20 text-white shadow-lg backdrop-blur-md transition-all cursor-pointer"
                >
                  <HiChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {/* Slideshow Controls Bar Positioned INSIDE the Bottom of the Page Frame */}
            {count > 1 && (
              <div className="absolute bottom-3 inset-x-3 sm:bottom-5 sm:inset-x-6 z-30 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2 rounded-2xl bg-slate-950/65 backdrop-blur-xl border border-white/15 text-white shadow-xl">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous slide"
                    className="sm:hidden p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer transition-colors"
                  >
                    <HiChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualPaused((p) => !p)}
                    aria-label={manualPaused ? 'Play slideshow' : 'Pause slideshow'}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer transition-colors"
                  >
                    {manualPaused ? (
                      <HiPlay className="w-3.5 h-3.5" />
                    ) : (
                      <HiPause className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {slides.map((banner, idx) => (
                      <button
                        key={`${banner._id || idx}-dot`}
                        type="button"
                        onClick={() => goTo(idx)}
                        aria-label={`Show slide ${idx + 1}`}
                        className={`h-2 rounded-full transition-all cursor-pointer shrink-0 ${
                          idx === safeIndex
                            ? 'w-6 sm:w-7 bg-gradient-to-r from-primary-300 to-accent-300'
                            : 'w-2 bg-white/35 hover:bg-white/70'
                        }`}
                      />
                    ))}
                  </div>

                  <span className="text-[11px] font-semibold text-slate-200 tabular-nums shrink-0">
                    {safeIndex + 1} / {count}
                  </span>

                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next slide"
                    className="sm:hidden p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer transition-colors"
                  >
                    <HiChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {autoPlay && (
                  <div className="flex items-center gap-2.5">
                    <span className="hidden sm:inline text-[11px] font-medium text-slate-300">
                      {isPlaying ? 'Slideshow' : 'Paused'}
                    </span>
                    <div className="w-24 sm:w-36 h-1.5 rounded-full bg-white/15 overflow-hidden shrink-0">
                      <motion.div
                        key={`${slideKey}-${isPlaying ? 'play' : 'paused'}`}
                        initial={{ width: '0%' }}
                        animate={{ width: isPlaying ? '100%' : '0%' }}
                        transition={{ duration: isPlaying ? intervalMs / 1000 : 0, ease: 'linear' }}
                        className="h-full bg-gradient-to-r from-primary via-secondary to-accent"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LandingBannerCarousel;
