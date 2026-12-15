import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  HiCog6Tooth,
  HiCheckCircle,
  HiBuildingOffice2,
  HiSparkles,
  HiSquares2X2,
  HiChatBubbleLeftRight,
  HiPlus,
  HiTrash,
  HiAdjustmentsHorizontal,
  HiPhoto,
  HiEnvelope,
  HiWrenchScrewdriver,
} from 'react-icons/hi2';
import { getSettings, updateSettings } from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';
import LandingBannersManager from '../../components/events/LandingBannersManager';
import EmailSettingsPanel from '../../components/settings/EmailSettingsPanel';

const ICON_OPTIONS = [
  { value: 'command', label: 'Command / DSA' },
  { value: 'cpu', label: 'CPU / Workshops' },
  { value: 'rocket', label: 'Rocket / Hackathons' },
  { value: 'trophy', label: 'Trophy / Competitions' },
  { value: 'academic', label: 'Academic / Mentorship' },
  { value: 'code', label: 'Code / Open Source' },
];

const TONE_OPTIONS = [
  { value: 'bg-primary/10 text-primary dark:text-primary-300', label: 'Primary Violet' },
  { value: 'bg-secondary/10 text-secondary dark:text-secondary-300', label: 'Secondary Blue' },
  { value: 'bg-accent/10 text-accent-600 dark:text-accent-300', label: 'Accent Cyan' },
  { value: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', label: 'Amber Gold' },
  { value: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', label: 'Emerald Green' },
  { value: 'bg-rose-500/10 text-rose-600 dark:text-rose-400', label: 'Rose Pink' },
];

const DEFAULT_FORM = {
  clubName: 'Coders Club GPREC',
  shortCode: 'CC',
  tagline: 'Code. Build. Innovate.',
  college: 'G. Pulla Reddy Engineering College',
  campusLocation: 'G. Pulla Reddy Engineering College, Kurnool, Andhra Pradesh 518007',
  facultyCoordinator: 'Department of ECS',
  footerDescription:
    "The official student coding community at G. Pulla Reddy Engineering College (Department of ECS) — advancing DSA, software engineering, and collaborative building.",
  email: 'codersclub@gprec.ac.in',
  phone: '',
  website: 'https://gprec.ac.in',
  linkedIn: '',
  github: '',
  instagram: '',
  mapEmbedUrl:
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3838.223846663246!2d78.03152641477759!3d15.820986789033327!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bb5e33d4e0e5a87%3A0xe54fb77d0cf0c451!2sG.Pulla%20Reddy%20Engineering%20College!5e0!3m2!1sen!2sin!4v1689255655021!5m2!1sen!2sin',
  heroBadge: 'Kurnool, Andhra Pradesh · Official Technical Chapter',
  heroTitle: 'G. Pulla Reddy Engineering College',
  heroHighlight: "Coders' Club",
  heroSubtitle:
    "Coders' Club (Department of ECS) connects ambitious student engineers through weekly algorithmic contests, hands-on full-stack bootcamps, campus hackathons, and peer mentorship.",
  heroTracks: ['DSA & Competitive Coding', 'Full-Stack Web', 'AI / ML & Cloud', 'Open Source'],
  codeSnippetFile: 'coders-club-gprec.ts',
  aboutEyebrow: 'What We Do',
  aboutTitle: 'Built for Student Engineers',
  aboutSubtitle:
    'Initiatives designed to bridge the gap between university coursework and production software engineering.',
  pillars: [],
  testimonialsEyebrow: 'Community Voices',
  testimonialsTitle: 'What GPREC Coders Say',
  testimonials: [],
  ctaTitle: 'Ready to Level Up Your Engineering Skills?',
  ctaSubtitle:
    'Create your student account to register for upcoming contests, download event tickets, and track your participation.',
  registrationOpen: true,
  allowGuestView: true,
  maxTeamSize: 5,
  certificatePrefix: 'CC-GPREC',
  underConstruction: false,
  underConstructionTitle: 'Application Under Construction',
  underConstructionMessage:
    "We are upgrading the Coders' Club GPREC portal with new features. Please check back shortly!",
  underConstructionEta: '',
  siteNoticeBanner: '',
  landingBanners: [],
  bannerAutoPlay: true,
  bannerIntervalSeconds: 4,
  bannerAnimationEffect: 'slide',
  smtpService: '',
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: '',
  smtpPass: '',
  emailFrom: '',
  hasSmtpPass: false,
  emailStatus: null,
};

const SettingsSection = ({ title, subtitle, icon: Icon, children }) => (
  <Card className="space-y-5">
    <div className="flex items-center gap-3 pb-4 border-b border-slate-200/10">
      <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <h3 className="font-bold text-slate-800 dark:text-white text-base">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
    {children}
  </Card>
);

const SettingsField = ({ label, name, value, onChange, type = 'text', placeholder, multiline = false, rows = 3 }) => (
  <div>
    <label className="block text-xs font-semibold text-slate-500 mb-1.5">{label}</label>
    {multiline ? (
      <textarea
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm transition-all resize-y"
      />
    ) : (
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm transition-all"
      />
    )}
  </div>
);

const SettingsToggle = ({ label, name, checked, onChange, description }) => (
  <div className="flex items-center justify-between py-2.5">
    <div>
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</p>
      {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
    </div>
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" name={name} checked={checked} onChange={onChange} className="sr-only peer" />
      <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
    </label>
  </div>
);

const TABS = [
  { id: 'general', label: 'Club & Contact', icon: HiBuildingOffice2 },
  { id: 'landing', label: 'Hero & CTA', icon: HiSparkles },
  { id: 'banners', label: 'Landing Pages & Banners', icon: HiPhoto },
  { id: 'pillars', label: 'What We Do', icon: HiSquares2X2 },
  { id: 'testimonials', label: 'Testimonials', icon: HiChatBubbleLeftRight },
  { id: 'email', label: 'Email (Nodemailer)', icon: HiEnvelope },
  { id: 'maintenance', label: 'Under Construction', icon: HiWrenchScrewdriver },
  { id: 'platform', label: 'Platform Rules', icon: HiAdjustmentsHorizontal },
];

const SystemSettings = () => {
  const [activeTab, setActiveTab] = useState('general');
  const [form, setForm] = useState(DEFAULT_FORM);
  const [heroTracksInput, setHeroTracksInput] = useState(DEFAULT_FORM.heroTracks.join(', '));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const applyServerSettings = useCallback((serverData, { preserveSmtpIfMissing = false } = {}) => {
    if (!serverData) return;
    setForm((prev) => {
      const merged = {
        ...DEFAULT_FORM,
        ...serverData,
        clubName: serverData.clubName || DEFAULT_FORM.clubName,
        facultyCoordinator:
          !serverData.facultyCoordinator || serverData.facultyCoordinator === 'Department of CSE, GPREC'
            ? DEFAULT_FORM.facultyCoordinator
            : serverData.facultyCoordinator,
        heroBadge:
          !serverData.heroBadge || serverData.heroBadge === 'G. Pulla Reddy Engineering College · Official Coding Chapter'
            ? DEFAULT_FORM.heroBadge
            : serverData.heroBadge,
        heroTitle:
          !serverData.heroTitle || /^build,\s*compete/i.test(serverData.heroTitle)
            ? DEFAULT_FORM.heroTitle
            : serverData.heroTitle,
        heroHighlight:
          !serverData.heroHighlight || serverData.heroHighlight === 'Ship Real Software'
            ? DEFAULT_FORM.heroHighlight
            : serverData.heroHighlight,
        pillars: Array.isArray(serverData.pillars) ? serverData.pillars : [],
        testimonials: Array.isArray(serverData.testimonials) ? serverData.testimonials : [],
        heroTracks: Array.isArray(serverData.heroTracks) ? serverData.heroTracks : DEFAULT_FORM.heroTracks,
        landingBanners: Array.isArray(serverData.landingBanners) ? serverData.landingBanners : [],
        bannerAutoPlay: serverData.bannerAutoPlay !== false,
        bannerIntervalSeconds: serverData.bannerIntervalSeconds ?? 4,
        bannerAnimationEffect: serverData.bannerAnimationEffect || 'slide',
        underConstruction: Boolean(serverData.underConstruction),
        underConstructionTitle:
          serverData.underConstructionTitle || DEFAULT_FORM.underConstructionTitle,
        underConstructionMessage:
          serverData.underConstructionMessage || DEFAULT_FORM.underConstructionMessage,
        underConstructionEta: serverData.underConstructionEta || '',
        siteNoticeBanner: serverData.siteNoticeBanner || '',
      };
      if (preserveSmtpIfMissing && serverData.smtpUser === undefined) {
        merged.smtpService = prev.smtpService;
        merged.smtpHost = prev.smtpHost;
        merged.smtpPort = prev.smtpPort;
        merged.smtpSecure = prev.smtpSecure;
        merged.smtpUser = prev.smtpUser;
        merged.smtpPass = prev.smtpPass;
        merged.emailFrom = prev.emailFrom;
        merged.hasSmtpPass = prev.hasSmtpPass;
        merged.emailStatus = prev.emailStatus;
      }
      return merged;
    });
    const nextTracks = Array.isArray(serverData.heroTracks)
      ? serverData.heroTracks
      : DEFAULT_FORM.heroTracks;
    setHeroTracksInput(nextTracks.join(', '));
  }, []);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const res = await getSettings();
        if (active && res.data.data) {
          applyServerSettings(res.data.data);
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load settings');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadSettings();
    return () => {
      active = false;
    };
  }, [applyServerSettings]);

  useSocketEvent('settings:updated', (payload) => {
    if (payload?.settings) {
      applyServerSettings(payload.settings, { preserveSmtpIfMissing: true });
    }
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  // Pillars CRUD
  const handleAddPillar = () => {
    setForm((prev) => ({
      ...prev,
      pillars: [
        ...(prev.pillars || []),
        {
          title: 'New Initiative',
          desc: 'Describe how students collaborate and grow here.',
          iconKey: 'code',
          tone: TONE_OPTIONS[0].value,
        },
      ],
    }));
  };

  const handleUpdatePillar = (idx, field, val) => {
    setForm((prev) => ({
      ...prev,
      pillars: (prev.pillars || []).map((p, i) => (i === idx ? { ...p, [field]: val } : p)),
    }));
  };

  const handleRemovePillar = (idx) => {
    setForm((prev) => ({
      ...prev,
      pillars: (prev.pillars || []).filter((_, i) => i !== idx),
    }));
  };

  // Testimonials CRUD
  const handleAddTestimonial = () => {
    setForm((prev) => ({
      ...prev,
      testimonials: [
        ...(prev.testimonials || []),
        { quote: '', author: '', meta: '' },
      ],
    }));
  };

  const handleUpdateTestimonial = (idx, field, val) => {
    setForm((prev) => ({
      ...prev,
      testimonials: (prev.testimonials || []).map((t, i) => (i === idx ? { ...t, [field]: val } : t)),
    }));
  };

  const handleRemoveTestimonial = (idx) => {
    setForm((prev) => ({
      ...prev,
      testimonials: (prev.testimonials || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const cleanedTracks = heroTracksInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const cleanedPillars = (form.pillars || [])
        .filter((p) => p.title?.trim() && p.desc?.trim())
        .map((p) => ({
          ...(p._id ? { _id: p._id } : {}),
          title: p.title.trim(),
          desc: p.desc.trim(),
          iconKey: p.iconKey || 'code',
          tone: p.tone || TONE_OPTIONS[0].value,
        }));

      const cleanedTestimonials = (form.testimonials || [])
        .filter((t) => t.quote?.trim() && t.author?.trim())
        .map((t) => ({
          ...(t._id ? { _id: t._id } : {}),
          quote: t.quote.trim(),
          author: t.author.trim(),
          meta: (t.meta || '').trim(),
        }));

      const cleanedLandingBanners = (form.landingBanners || [])
        .filter((b) => b.imageUrl?.trim())
        .map((b) => ({
          ...(b._id ? { _id: b._id } : {}),
          imageUrl: b.imageUrl.trim(),
          title: (b.title || '').trim(),
          subtitle: (b.subtitle || '').trim(),
          badgeText: (b.badgeText || '').trim() || 'Featured Event',
          ctaLabel: (b.ctaLabel || '').trim() || 'View Event',
          eventId: b.eventId || null,
          linkUrl: (b.linkUrl || '').trim(),
          isActive: b.isActive !== false,
        }));

      const res = await updateSettings({
        ...form,
        heroTracks: cleanedTracks,
        pillars: cleanedPillars,
        testimonials: cleanedTestimonials,
        landingBanners: cleanedLandingBanners,
        bannerAutoPlay: form.bannerAutoPlay !== false,
        bannerIntervalSeconds: Math.min(30, Math.max(2, Number(form.bannerIntervalSeconds) || 4)),
        bannerAnimationEffect: form.bannerAnimationEffect || 'slide',
        smtpPort: Number(form.smtpPort) || 587,
        maxTeamSize: Number(form.maxTeamSize) || 5,
      });

      if (res.data.data) {
        applyServerSettings(res.data.data);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
            <HiCog6Tooth className="text-primary animate-spin-slow" /> Site Content &amp; System Settings
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Edit everything visitors and students see across the landing page, contact portal, footer, and club rules — changes sync live via Socket.IO.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('maintenance')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
            form.underConstruction
              ? 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-400'
              : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              form.underConstruction ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`}
          />
          {form.underConstruction ? 'Under Construction Active' : 'Portal Status: Live'}
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200/20 pb-3">
        {TABS.map((tab) => {
          const TabIcon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-primary text-white shadow-md shadow-primary/25'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-primary/40'
              }`}
            >
              <TabIcon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {activeTab === 'general' && (
          <div className="space-y-6">
            <SettingsSection
              title="Club Identity & Footer"
              subtitle="Shown in headers, footers, and email branding"
              icon={HiBuildingOffice2}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <SettingsField label="Club Name" name="clubName" value={form.clubName} onChange={handleChange} placeholder="Coders Club GPREC" />
                <SettingsField label="Logo Short Code (2–3 chars)" name="shortCode" value={form.shortCode} onChange={handleChange} placeholder="CC" />
                <SettingsField label="Tagline" name="tagline" value={form.tagline} onChange={handleChange} placeholder="Code. Build. Innovate." />
                <SettingsField label="College / Institution" name="college" value={form.college} onChange={handleChange} placeholder="G. Pulla Reddy Engineering College" />
                <SettingsField label="Campus Address / Location" name="campusLocation" value={form.campusLocation} onChange={handleChange} placeholder="Kurnool, Andhra Pradesh 518007" />
                <SettingsField label="Faculty Coordinator / Dept" name="facultyCoordinator" value={form.facultyCoordinator} onChange={handleChange} placeholder="Department of CSE, GPREC" />
              </div>
              <SettingsField
                label="Footer About Description"
                name="footerDescription"
                value={form.footerDescription}
                onChange={handleChange}
                multiline
                rows={2}
              />
            </SettingsSection>

            <SettingsSection
              title="Contact Details & Social Links"
              subtitle="Displayed on Landing Contact section, Contact page, and Footer"
              icon={HiCog6Tooth}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <SettingsField label="Official Email" name="email" type="email" value={form.email} onChange={handleChange} placeholder="codersclub@gprec.ac.in" />
                <SettingsField label="Phone Number" name="phone" value={form.phone} onChange={handleChange} placeholder="+91 98765 43210" />
                <SettingsField label="Website URL" name="website" value={form.website} onChange={handleChange} placeholder="https://gprec.ac.in" />
                <SettingsField label="LinkedIn URL" name="linkedIn" value={form.linkedIn} onChange={handleChange} placeholder="https://linkedin.com/..." />
                <SettingsField label="GitHub URL" name="github" value={form.github} onChange={handleChange} placeholder="https://github.com/..." />
                <SettingsField label="Instagram URL" name="instagram" value={form.instagram} onChange={handleChange} placeholder="https://instagram.com/..." />
              </div>
              <SettingsField
                label="Google Maps Embed URL (Contact Page)"
                name="mapEmbedUrl"
                value={form.mapEmbedUrl}
                onChange={handleChange}
                placeholder="https://www.google.com/maps/embed?..."
              />
            </SettingsSection>
          </div>
        )}

        {activeTab === 'landing' && (
          <SettingsSection
            title="Landing Hero, Announcement & Call-To-Action"
            subtitle="Customize hero headings, department label, focus tracks, live top announcement bar, and bottom CTA"
            icon={HiSparkles}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <SettingsField label="Hero Eyebrow Badge" name="heroBadge" value={form.heroBadge} onChange={handleChange} />
              <SettingsField label="Department Label" name="facultyCoordinator" value={form.facultyCoordinator} onChange={handleChange} placeholder="Department of ECS" />
              <SettingsField label="Hero Main Heading (Institution)" name="heroTitle" value={form.heroTitle} onChange={handleChange} placeholder="G. Pulla Reddy Engineering College" />
              <SettingsField label="Hero Sub-Heading (Club)" name="heroHighlight" value={form.heroHighlight} onChange={handleChange} placeholder="Coders' Club" />
            </div>
            <SettingsField
              label="Hero Subtitle"
              name="heroSubtitle"
              value={form.heroSubtitle}
              onChange={handleChange}
              multiline
              rows={3}
            />
            <SettingsField
              label="Focus Tracks (comma-separated)"
              name="heroTracksInput"
              value={heroTracksInput}
              onChange={(e) => setHeroTracksInput(e.target.value)}
              placeholder="DSA & Competitive Coding, Full-Stack Web, AI / ML & Cloud, Open Source"
            />
            <SettingsField
              label="Home Top Announcement Strip (Optional — leave blank to hide)"
              name="siteNoticeBanner"
              value={form.siteNoticeBanner}
              onChange={handleChange}
              placeholder="e.g. Registrations for CodeX Hackathon 2026 are now open!"
            />
            <div className="pt-4 border-t border-slate-200/10 space-y-4">
              <SettingsField label="Bottom CTA Title" name="ctaTitle" value={form.ctaTitle} onChange={handleChange} />
              <SettingsField label="Bottom CTA Subtitle" name="ctaSubtitle" value={form.ctaSubtitle} onChange={handleChange} multiline rows={2} />
            </div>
          </SettingsSection>
        )}

        {activeTab === 'pillars' && (
          <SettingsSection
            title="What We Do (Club Pillars)"
            subtitle="Edit section headings and customize the core pillar cards on the Landing page"
            icon={HiSquares2X2}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <SettingsField label="Section Eyebrow" name="aboutEyebrow" value={form.aboutEyebrow} onChange={handleChange} />
              <SettingsField label="Section Title" name="aboutTitle" value={form.aboutTitle} onChange={handleChange} />
            </div>
            <SettingsField
              label="Section Subtitle"
              name="aboutSubtitle"
              value={form.aboutSubtitle}
              onChange={handleChange}
              multiline
              rows={2}
            />

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Pillar Cards ({(form.pillars || []).length})
              </p>
              <Button type="button" variant="outline" size="sm" onClick={handleAddPillar}>
                <HiPlus className="w-4 h-4 mr-1" /> Add Pillar
              </Button>
            </div>

            <div className="space-y-4">
              {(form.pillars || []).map((pillar, idx) => (
                <div
                  key={pillar._id || idx}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary">Pillar #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleRemovePillar(idx)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      <HiTrash className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Title</label>
                      <input
                        type="text"
                        value={pillar.title}
                        onChange={(e) => handleUpdatePillar(idx, 'title', e.target.value)}
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Icon</label>
                      <select
                        value={pillar.iconKey || 'code'}
                        onChange={(e) => handleUpdatePillar(idx, 'iconKey', e.target.value)}
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      >
                        {ICON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Color Tone</label>
                      <select
                        value={pillar.tone || TONE_OPTIONS[0].value}
                        onChange={(e) => handleUpdatePillar(idx, 'tone', e.target.value)}
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      >
                        {TONE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Description</label>
                    <textarea
                      value={pillar.desc}
                      onChange={(e) => handleUpdatePillar(idx, 'desc', e.target.value)}
                      rows={2}
                      className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      required
                    />
                  </div>
                </div>
              ))}
            </div>
          </SettingsSection>
        )}

        {activeTab === 'testimonials' && (
          <SettingsSection
            title="Community Testimonials"
            subtitle="Only real testimonials saved here appear on the public Landing page (hidden when empty)"
            icon={HiChatBubbleLeftRight}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <SettingsField label="Section Eyebrow" name="testimonialsEyebrow" value={form.testimonialsEyebrow} onChange={handleChange} />
              <SettingsField label="Section Title" name="testimonialsTitle" value={form.testimonialsTitle} onChange={handleChange} />
            </div>

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Testimonials ({(form.testimonials || []).length})
              </p>
              <Button type="button" variant="outline" size="sm" onClick={handleAddTestimonial}>
                <HiPlus className="w-4 h-4 mr-1" /> Add Testimonial
              </Button>
            </div>

            {(form.testimonials || []).length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center text-xs text-slate-500">
                No testimonials added yet. Click &ldquo;Add Testimonial&rdquo; to publish real student or alumni feedback.
              </div>
            ) : (
              <div className="space-y-4">
                {(form.testimonials || []).map((item, idx) => (
                  <div
                    key={item._id || idx}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-primary">Quote #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTestimonial(idx)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                      >
                        <HiTrash className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Quote</label>
                      <textarea
                        value={item.quote}
                        onChange={(e) => handleUpdateTestimonial(idx, 'quote', e.target.value)}
                        rows={2}
                        placeholder="Real quote from a GPREC student or alumni..."
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Author Name</label>
                        <input
                          type="text"
                          value={item.author}
                          onChange={(e) => handleUpdateTestimonial(idx, 'author', e.target.value)}
                          placeholder="e.g. Karthik Reddy"
                          className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Role / Batch / Dept</label>
                        <input
                          type="text"
                          value={item.meta}
                          onChange={(e) => handleUpdateTestimonial(idx, 'meta', e.target.value)}
                          placeholder="e.g. CSE Batch 2026 · Placed at ..."
                          className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SettingsSection>
        )}

        {activeTab === 'banners' && (
          <LandingBannersManager
            form={form}
            onFieldChange={handleChange}
            onBannersChange={(nextBanners) =>
              setForm((prev) => ({ ...prev, landingBanners: nextBanners }))
            }
          />
        )}

        {activeTab === 'email' && (
          <EmailSettingsPanel
            form={form}
            onFieldChange={handleChange}
            onBulkChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          />
        )}

        {activeTab === 'maintenance' && (
          <SettingsSection
            title="Application Under Construction Mode"
            subtitle="Display an official maintenance screen to public visitors, students, and club members while Admins continue working"
            icon={HiWrenchScrewdriver}
          >
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
              <SettingsToggle
                label="Enable Application Under Construction Mode"
                name="underConstruction"
                checked={Boolean(form.underConstruction)}
                onChange={handleChange}
                description="When enabled, visitors and student/member logins see the Under Construction screen immediately. Admins & SuperAdmins keep full access and can turn this off anytime."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              <SettingsField
                label="Under Construction Headline"
                name="underConstructionTitle"
                value={form.underConstructionTitle}
                onChange={handleChange}
                placeholder="Application Under Construction"
              />
              <SettingsField
                label="Expected Return / ETA (Optional)"
                name="underConstructionEta"
                value={form.underConstructionEta}
                onChange={handleChange}
                placeholder="e.g. Back online today at 6:00 PM"
              />
            </div>

            <SettingsField
              label="Message Shown to Visitors"
              name="underConstructionMessage"
              value={form.underConstructionMessage}
              onChange={handleChange}
              multiline
              rows={3}
              placeholder="We are upgrading the Coders' Club GPREC portal with new features. Please check back shortly!"
            />

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Visitor Screen Preview
              </p>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {form.underConstructionTitle || 'Application Under Construction'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {form.underConstructionMessage || "We are upgrading the Coders' Club GPREC portal with new features."}
              </p>
              {form.underConstructionEta && (
                <p className="text-xs font-semibold text-primary">
                  Expected Return: {form.underConstructionEta}
                </p>
              )}
            </div>
          </SettingsSection>
        )}

        {activeTab === 'platform' && (
          <SettingsSection
            title="Platform Rules & Defaults"
            subtitle="Control student signup availability, guest preview, and certificate numbering"
            icon={HiAdjustmentsHorizontal}
          >
            <div className="space-y-2 divide-y divide-slate-200/10">
              <SettingsToggle
                label="Open Student Registration"
                name="registrationOpen"
                checked={Boolean(form.registrationOpen)}
                onChange={handleChange}
                description="Allow new students to create accounts and join events"
              />
              <SettingsToggle
                label="Allow Guest View"
                name="allowGuestView"
                checked={Boolean(form.allowGuestView)}
                onChange={handleChange}
                description="Let visitors browse club events and teams without logging in"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              <SettingsField label="Certificate ID Prefix" name="certificatePrefix" value={form.certificatePrefix} onChange={handleChange} placeholder="CC-GPREC" />
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Default Max Team Size</label>
                <input
                  type="number"
                  name="maxTeamSize"
                  value={form.maxTeamSize}
                  onChange={handleChange}
                  min={1}
                  max={20}
                  className="w-36 py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                />
              </div>
            </div>
          </SettingsSection>
        )}

        <div className="flex items-center gap-4 pt-2">
          <motion.button
            type="submit"
            disabled={saving}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="px-8 py-3 bg-gradient-to-r from-primary to-secondary text-white font-bold rounded-xl shadow-lg shadow-primary/30 hover:shadow-xl transition-all disabled:opacity-70 cursor-pointer"
          >
            {saving ? 'Saving & Broadcasting...' : 'Save & Publish Live'}
          </motion.button>
          {saved && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2 text-emerald-500 font-semibold text-sm"
            >
              <HiCheckCircle className="w-5 h-5" /> Saved and synced live!
            </motion.div>
          )}
        </div>
      </form>
    </div>
  );
};

export default SystemSettings;
