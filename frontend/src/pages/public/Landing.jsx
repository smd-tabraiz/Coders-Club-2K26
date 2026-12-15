import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiUsers,
  HiCalendarDays,
  HiCodeBracket,
  HiTrophy,
  HiBars3,
  HiXMark,
  HiSun,
  HiMoon,
  HiMapPin,
  HiEnvelope,
  HiArrowRight,
  HiCpuChip,
  HiRocketLaunch,
  HiAcademicCap,
  HiCommandLine,
  HiCheckCircle,
  HiPaperAirplane,
  HiPhoto,
  HiUserGroup,
  HiClipboardDocument,
  HiCheck,
  HiArrowsPointingOut,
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
import ClubLogo from '../../components/ui/ClubLogo';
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

// ─── Viewport-Aware Live Telemetry Counter ───────────────────────────────────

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
    if (!hasStarted || target === 0) return;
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
      className="group p-6 sm:p-7 flex flex-col justify-between gap-4 hover:bg-primary/[0.03] dark:hover:bg-white/[0.03] transition-colors"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <div className="p-2 rounded-lg bg-primary/10 text-primary dark:text-accent-300 group-hover:bg-primary group-hover:text-white transition-colors">
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="flex items-baseline gap-2.5">
        <h3 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight">
          {displayedCount}
        </h3>
        <span className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
          LIVE
        </span>
      </div>
    </div>
  );
};

// ─── Editorial Section Heading Helper ────────────────────────────────────────

const SectionHeading = ({ eyebrow, title, subtitle, align = 'center' }) => (
  <div
    className={`space-y-3 mb-12 ${
      align === 'center' ? 'text-center max-w-2xl mx-auto' : 'max-w-2xl'
    }`}
  >
    <div
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary dark:text-primary-300 text-[11px] font-bold uppercase tracking-widest ${
        align === 'center' ? 'mx-auto' : ''
      }`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-primary" />
      <span>{eyebrow}</span>
    </div>
    <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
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

  // Interactive Section Filters
  const [eventFilter, setEventFilter] = useState('all');
  const [teamCategoryFilter, setTeamCategoryFilter] = useState('all');
  const [lightboxImage, setLightboxImage] = useState(null);
  const [emailCopied, setEmailCopied] = useState(false);

  // 100% live database state (hydrated cleanly from cache to prevent refresh flicker)
  const [events, setEvents] = useState(() => {
    try {
      const cached = localStorage.getItem('cc_public_events');
      const parsed = cached ? JSON.parse(cached) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamBatch, setTeamBatch] = useState('');
  const [galleryItems, setGalleryItems] = useState([]);
  const [stats, setStats] = useState({
    activeMembers: 0,
    totalEvents: 0,
    totalRegistrations: 0,
    totalGallery: 0,
  });
  const [site, setSite] = useState(() => {
    try {
      const cached = localStorage.getItem('cc_public_settings');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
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

  const applyEvents = useCallback((list) => {
    const safeList = Array.isArray(list) ? list : [];
    setEvents(safeList);
    try {
      localStorage.setItem('cc_public_events', JSON.stringify(safeList.slice(0, 12)));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const loadEvents = useCallback(async () => {
    try {
      const res = await getAllEvents();
      applyEvents(res.data?.data || []);
    } catch {
      // keep existing state on transient failure
    }
  }, [applyEvents]);

  const loadTeams = useCallback(async () => {
    try {
      const res = await getTeams();
      const batches = res.data?.data || [];
      const nonEmptyBatch =
        batches.find((b) => Array.isArray(b.members) && b.members.length > 0) || batches[0];
      if (nonEmptyBatch) {
        setTeamBatch(nonEmptyBatch.batch || '');
        setTeamMembers(nonEmptyBatch.members || []);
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

  const applyPublicSettings = useCallback((data) => {
    if (!data) return;
    setSite(data);
    try {
      localStorage.setItem('cc_public_settings', JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await getPublicSettings();
      if (res.data?.data) applyPublicSettings(res.data.data);
    } catch {
      // keep existing state
    }
  }, [applyPublicSettings]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 36);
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
          applyEvents(eventsRes.value.data?.data || []);
        }
        if (teamsRes.status === 'fulfilled') {
          const batches = teamsRes.value.data?.data || [];
          const nonEmptyBatch =
            batches.find((b) => Array.isArray(b.members) && b.members.length > 0) || batches[0];
          if (nonEmptyBatch) {
            setTeamBatch(nonEmptyBatch.batch || '');
            setTeamMembers(nonEmptyBatch.members || []);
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
          applyPublicSettings(settingsRes.value.data.data);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyEvents, applyPublicSettings]);

  // Real-time Socket.IO listeners
  useSocketEvent('events:updated', loadEvents);
  useSocketEvent('teams:updated', loadTeams);
  useSocketEvent('gallery:updated', loadGallery);
  useSocketEvent('stats:updated', loadStats);
  useSocketEvent('settings:updated', (payload) => {
    if (payload?.settings) {
      applyPublicSettings(payload.settings);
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

  const handleCopyEmail = (email) => {
    if (!email || !navigator.clipboard) return;
    navigator.clipboard.writeText(email).then(() => {
      setEmailCopied(true);
      setTimeout(() => setEmailCopied(false), 2000);
    });
  };

  const clubName = site?.clubName || 'Coders Club GPREC';
  const heroBadge =
    !site?.heroBadge || site.heroBadge === 'G. Pulla Reddy Engineering College · Official Coding Chapter'
      ? 'Kurnool, Andhra Pradesh · Official Technical Chapter'
      : site.heroBadge;
  const heroTitle =
    !site?.heroTitle || /^build,\s*compete/i.test(site.heroTitle)
      ? 'G. Pulla Reddy Engineering College'
      : site.heroTitle;
  const heroHighlight =
    !site?.heroHighlight || site.heroHighlight === 'Ship Real Software'
      ? "Coders' Club"
      : site.heroHighlight;
  const heroDepartment =
    !site?.facultyCoordinator || site.facultyCoordinator === 'Department of CSE, GPREC'
      ? 'Department of ECS'
      : site.facultyCoordinator;
  const heroSubtitle =
    site?.heroSubtitle ||
    "Coders' Club (Department of ECS) empowers student engineers through algorithmic contests, full-stack bootcamps, campus hackathons, and collaborative project mentorship.";
  const heroTracks =
    Array.isArray(site?.heroTracks) && site.heroTracks.length > 0
      ? site.heroTracks
      : ['DSA & Competitive Coding', 'Full-Stack Web', 'AI / ML & Cloud', 'Open Source'];
  const aboutEyebrow = site?.aboutEyebrow || 'What We Do';
  const aboutTitle = site?.aboutTitle || 'Built for Student Engineers';
  const aboutSubtitle =
    site?.aboutSubtitle ||
    'Initiatives designed to bridge the gap between university coursework and production software engineering.';
  const pillars = Array.isArray(site?.pillars) ? site.pillars : DEFAULT_PILLARS;
  const testimonials = Array.isArray(site?.testimonials) ? site.testimonials : [];
  const campusLocation =
    site?.campusLocation || 'G. Pulla Reddy Engineering College, Kurnool, Andhra Pradesh 518007';
  const contactEmail = site?.email || 'codersclub@gprec.ac.in';
  const ctaTitle = site?.ctaTitle || 'Ready to Level Up Your Engineering Skills?';
  const ctaSubtitle =
    site?.ctaSubtitle ||
    'Create your student account to register for upcoming contests, download event tickets, and track your participation.';

  const filteredEvents = useMemo(() => {
    let list = events || [];
    if (eventFilter === 'upcoming') {
      list = list.filter((ev) => !isEventCompleted(ev));
    } else if (eventFilter !== 'all') {
      list = list.filter((ev) => String(ev.category || '').toLowerCase() === eventFilter);
    }
    return list.slice(0, 6);
  }, [events, eventFilter]);

  const teamCategories = useMemo(() => {
    const cats = new Set();
    (teamMembers || []).forEach((m) => {
      if (m.category) cats.add(m.category);
    });
    return ['all', ...Array.from(cats)];
  }, [teamMembers]);

  const displayedTeamMembers = useMemo(() => {
    const list =
      teamCategoryFilter === 'all'
        ? teamMembers
        : teamMembers.filter((m) => m.category === teamCategoryFilter);
    return list.slice(0, 8);
  }, [teamMembers, teamCategoryFilter]);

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
    <div
      id="home"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300 overflow-x-hidden"
    >
      {/* ── 1. Floating Glass Architecture Navbar ──────────────────────────── */}
      <div className="fixed top-0 left-0 w-full z-50 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none">
        <nav
          className={`pointer-events-auto max-w-7xl mx-auto rounded-2xl transition-all duration-300 px-4 sm:px-6 ${
            scrolled
              ? 'bg-white/95 dark:bg-slate-950/90 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800/80 shadow-lg shadow-slate-900/5 py-3'
              : 'bg-white/85 dark:bg-slate-900/75 backdrop-blur-xl border border-slate-200/70 dark:border-white/10 shadow-sm py-3.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <Link to="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0 group">
              <ClubLogo size="md" alt={`${clubName} Logo`} />
              <div className="leading-tight min-w-0">
                <span className="block font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white truncate">
                  {clubName}
                </span>
                <span className="block text-[9px] sm:text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400 truncate">
                  {site?.tagline || 'Code. Build. Innovate.'}
                </span>
              </div>
            </Link>

            {/* Desktop Nav Pill Links */}
            <div className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800">
              {navLinks.map((link) => (
                <a
                  key={link.name}
                  href={link.href}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-primary dark:hover:text-primary-300 hover:shadow-sm transition-all"
                >
                  {link.name}
                </a>
              ))}
            </div>

            {/* Right Controls with Dark / Light Button */}
            <div className="hidden md:flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <HiSun className="w-4 h-4" />
                    <span className="hidden lg:inline text-slate-200">Light</span>
                  </>
                ) : (
                  <>
                    <HiMoon className="w-4 h-4" />
                    <span className="hidden lg:inline">Dark</span>
                  </>
                )}
              </button>

              {user ? (
                <Link
                  to="/dashboard"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-semibold text-xs shadow-md shadow-primary/20 hover:opacity-95 transition-all"
                >
                  Open Portal
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
                  >
                    Sign In
                  </Link>
                  {site?.registrationOpen !== false && (
                    <Link
                      to="/register"
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-semibold text-xs shadow-md shadow-primary/20 hover:opacity-95 transition-all"
                    >
                      Join Club
                    </Link>
                  )}
                </>
              )}
            </div>

            {/* Mobile Controls with Dark / Light Button */}
            <div className="flex items-center gap-1.5 md:hidden">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-amber-300 border border-slate-200/70 dark:border-slate-800 cursor-pointer"
              >
                {theme === 'dark' ? <HiSun className="w-5 h-5" /> : <HiMoon className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="p-2 rounded-lg text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
              >
                <HiBars3 className="w-6 h-6" />
              </button>
            </div>
          </div>
        </nav>
      </div>

      {/* Mobile Nav Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed inset-0 z-50 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl text-slate-900 dark:text-white flex flex-col justify-center items-center gap-6 p-6"
          >
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
              className="absolute top-6 right-6 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-800 dark:text-white cursor-pointer"
            >
              <HiXMark className="w-7 h-7" />
            </button>
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-xl font-bold text-slate-700 dark:text-slate-200 hover:text-primary dark:hover:text-white transition-colors"
              >
                {link.name}
              </a>
            ))}
            <div className="flex flex-col w-full max-w-xs gap-3 pt-4">
              {user ? (
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-primary to-secondary text-white text-center font-bold shadow-md"
                >
                  Open Portal
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-3 rounded-xl border border-slate-200 dark:border-white/20 text-slate-800 dark:text-white text-center font-semibold"
                  >
                    Sign In
                  </Link>
                  {site?.registrationOpen !== false && (
                    <Link
                      to="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-primary to-secondary text-white text-center font-bold shadow-md"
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

      {/* ── 2. Top Home Slideshow Stage (Landing Pages + Hero One by One) ── */}
      <header>
        {site?.siteNoticeBanner && (
          <div className="pt-20 sm:pt-24 px-3 sm:px-6 bg-slate-50 dark:bg-slate-950 -mb-16 sm:-mb-20 relative z-20">
            <div className="max-w-[1440px] mx-auto px-4 py-2 rounded-xl bg-gradient-to-r from-primary/10 via-secondary/10 to-accent/10 border border-primary/20 text-center text-xs sm:text-sm font-semibold text-primary dark:text-primary-200">
              {site.siteNoticeBanner}
            </div>
          </div>
        )}
        <LandingBannerCarousel
          banners={site?.landingBanners || []}
          events={events}
          eventsLoading={loading && events.length === 0}
          autoPlay={site?.bannerAutoPlay !== false}
          intervalSeconds={site?.bannerIntervalSeconds ?? 4}
          animationEffect={site?.bannerAnimationEffect || 'slide'}
          user={user}
          hasPopupPosters={activePopupEvents.length > 0}
          onOpenPoster={() => setDismissedPopupEventIds([])}
          heroData={{
            clubName,
            heroBadge,
            heroTitle,
            heroHighlight,
            heroDepartment,
            heroSubtitle,
            heroTracks,
            stats,
            registrationOpen: site?.registrationOpen,
          }}
        />
      </header>

      {/* ── 3. What We Do: Balanced 3-Column Feature Grid ─────────────────── */}
      {pillars.length > 0 && (
        <section id="about" className="pt-4 pb-16 sm:pt-6 sm:pb-20 max-w-7xl mx-auto px-6 scroll-mt-24">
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
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  className="group relative h-full p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-6 overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className={`w-12 h-12 rounded-xl ${
                        item.tone || 'bg-primary/10 text-primary'
                      } flex items-center justify-center text-2xl shrink-0 group-hover:scale-105 transition-transform`}
                    >
                      <Icon />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-300 dark:text-slate-700 group-hover:text-primary/70 transition-colors">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2 group-hover:text-primary dark:group-hover:text-primary-300 transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── 4. Impact Telemetry Strip (from MongoDB) ───────────────────────── */}
      <section
        id="stats"
        className="bg-white dark:bg-slate-900/80 border-y border-slate-200/90 dark:border-slate-800 relative overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-primary/[0.04] via-secondary/[0.03] to-accent/[0.04] dark:from-primary/10 dark:via-transparent dark:to-accent/10 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/90 dark:divide-slate-800 [&>*:nth-child(odd)]:border-r [&>*:nth-child(odd)]:border-slate-200/90 dark:[&>*:nth-child(odd)]:border-slate-800 lg:[&>*:nth-child(odd)]:border-r-0">
            <Counter value={stats.activeMembers} label="Active Members" icon={HiUsers} />
            <Counter value={stats.totalEvents} label="Events Published" icon={HiCalendarDays} />
            <Counter value={stats.totalRegistrations} label="Registrations" icon={HiTrophy} />
            <Counter value={stats.totalGallery} label="Gallery Highlights" icon={HiPhoto} />
          </div>
        </div>
      </section>

      {/* ── 5. Live Club Events Showcase + Interactive Filters ────────────── */}
      <section id="events" className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <div className="mb-12">
          <SectionHeading
            eyebrow="Events & Workshops"
            title="Upcoming & Recent Events"
            subtitle="Register directly from the portal for instant digital tickets, venue updates, and verified certificates."
          />

          {/* Interactive Category Filter Pills */}
          <div className="flex flex-wrap justify-center gap-2 -mt-4">
            {[
              { id: 'all', label: 'All Events' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'workshop', label: 'Workshops' },
              { id: 'hackathon', label: 'Hackathons' },
              { id: 'competition', label: 'Competitions' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEventFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  eventFilter === tab.id
                    ? 'bg-primary text-white shadow-md shadow-primary/25'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-primary/40 hover:text-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-400 text-sm">Loading events...</div>
        ) : filteredEvents.length === 0 ? (
          <div className="text-center py-16 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <HiCalendarDays className="w-10 h-10 mx-auto text-slate-400 mb-3" />
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              No events match this filter
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Events created by club administrators appear here automatically in real time.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredEvents.map((evt) => {
              const completed = isEventCompleted(evt);
              return (
                <div
                  key={evt._id}
                  className="group rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5 transition-all flex flex-col justify-between"
                >
                  <div className="h-48 relative bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {evt.banner ? (
                      <img
                        src={evt.banner}
                        alt={evt.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/15 to-secondary/15 text-primary">
                        <HiCalendarDays className="w-12 h-12" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/65 via-transparent to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-white/95 dark:bg-slate-950/80 backdrop-blur-md text-slate-900 dark:text-white text-[11px] font-bold uppercase tracking-wider shadow-sm">
                        {evt.category}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg backdrop-blur-md text-[10px] font-bold uppercase tracking-wider shadow-sm ${
                          completed
                            ? 'bg-slate-700/85 text-white'
                            : 'bg-emerald-500 text-white'
                        }`}
                      >
                        {completed ? 'Completed' : 'Open'}
                      </span>
                    </div>
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-xs font-bold shadow-sm">
                      {evt.registrationFee > 0 ? `₹${evt.registrationFee}` : 'Free'}
                    </span>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div className="space-y-2">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug group-hover:text-primary transition-colors">
                        {evt.name}
                      </h3>
                      <p className="text-slate-600 dark:text-slate-400 text-sm line-clamp-3 leading-relaxed">
                        {evt.description}
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-200/70 dark:border-slate-800">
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
              );
            })}
          </div>
        )}
      </section>

      {/* ── 6. Core Team with Domain Category Tabs (from MongoDB) ─────────── */}
      <section
        id="team"
        className="py-16 sm:py-24 bg-slate-100/70 dark:bg-slate-900/40 border-y border-slate-200/80 dark:border-slate-800/80 scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="mb-12">
            <SectionHeading
              eyebrow={teamBatch ? `Batch ${teamBatch} Leadership` : 'Club Leadership'}
              title="Meet the Core Team"
              subtitle="Student coordinators, engineering leads, and organizers steering Coders Club GPREC."
            />

            {teamCategories.length > 1 && (
              <div className="flex flex-wrap justify-center gap-2 -mt-4">
                {teamCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTeamCategoryFilter(cat)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                      teamCategoryFilter === cat
                        ? 'bg-primary text-white shadow-md shadow-primary/25'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-primary/40 hover:text-primary'
                    }`}
                  >
                    {cat === 'all' ? 'All Teams' : cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {displayedTeamMembers.length === 0 ? (
            <div className="text-center py-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <HiUserGroup className="w-10 h-10 mx-auto text-slate-400 mb-3" />
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                No team batch members published yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Once core team rosters are added, members appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {displayedTeamMembers.map((member, idx) => (
                <div
                  key={member._id || idx}
                  className="group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5 transition-all text-center space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex justify-center">
                      <Avatar
                        name={member.name}
                        src={member.photo}
                        size="lg"
                        className="ring-4 ring-primary/10 group-hover:ring-primary/30 transition-all"
                      />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-base">
                        {member.name}
                      </h3>
                      <p className="text-xs font-bold text-primary dark:text-primary-400 mt-0.5">
                        {member.role || member.position}
                      </p>
                      {(member.category || member.department) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {[member.category, member.department].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    {member.intro && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {member.intro}
                      </p>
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
                        <a
                          href={member.github}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${member.name} GitHub`}
                          className="hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <SiGithub className="w-4 h-4" />
                        </a>
                      )}
                      {member.linkedIn && (
                        <a
                          href={member.linkedIn}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${member.name} LinkedIn`}
                          className="hover:text-secondary transition-colors"
                        >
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

      {/* ── 7. Editorial Bento Gallery with Lightbox (from MongoDB) ───────── */}
      <section id="gallery" className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <SectionHeading
          eyebrow="Highlights"
          title="Moments from Campus"
          subtitle="Click any snapshot from our coding competitions, workshops, and campus hackathons to expand."
        />

        {galleryItems.length === 0 ? (
          <div className="text-center py-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <HiPhoto className="w-10 h-10 mx-auto text-slate-400 mb-3" />
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              No gallery photos uploaded yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Photos uploaded by club members and admins appear here immediately.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {galleryItems.map((item, idx) => {
              const spanClass =
                galleryItems.length >= 4 && idx === 0
                  ? 'sm:col-span-2 lg:col-span-2 h-56 sm:h-72'
                  : 'h-56 sm:h-72';
              return (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setLightboxImage(item)}
                  className={`${spanClass} group relative rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/90 dark:border-slate-800 shadow-sm text-left cursor-pointer`}
                >
                  <img
                    src={item.url}
                    alt={item.caption}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 right-3 p-2 rounded-lg bg-white/90 dark:bg-slate-950/75 text-slate-800 dark:text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
                    <HiArrowsPointingOut className="w-4 h-4" />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/15 to-transparent flex flex-col justify-end p-5">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-accent-200">
                      {String(item.category || 'club_activities').replace(/_/g, ' ')}
                    </span>
                    <p className="text-sm font-bold text-white mt-0.5 line-clamp-1">
                      {item.caption}
                    </p>
                    {item.createdAt && (
                      <p className="text-[10px] text-slate-200 mt-0.5">
                        {formatRealDate(item.createdAt)}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ── 8. Testimonials (from Admin/SuperAdmin Portal Content) ─────────── */}
      {testimonials.length > 0 && (
        <section className="py-24 bg-slate-100/70 dark:bg-slate-900/40 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="max-w-7xl mx-auto px-6">
            <SectionHeading
              eyebrow={site?.testimonialsEyebrow || 'Community Voices'}
              title={site?.testimonialsTitle || 'What GPREC Coders Say'}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {testimonials.map((t, idx) => (
                <div
                  key={t._id || `${t.author}-${idx}`}
                  className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-6"
                >
                  <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                  <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800">
                    <p className="font-bold text-slate-900 dark:text-white text-sm">{t.author}</p>
                    {t.meta && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t.meta}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── 9. Contact Section ────────────────────────────────────────────── */}
      <section id="contact" className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <SectionHeading
          eyebrow="Get in Touch"
          title={`Contact ${clubName}`}
          subtitle="Have a question about upcoming events, sponsorship, or club membership? Send us a message directly."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          <div className="lg:col-span-5 p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-primary-50 via-white to-secondary-50 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white border border-primary/15 dark:border-slate-800 shadow-sm space-y-6 flex flex-col justify-between relative overflow-hidden">
            <div className="space-y-6 relative z-10">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-primary dark:text-accent-300">
                  Direct Channel
                </span>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {site?.college || 'GPREC Coding Community'}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Open to students across all engineering branches.
                </p>
              </div>

              <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
                <div className="flex items-start gap-3">
                  <HiMapPin className="w-5 h-5 text-primary dark:text-accent-300 shrink-0 mt-0.5" />
                  <span>{campusLocation}</span>
                </div>
                {contactEmail && (
                  <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HiEnvelope className="w-4 h-4 text-secondary dark:text-accent-300 shrink-0" />
                      <a
                        href={`mailto:${contactEmail}`}
                        className="truncate text-slate-800 dark:text-slate-200 hover:text-primary dark:hover:text-white transition-colors text-xs sm:text-sm font-medium"
                      >
                        {contactEmail}
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyEmail(contactEmail)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-primary/10 dark:hover:bg-white/20 text-[11px] font-semibold text-slate-700 dark:text-white hover:text-primary shrink-0 cursor-pointer transition-colors"
                    >
                      {emailCopied ? (
                        <>
                          <HiCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />{' '}
                          Copied
                        </>
                      ) : (
                        <>
                          <HiClipboardDocument className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {(site?.github || site?.linkedIn || site?.instagram) && (
              <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-4 text-xl text-slate-500 dark:text-slate-400 relative z-10">
                {site.github && (
                  <a
                    href={site.github}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="GitHub"
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <SiGithub />
                  </a>
                )}
                {site.linkedIn && (
                  <a
                    href={site.linkedIn}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="LinkedIn"
                    className="hover:text-secondary dark:hover:text-white transition-colors"
                  >
                    <SiLinkedin />
                  </a>
                )}
                {site.instagram && (
                  <a
                    href={site.instagram}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Instagram"
                    className="hover:text-rose-500 dark:hover:text-white transition-colors"
                  >
                    <SiInstagram />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm">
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
                    <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      placeholder="Full Name"
                      className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                      placeholder="student@gprec.ac.in"
                      className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={contactForm.subject}
                    onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                    placeholder="Workshop inquiry or collaboration"
                    className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                    Message
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    placeholder="Write your message here..."
                    className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm text-slate-900 dark:text-white resize-none"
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

      {/* ── 10. Architectural Bottom CTA ──────────────────────────────────── */}
      <section className="py-24 bg-gradient-to-br from-primary-50 via-white to-accent-50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white relative overflow-hidden border-t border-slate-200 dark:border-slate-800">
        <div
          className="absolute inset-0 opacity-50 dark:opacity-20 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(124,58,237,0.12) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />
        <div className="max-w-4xl mx-auto px-6 text-center space-y-6 relative z-10">
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {ctaTitle}
          </h2>
          <p className="text-slate-600 dark:text-slate-300 max-w-xl mx-auto text-sm md:text-base leading-relaxed">
            {ctaSubtitle}
          </p>
          <div className="flex flex-wrap justify-center gap-4 pt-2">
            <Link
              to={user ? '/dashboard' : site?.registrationOpen === false ? '/login' : '/register'}
              className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-primary via-secondary to-accent text-white font-bold text-sm shadow-xl shadow-primary/25 hover:opacity-95 transition-all"
            >
              {user
                ? 'Open Dashboard'
                : site?.registrationOpen === false
                ? 'Sign In'
                : 'Create Student Account'}
            </Link>
            {!user && site?.registrationOpen !== false && (
              <Link
                to="/login"
                className="px-8 py-3.5 rounded-xl border border-slate-200 dark:border-white/20 bg-white dark:bg-white/5 text-slate-800 dark:text-white font-bold text-sm hover:border-primary/40 hover:text-primary dark:hover:bg-white/10 shadow-sm transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </section>

      <Footer settings={site} lightOnly={theme !== 'dark'} />

      {/* Gallery Lightbox Modal */}
      <AnimatePresence>
        {lightboxImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close preview"
                className="absolute top-3 right-3 z-10 p-2 rounded-xl bg-white/90 dark:bg-slate-950/80 text-slate-800 dark:text-white hover:bg-white dark:hover:bg-slate-800 shadow-sm cursor-pointer"
              >
                <HiXMark className="w-5 h-5" />
              </button>
              <img
                src={lightboxImage.url}
                alt={lightboxImage.caption}
                className="w-full max-h-[75vh] object-contain bg-slate-100 dark:bg-black"
              />
              <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-2 text-slate-900 dark:text-white border-t border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-primary dark:text-accent-300">
                    {String(lightboxImage.category || 'club_activities').replace(/_/g, ' ')}
                  </span>
                  <p className="font-bold text-sm sm:text-base">{lightboxImage.caption}</p>
                </div>
                {lightboxImage.createdAt && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {formatRealDate(lightboxImage.createdAt)}
                  </span>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <EventPosterPopup
        events={visiblePopupEvents}
        user={user}
        onClose={handleCloseEventPopup}
      />
    </div>
  );
};

export default Landing;
