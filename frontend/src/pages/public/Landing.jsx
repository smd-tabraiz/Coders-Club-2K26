import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiUsers, HiCalendarDays, HiCodeBracket, HiTrophy, HiChevronDown,
  HiBars3, HiXMark, HiSun, HiMoon, HiMapPin, HiEnvelope, HiArrowRight,
  HiCpuChip, HiRocketLaunch, HiAcademicCap, HiCommandLine, HiCheckCircle,
  HiPaperAirplane, HiPhoto, HiUserGroup,
} from 'react-icons/hi2';
import { SiGithub, SiLinkedin, SiInstagram } from 'react-icons/si';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { getAllEvents } from '../../api/event.service';
import {
  getTeams,
  getGallery,
  getPublicStats,
  getPublicSettings,
  sendContactMessage,
} from '../../api/services';
import Avatar from '../../components/ui/Avatar';
import Footer from '../../components/layout/Footer';
import EventPosterPopup from '../../components/events/EventPosterPopup';
import LandingBannerCarousel from '../../components/events/LandingBannerCarousel';

const PILLAR_ICONS = {
  command: HiCommandLine,
  cpu: HiCpuChip,
  rocket: HiRocketLaunch,
  trophy: HiTrophy,
  academic: HiAcademicCap,
  code: HiCodeBracket,
};

const DEFAULT_PILLARS = [
  {
    title: 'Competitive Programming',
    desc: 'Structured DSA practice, weekly rated contests, and ICPC / LeetCode preparation tracks.',
    iconKey: 'command',
    tone: 'bg-primary/10 text-primary dark:text-primary-300',
  },
  {
    title: 'Technical Workshops',
    desc: 'Practical, code-along bootcamps on React, Node.js, cloud deployment, and applied AI/ML.',
    iconKey: 'cpu',
    tone: 'bg-secondary/10 text-secondary dark:text-secondary-300',
  },
  {
    title: 'Campus Hackathons',
    desc: 'Intensive 24-to-48 hour build sprints turning student ideas into working campus & industry tools.',
    iconKey: 'rocket',
    tone: 'bg-accent/10 text-accent-600 dark:text-accent-300',
  },
  {
    title: 'Coding Competitions',
    desc: 'Department-wide coding challenges with automated tickets, live rankings, and merit certificates.',
    iconKey: 'trophy',
    tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  },
  {
    title: 'Peer Mentorship',
    desc: 'Senior-led code reviews, resume clinics, mock technical interviews, and alumni sessions.',
    iconKey: 'academic',
    tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  {
    title: 'Open-Source Projects',
    desc: 'Collaborative engineering teams shipping real web applications and utilities for GPREC.',
    iconKey: 'code',
    tone: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  },
];

const formatRealDate = (value) => {
  if (!value) return 'Date TBA';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Date TBA';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const toCalendarDateKey = (value, useUtc = false) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const year = useUtc ? d.getUTCFullYear() : d.getFullYear();
  const month = String((useUtc ? d.getUTCMonth() : d.getMonth()) + 1).padStart(2, '0');
  const day = String(useUtc ? d.getUTCDate() : d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const isEventCompleted = (ev) => {
  if (!ev) return true;
  if (String(ev.status || '').toLowerCase().trim() === 'completed') return true;
  if (!ev.date) return false;
  const d = new Date(ev.date);
  if (Number.isNaN(d.getTime())) return false;
  const isUtcMidnight =
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0;
  const eventDayKey = toCalendarDateKey(d, isUtcMidnight);
  const todayKey = toCalendarDateKey(new Date(), false);
  return Boolean(eventDayKey && todayKey && eventDayKey < todayKey);
};

// ─── Viewport-Aware Live Metric Counter ────────────────────────────────────────

const Counter = ({ value, label, icon: Icon }) => {
  const target = Math.max(0, Number(value) || 0);
  const [count, setCount] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!hasStarted) return;
    if (target === 0) {
      return;
    }
    const duration = 900;
    const steps = 30;
    const stepTime = duration / steps;
    let current = 0;
    const timer = setInterval(() => {
      current += 1;
      const nextValue = Math.min(target, Math.round((current / steps) * target));
      setCount(nextValue);
      if (current >= steps) clearInterval(timer);
    }, stepTime);
    return () => clearInterval(timer);
  }, [hasStarted, target]);

  const displayedCount = target === 0 ? 0 : count;

  return (
    <div
      ref={ref}
      className="flex flex-col items-center p-6 rounded-2xl bg-white/5 border border-white/10 text-center space-y-2.5 backdrop-blur-sm"
    >
      <div className="p-3 rounded-xl bg-primary/20 text-accent-300 text-2xl">
        <Icon />
      </div>
      <h3 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
        {displayedCount}
      </h3>
      <p className="text-xs text-slate-300 font-semibold uppercase tracking-wider">{label}</p>
    </div>
  );
};

// ─── Section Heading Helper ───────────────────────────────────────────────────

const SectionHeading = ({ eyebrow, title, subtitle }) => (
  <div className="text-center max-w-2xl mx-auto space-y-3 mb-14">
    <span className="inline-block px-3.5 py-1 rounded-full bg-primary/10 text-primary dark:text-primary-300 text-xs font-bold uppercase tracking-widest">
      {eyebrow}
    </span>
    <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
      {title}
    </h2>
    {subtitle && (
      <p className="text-slate-600 dark:text-slate-400 text-sm md:text-base leading-relaxed">
        {subtitle}
      </p>
    )}
  </div>
);

// ─── Landing Page ─────────────────────────────────────────────────────────────

const Landing = () => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // 100% live database state (zero fake/dummy fallback data)
  const [events, setEvents] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamBatch, setTeamBatch] = useState('');
  const [galleryItems, setGalleryItems] = useState([]);
  const [stats, setStats] = useState({
    activeMembers: 0,
    totalEvents: 0,
    totalRegistrations: 0,
    totalGallery: 0,
  });
  const [site, setSite] = useState(null);
  const [loading, setLoading] = useState(true);

  // Event poster popup state for hosted (non-completed) events
  const [dismissedPopupEventIds, setDismissedPopupEventIds] = useState([]);

  // Contact form state
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [contactLoading, setContactLoading] = useState(false);
  const [contactSuccess, setContactSuccess] = useState(false);
  const [contactError, setContactError] = useState('');

  const loadEvents = useCallback(async () => {
    try {
      const res = await getAllEvents();
      setEvents(res.data?.data || []);
    } catch {
      // keep existing state on transient failure
    }
  }, []);

  const loadTeams = useCallback(async () => {
    try {
      const res = await getTeams();
      const batches = res.data?.data || [];
      const nonEmptyBatch = batches.find((b) => Array.isArray(b.members) && b.members.length > 0) || batches[0];
      if (nonEmptyBatch) {
        setTeamBatch(nonEmptyBatch.batch || '');
        setTeamMembers((nonEmptyBatch.members || []).slice(0, 8));
      } else {
        setTeamBatch('');
        setTeamMembers([]);
      }
    } catch {
      // keep existing state
    }
  }, []);

  const loadGallery = useCallback(async () => {
    try {
      const res = await getGallery();
      setGalleryItems((res.data?.data || []).slice(0, 6));
    } catch {
      // keep existing state
    }
  }, []);

  const loadStats = useCallback(async () => {
    try {
      const res = await getPublicStats();
      if (res.data?.data) setStats(res.data.data);
    } catch {
      // keep existing state
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await getPublicSettings();
      if (res.data?.data) setSite(res.data.data);
    } catch {
      // keep existing state
    }
  }, []);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      getAllEvents(),
      getTeams(),
      getGallery(),
      getPublicStats(),
      getPublicSettings(),
    ])
      .then(([eventsRes, teamsRes, galleryRes, statsRes, settingsRes]) => {
        if (!active) return;

        if (eventsRes.status === 'fulfilled') {
          setEvents(eventsRes.value.data?.data || []);
        }
        if (teamsRes.status === 'fulfilled') {
          const batches = teamsRes.value.data?.data || [];
          const nonEmptyBatch = batches.find((b) => Array.isArray(b.members) && b.members.length > 0) || batches[0];
          if (nonEmptyBatch) {
            setTeamBatch(nonEmptyBatch.batch || '');
            setTeamMembers((nonEmptyBatch.members || []).slice(0, 8));
          } else {
            setTeamBatch('');
            setTeamMembers([]);
          }
        }
        if (galleryRes.status === 'fulfilled') {
          setGalleryItems((galleryRes.value.data?.data || []).slice(0, 6));
        }
        if (statsRes.status === 'fulfilled' && statsRes.value.data?.data) {
          setStats(statsRes.value.data.data);
        }
        if (settingsRes.status === 'fulfilled' && settingsRes.value.data?.data) {
          setSite(settingsRes.value.data.data);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Real-time Socket.IO listeners so Admin/SuperAdmin edits reflect instantly
  useSocketEvent('events:updated', loadEvents);
  useSocketEvent('teams:updated', loadTeams);
  useSocketEvent('gallery:updated', loadGallery);
  useSocketEvent('stats:updated', loadStats);
  useSocketEvent('settings:updated', (payload) => {
    if (payload?.settings) {
      setSite(payload.settings);
    } else {
      loadSettings();
    }
  });

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setContactLoading(true);
    setContactError('');
    setContactSuccess(false);
    try {
      await sendContactMessage(contactForm);
      setContactSuccess(true);
      setContactForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setContactError(err.response?.data?.message || 'Could not send message. Please try again.');
    } finally {
      setContactLoading(false);
    }
  };

  const clubName = site?.clubName || 'Coders Club GPREC';
  const shortCode = site?.shortCode || 'CC';
  const heroBadge = site?.heroBadge || 'G. Pulla Reddy Engineering College · Official Coding Chapter';
  const heroTitle = site?.heroTitle || 'Build, Compete &';
  const heroHighlight = site?.heroHighlight || 'Ship Real Software';
  const heroSubtitle =
    site?.heroSubtitle ||
    'Coders Club GPREC connects ambitious student engineers through weekly algorithmic contests, hands-on full-stack bootcamps, campus hackathons, and peer code mentorship.';
  const heroTracks =
    Array.isArray(site?.heroTracks) && site.heroTracks.length > 0
      ? site.heroTracks
      : ['DSA & Competitive Coding', 'Full-Stack Web', 'AI / ML & Cloud', 'Open Source'];
  const codeSnippetFile = site?.codeSnippetFile || 'coders-club-gprec.ts';
  const aboutEyebrow = site?.aboutEyebrow || 'What We Do';
  const aboutTitle = site?.aboutTitle || 'Built for Student Engineers';
  const aboutSubtitle =
    site?.aboutSubtitle ||
    'Initiatives designed to bridge the gap between university coursework and production software engineering.';
  const pillars = Array.isArray(site?.pillars) ? site.pillars : DEFAULT_PILLARS;
  const testimonials = Array.isArray(site?.testimonials) ? site.testimonials : [];
  const campusLocation = site?.campusLocation || 'G. Pulla Reddy Engineering College, Kurnool, Andhra Pradesh 518007';
  const contactEmail = site?.email || 'codersclub@gprec.ac.in';
  const ctaTitle = site?.ctaTitle || 'Ready to Level Up Your Engineering Skills?';
  const ctaSubtitle =
    site?.ctaSubtitle ||
    'Create your student account to register for upcoming contests, download event tickets, and track your participation.';

  const featuredEvents = events.slice(0, 3);
  const nextEvent =
    events.find((ev) => !isEventCompleted(ev) && ev.status === 'upcoming') ||
    events.find((ev) => !isEventCompleted(ev)) ||
    events[0] ||
    null;

  const activePopupEvents = useMemo(() => {
    const active = (events || []).filter(
      (ev) =>
        !isEventCompleted(ev) &&
        ((Array.isArray(ev.posters) && ev.posters.some(Boolean)) || Boolean(ev.banner))
    );
    return [...active].sort((a, b) => {
      const aTime = new Date(a.createdAt || a.date || 0).getTime();
      const bTime = new Date(b.createdAt || b.date || 0).getTime();
      return bTime - aTime;
    });
  }, [events]);

  const visiblePopupEvents = useMemo(
    () => activePopupEvents.filter((ev) => !dismissedPopupEventIds.includes(ev._id)),
    [activePopupEvents, dismissedPopupEventIds]
  );

  const handleCloseEventPopup = useCallback(() => {
    setDismissedPopupEventIds((prev) => {
      const next = new Set(prev);
      activePopupEvents.forEach((ev) => next.add(ev._id));
      return Array.from(next);
    });
  }, [activePopupEvents]);

  const navLinks = [
    { name: 'Home', href: '#home' },
    { name: 'About', href: '#about' },
    { name: 'Events', href: '#events' },
    { name: 'Team', href: '#team' },
    { name: 'Gallery', href: '#gallery' },
    { name: 'Contact', href: '#contact' },
  ];

  return (
    <div id="home" className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300 overflow-x-hidden">

      {/* ── Sticky Navigation ─────────────────────────────────────────────── */}
      <nav
        className={`fixed top-0 left-0 w-full z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm py-3.5'
            : 'bg-slate-950/30 backdrop-blur-md border-b border-white/10 py-4'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between gap-6">
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-primary to-secondary text-white font-extrabold text-base shadow-lg shadow-primary/30">
              {shortCode}
            </div>
            <div className="leading-tight">
              <span className={`block font-extrabold text-base tracking-tight ${scrolled ? 'text-slate-900 dark:text-white' : 'text-white'}`}>
                {clubName}
              </span>
              <span className={`block text-[10px] font-semibold uppercase tracking-widest ${scrolled ? 'text-slate-500 dark:text-slate-400' : 'text-slate-300'}`}>
                {site?.tagline || 'GPREC · Kurnool'}
              </span>
            </div>
          </Link>

          {/* Desktop Links */}
          <div className="hidden md:flex items-center gap-7">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                className={`text-sm font-semibold transition-colors ${
                  scrolled
                    ? 'text-slate-600 dark:text-slate-300 hover:text-primary dark:hover:text-primary-400'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                {link.name}
              </a>
            ))}
          </div>

          {/* Right Controls */}
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                scrolled
                  ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              {theme === 'dark' ? <HiSun className="w-4 h-4" /> : <HiMoon className="w-4 h-4" />}
            </button>

            {user ? (
              <Link
                to="/dashboard"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-semibold text-sm shadow-md shadow-primary/25 hover:opacity-95 transition-all"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    scrolled
                      ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
                      : 'text-white hover:bg-white/10'
                  }`}
                >
                  Sign In
                </Link>
                {site?.registrationOpen !== false && (
                  <Link
                    to="/register"
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-semibold text-sm shadow-md shadow-primary/25 hover:opacity-95 transition-all"
                  >
                    Join Club
                  </Link>
                )}
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className={`p-2 rounded-lg cursor-pointer ${scrolled ? 'text-slate-700 dark:text-white' : 'text-white'}`}
            >
              {theme === 'dark' ? <HiSun className="w-5 h-5" /> : <HiMoon className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className={`p-2 rounded-lg cursor-pointer ${scrolled ? 'text-slate-800 dark:text-white' : 'text-white'}`}
            >
              <HiBars3 className="w-6 h-6" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Nav Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-xl text-white flex flex-col justify-center items-center gap-6 p-6"
          >
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
              className="absolute top-6 right-6 p-2 rounded-lg hover:bg-white/10 text-white cursor-pointer"
            >
              <HiXMark className="w-7 h-7" />
            </button>
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-xl font-bold text-slate-200 hover:text-white transition-colors"
              >
                {link.name}
              </a>
            ))}
            <div className="flex flex-col w-full max-w-xs gap-3 pt-4">
              {user ? (
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-primary to-secondary text-center font-bold"
                >
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-3 rounded-xl border border-white/20 text-center font-semibold"
                  >
                    Sign In
                  </Link>
                  {site?.registrationOpen !== false && (
                    <Link
                      to="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-primary to-secondary text-center font-bold"
                    >
                      Join Community
                    </Link>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 1. Hero Section ───────────────────────────────────────────────── */}
      <header className="relative pt-32 pb-20 lg:pt-40 lg:pb-28 bg-slate-950 text-white overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(148,163,184,0.15) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.15) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="absolute -top-32 -left-32 w-[30rem] h-[30rem] rounded-full bg-primary/25 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-[28rem] h-[28rem] rounded-full bg-accent/20 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-6 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-accent-300"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {heroBadge}
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.05 }}
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]"
            >
              {heroTitle}{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent-300 via-primary-300 to-secondary-300">
                {heroHighlight}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed"
            >
              {heroSubtitle}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-2"
            >
              <Link
                to={user ? '/dashboard' : site?.registrationOpen === false ? '/login' : '/register'}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm shadow-lg shadow-primary/30 hover:opacity-95 transition-all"
              >
                {user ? 'Go to Dashboard' : 'Join Our Community'} <HiArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#events"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm transition-all"
              >
                Explore Events
              </a>
            </motion.div>

            {/* Focus Tracks */}
            <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs font-semibold text-slate-400">
              {heroTracks.map((track) => (
                <span key={track}>• {track}</span>
              ))}
            </div>
          </div>

          {/* Right Live Portal Card */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.15 }}
            className="lg:col-span-5"
          >
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl overflow-hidden backdrop-blur-xl">
              <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500/80" />
                  <span className="w-3 h-3 rounded-full bg-amber-400/80" />
                  <span className="w-3 h-3 rounded-full bg-emerald-400/80" />
                </div>
                <span className="text-[11px] font-mono text-slate-400">{codeSnippetFile}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                  LIVE
                </span>
              </div>

              <div className="p-5 font-mono text-xs leading-relaxed text-slate-300 space-y-1 border-b border-slate-800/80">
                <p><span className="text-primary-300">const</span> <span className="text-accent-300">club</span> = {'{'}</p>
                <p className="pl-4">name: <span className="text-emerald-300">&apos;{clubName}&apos;</span>,</p>
                <p className="pl-4">members: <span className="text-amber-300">{stats.activeMembers}</span>,</p>
                <p className="pl-4">eventsHosted: <span className="text-amber-300">{stats.totalEvents}</span>,</p>
                <p className="pl-4">registrationsOpen: <span className="text-amber-300">{String(site?.registrationOpen !== false)}</span></p>
                <p>{'};'}</p>
              </div>

              {/* Next Live Database Event */}
              <div className="p-5 bg-slate-950/60 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Next Featured Event
                  </span>
                  {nextEvent && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary/20 text-primary-300 capitalize">
                      {nextEvent.category}
                    </span>
                  )}
                </div>

                {nextEvent ? (
                  <>
                    <div>
                      <h3 className="font-bold text-white text-base">{nextEvent.name}</h3>
                      <p className="text-xs text-slate-400 mt-1 flex flex-wrap gap-3">
                        <span>{formatRealDate(nextEvent.date)}</span>
                        {nextEvent.venue && (
                          <>
                            <span>•</span>
                            <span>{nextEvent.venue}</span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Link
                        to={user ? `/dashboard/events/${nextEvent._id}` : '/login'}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-300 hover:text-white transition-colors"
                      >
                        {nextEvent.status === 'upcoming' ? 'Reserve your seat' : 'View event details'} <HiArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      {activePopupEvents.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setDismissedPopupEventIds([])}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-300 hover:text-white transition-colors cursor-pointer"
                        >
                          <HiPhoto className="w-3.5 h-3.5" />
                          View Poster
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div>
                    <h3 className="font-bold text-white text-sm">Upcoming Schedule In Preparation</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Sign in to check club announcements and event updates in real time.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>

        <a
          href="#about"
          aria-label="Scroll to What We Do"
          className="hidden md:flex absolute bottom-6 left-1/2 -translate-x-1/2 text-slate-500 hover:text-slate-300 transition-colors animate-bounce"
        >
          <HiChevronDown className="w-6 h-6" />
        </a>
      </header>

      {/* ── Animated Event Posters & Banners Showcase (Admin Controlled) ──── */}
      <LandingBannerCarousel
        banners={site?.landingBanners || []}
        autoPlay={site?.bannerAutoPlay !== false}
        intervalSeconds={site?.bannerIntervalSeconds ?? 4}
        animationEffect={site?.bannerAnimationEffect || 'slide'}
        user={user}
      />

      {/* ── 2. What We Do ─────────────────────────────────────────────────── */}
      {pillars.length > 0 && (
        <section id="about" className="py-24 max-w-7xl mx-auto px-6">
          <SectionHeading
            eyebrow={aboutEyebrow}
            title={aboutTitle}
            subtitle={aboutSubtitle}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pillars.map((item, idx) => {
              const Icon = PILLAR_ICONS[item.iconKey] || HiCodeBracket;
              return (
                <motion.div
                  key={item._id || `${item.title}-${idx}`}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all"
                >
                  <div className={`w-12 h-12 rounded-xl ${item.tone || 'bg-primary/10 text-primary'} flex items-center justify-center text-2xl mb-5`}>
                    <Icon />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{item.title}</h3>
                  <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── 3. Live Impact Stats (from MongoDB) ───────────────────────────── */}
      <section id="stats" className="py-20 bg-gradient-to-br from-slate-900 via-primary-950 to-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <Counter value={stats.activeMembers} label="Active Members" icon={HiUsers} />
          <Counter value={stats.totalEvents} label="Events Published" icon={HiCalendarDays} />
          <Counter value={stats.totalRegistrations} label="Event Registrations" icon={HiTrophy} />
          <Counter value={stats.totalGallery} label="Gallery Highlights" icon={HiPhoto} />
        </div>
      </section>

      {/* ── 4. Live Club Events ───────────────────────────────────────────── */}
      <section id="events" className="py-24 max-w-7xl mx-auto px-6">
        <SectionHeading
          eyebrow="Events &amp; Workshops"
          title="Upcoming &amp; Recent Events"
          subtitle="Register directly from the portal to receive an instant digital ticket pass and attendance tracking."
        />

        {loading ? (
          <div className="text-center py-12 text-slate-400 text-sm">Loading events...</div>
        ) : featuredEvents.length === 0 ? (
          <div className="text-center py-16 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <HiCalendarDays className="w-10 h-10 mx-auto text-slate-400 mb-3" />
            <p className="font-semibold text-slate-700 dark:text-slate-200">No events published yet</p>
            <p className="text-xs text-slate-500 mt-1">Events created by club administrators appear here automatically in real time.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {featuredEvents.map((evt) => (
              <div
                key={evt._id}
                className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between"
              >
                <div className="h-48 relative bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  {evt.banner ? (
                    <img
                      src={evt.banner}
                      alt={evt.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-secondary/20 text-primary">
                      <HiCalendarDays className="w-12 h-12" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 flex gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-md text-white text-[11px] font-bold uppercase tracking-wider">
                      {evt.category}
                    </span>
                  </div>
                  <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-white/90 text-slate-900 text-xs font-bold">
                    {evt.registrationFee > 0 ? `₹${evt.registrationFee}` : 'Free'}
                  </span>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-2">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                      {evt.name}
                    </h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm line-clamp-3 leading-relaxed">
                      {evt.description}
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-200/60 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1.5">
                        <HiCalendarDays className="w-4 h-4 text-primary" />
                        {formatRealDate(evt.date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <HiMapPin className="w-4 h-4 text-secondary" />
                        {evt.venue}
                      </span>
                    </div>

                    <Link
                      to={user ? `/dashboard/events/${evt._id}` : '/login'}
                      className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-slate-100 hover:bg-primary text-slate-800 hover:text-white dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-primary font-semibold text-sm transition-colors"
                    >
                      View Details &amp; Register <HiArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── 5. Core Team (from MongoDB) ───────────────────────────────────── */}
      <section id="team" className="py-24 bg-slate-100/80 dark:bg-slate-900/40 border-y border-slate-200/60 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6">
          <SectionHeading
            eyebrow={teamBatch ? `Batch ${teamBatch} Leadership` : 'Club Leadership'}
            title="Meet the Core Team"
            subtitle="Student coordinators, engineering leads, and organizers steering Coders Club GPREC."
          />

          {teamMembers.length === 0 ? (
            <div className="text-center py-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <HiUserGroup className="w-10 h-10 mx-auto text-slate-400 mb-3" />
              <p className="font-semibold text-slate-700 dark:text-slate-200">No team batch members published yet</p>
              <p className="text-xs text-slate-500 mt-1">Once core team rosters are added, members appear here automatically.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {teamMembers.map((member, idx) => (
                <div
                  key={member._id || idx}
                  className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-center space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex justify-center">
                      <Avatar name={member.name} src={member.photo} size="lg" className="ring-4 ring-primary/10" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-base">{member.name}</h3>
                      <p className="text-xs font-bold text-primary dark:text-primary-400 mt-0.5">
                        {member.role || member.position}
                      </p>
                      {(member.category || member.department) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {[member.category, member.department].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    {member.intro && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{member.intro}</p>
                    )}
                    {member.skills?.length > 0 && (
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                        {member.skills.slice(0, 3).map((skill) => (
                          <span
                            key={skill}
                            className="text-[11px] px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {(member.github || member.linkedIn) && (
                    <div className="flex justify-center gap-4 text-slate-400 pt-3 border-t border-slate-200/60 dark:border-slate-800">
                      {member.github && (
                        <a href={member.github} target="_blank" rel="noreferrer" aria-label={`${member.name} GitHub`} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                          <SiGithub className="w-4 h-4" />
                        </a>
                      )}
                      {member.linkedIn && (
                        <a href={member.linkedIn} target="_blank" rel="noreferrer" aria-label={`${member.name} LinkedIn`} className="hover:text-secondary transition-colors">
                          <SiLinkedin className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="text-center mt-10">
            <Link
              to={user ? '/dashboard/teams' : '/login'}
              className="inline-flex items-center gap-2 text-sm font-bold text-primary dark:text-primary-400 hover:underline"
            >
              View full batch roster <HiArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── 6. Club Gallery (from MongoDB) ────────────────────────────────── */}
      <section id="gallery" className="py-24 max-w-7xl mx-auto px-6">
        <SectionHeading
          eyebrow="Highlights"
          title="Moments from Campus"
          subtitle="Snapshots from coding competitions, workshops, and campus hackathons."
        />

        {galleryItems.length === 0 ? (
          <div className="text-center py-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <HiPhoto className="w-10 h-10 mx-auto text-slate-400 mb-3" />
            <p className="font-semibold text-slate-700 dark:text-slate-200">No gallery photos uploaded yet</p>
            <p className="text-xs text-slate-500 mt-1">Photos uploaded by club members and admins appear here immediately.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {galleryItems.map((item) => (
              <div
                key={item._id}
                className="group relative h-60 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 shadow-sm"
              >
                <img
                  src={item.url}
                  alt={item.caption}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/10 to-transparent flex flex-col justify-end p-5">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-accent-300">
                    {String(item.category || 'club_activities').replace(/_/g, ' ')}
                  </span>
                  <p className="text-sm font-bold text-white mt-0.5">{item.caption}</p>
                  {item.createdAt && (
                    <p className="text-[10px] text-slate-300 mt-0.5">{formatRealDate(item.createdAt)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── 7. Testimonials (from Admin/SuperAdmin Portal Content) ─────────── */}
      {testimonials.length > 0 && (
        <section className="py-24 bg-slate-100/80 dark:bg-slate-900/40 border-t border-slate-200/60 dark:border-slate-800/80">
          <div className="max-w-7xl mx-auto px-6">
            <SectionHeading
              eyebrow={site?.testimonialsEyebrow || 'Community Voices'}
              title={site?.testimonialsTitle || 'What GPREC Coders Say'}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {testimonials.map((t, idx) => (
                <div
                  key={t._id || `${t.author}-${idx}`}
                  className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-6"
                >
                  <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                  <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800">
                    <p className="font-bold text-slate-900 dark:text-white text-sm">{t.author}</p>
                    {t.meta && <p className="text-xs text-slate-500 dark:text-slate-400">{t.meta}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── 8. Contact Section ────────────────────────────────────────────── */}
      <section id="contact" className="py-24 max-w-7xl mx-auto px-6">
        <SectionHeading
          eyebrow="Get in Touch"
          title={`Contact ${clubName}`}
          subtitle="Have a question about upcoming events, sponsorship, or club membership? Send us a message directly."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 p-8 rounded-2xl bg-slate-900 text-white space-y-6 flex flex-col justify-between">
            <div className="space-y-6">
              <div>
                <h3 className="text-xl font-bold">{site?.college || 'GPREC Coding Community'}</h3>
                <p className="text-sm text-slate-400 mt-1">
                  Open to students across all engineering branches.
                </p>
              </div>

              <div className="space-y-4 text-sm text-slate-300">
                <div className="flex items-start gap-3">
                  <HiMapPin className="w-5 h-5 text-accent-300 shrink-0 mt-0.5" />
                  <span>{campusLocation}</span>
                </div>
                {contactEmail && (
                  <div className="flex items-center gap-3">
                    <HiEnvelope className="w-5 h-5 text-accent-300 shrink-0" />
                    <a href={`mailto:${contactEmail}`} className="hover:text-white transition-colors">
                      {contactEmail}
                    </a>
                  </div>
                )}
              </div>
            </div>

            {(site?.github || site?.linkedIn || site?.instagram) && (
              <div className="pt-6 border-t border-slate-800 flex items-center gap-4 text-xl text-slate-400">
                {site.github && (
                  <a href={site.github} target="_blank" rel="noreferrer" aria-label="GitHub" className="hover:text-white transition-colors">
                    <SiGithub />
                  </a>
                )}
                {site.linkedIn && (
                  <a href={site.linkedIn} target="_blank" rel="noreferrer" aria-label="LinkedIn" className="hover:text-white transition-colors">
                    <SiLinkedin />
                  </a>
                )}
                {site.instagram && (
                  <a href={site.instagram} target="_blank" rel="noreferrer" aria-label="Instagram" className="hover:text-white transition-colors">
                    <SiInstagram />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
            {contactSuccess ? (
              <div className="py-12 text-center space-y-3">
                <HiCheckCircle className="w-12 h-12 text-emerald-500 mx-auto" />
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">Message Sent</h4>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Thank you for reaching out. Our team will review your inquiry shortly.
                </p>
                <button
                  onClick={() => setContactSuccess(false)}
                  className="mt-2 px-5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-bold cursor-pointer"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4">
                {contactError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                    {contactError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1.5">Your Name</label>
                    <input
                      type="text"
                      required
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      placeholder="Full Name"
                      className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                      placeholder="student@gprec.ac.in"
                      className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Subject</label>
                  <input
                    type="text"
                    required
                    value={contactForm.subject}
                    onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                    placeholder="Workshop inquiry or collaboration"
                    className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Message</label>
                  <textarea
                    rows={4}
                    required
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    placeholder="Write your message here..."
                    className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={contactLoading}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm shadow-lg shadow-primary/25 hover:opacity-95 transition-all disabled:opacity-60 cursor-pointer"
                >
                  <HiPaperAirplane className="w-4 h-4" />
                  {contactLoading ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* ── 9. Bottom CTA ─────────────────────────────────────────────────── */}
      <section className="py-20 bg-gradient-to-r from-primary via-secondary to-accent text-white">
        <div className="max-w-4xl mx-auto px-6 text-center space-y-6">
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight">
            {ctaTitle}
          </h2>
          <p className="text-slate-100 max-w-xl mx-auto text-sm md:text-base">
            {ctaSubtitle}
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link
              to={user ? '/dashboard' : site?.registrationOpen === false ? '/login' : '/register'}
              className="px-8 py-3.5 rounded-xl bg-white text-slate-900 font-bold text-sm shadow-xl hover:bg-slate-100 transition-colors"
            >
              {user ? 'Open Dashboard' : site?.registrationOpen === false ? 'Sign In' : 'Create Student Account'}
            </Link>
            {!user && site?.registrationOpen !== false && (
              <Link
                to="/login"
                className="px-8 py-3.5 rounded-xl border border-white/30 text-white font-bold text-sm hover:bg-white/10 transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </section>

      <Footer settings={site} />

      <EventPosterPopup
        events={visiblePopupEvents}
        user={user}
        onClose={handleCloseEventPopup}
      />
    </div>
  );
};

export default Landing;
