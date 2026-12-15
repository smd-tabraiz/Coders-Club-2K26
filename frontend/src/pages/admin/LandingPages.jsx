import { useState, useEffect, useCallback } from 'react';
import {
  HiSparkles,
  HiCheckCircle,
  HiExclamationTriangle,
  HiEye,
  HiArrowPath,
} from 'react-icons/hi2';
import { getSettings, updateSettings } from '../../api/services';
import { getAllEvents } from '../../api/event.service';
import { useAuth } from '../../context/AuthContext';
import LandingBannersManager from '../../components/events/LandingBannersManager';
import LandingBannerCarousel from '../../components/events/LandingBannerCarousel';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';

const LandingPages = () => {
  const { user } = useAuth();
  const [form, setForm] = useState({
    landingBanners: [],
    bannerAutoPlay: true,
    bannerIntervalSeconds: 4,
    bannerAnimationEffect: 'slide',
  });
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [showPreview, setShowPreview] = useState(true);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [settingsRes, eventsRes] = await Promise.all([
        getSettings(),
        getAllEvents(),
      ]);
      const serverData = settingsRes.data?.data || {};
      setForm({
        landingBanners: Array.isArray(serverData.landingBanners) ? serverData.landingBanners : [],
        bannerAutoPlay: serverData.bannerAutoPlay !== false,
        bannerIntervalSeconds: serverData.bannerIntervalSeconds ?? 4,
        bannerAnimationEffect: serverData.bannerAnimationEffect || 'slide',
      });
      setEvents(eventsRes.data?.data || []);
      setDirty(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load landing page settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const persistSlides = async (nextState, message = 'Landing pages published to Home page!') => {
    setSaving(true);
    setError('');
    setToast('');
    try {
      const cleanedBanners = (nextState.landingBanners || [])
        .filter((item) => item && String(item.imageUrl || '').trim())
        .map((item) => ({
          ...(item._id ? { _id: item._id } : {}),
          imageUrl: String(item.imageUrl).trim(),
          title: String(item.title || '').trim(),
          subtitle: String(item.subtitle || '').trim(),
          badgeText: String(item.badgeText || '').trim() || 'Featured Slide',
          ctaLabel: String(item.ctaLabel || '').trim() || 'Explore Event',
          eventId: item.eventId || null,
          linkUrl: String(item.linkUrl || '').trim(),
          isActive: item.isActive !== false,
        }));

      const res = await updateSettings({
        landingBanners: cleanedBanners,
        bannerAutoPlay: nextState.bannerAutoPlay !== false,
        bannerIntervalSeconds: Math.min(
          30,
          Math.max(2, Number(nextState.bannerIntervalSeconds) || 4)
        ),
        bannerAnimationEffect: nextState.bannerAnimationEffect || 'slide',
      });

      const saved = res.data?.data;
      if (saved) {
        setForm({
          landingBanners: Array.isArray(saved.landingBanners) ? saved.landingBanners : cleanedBanners,
          bannerAutoPlay: saved.bannerAutoPlay !== false,
          bannerIntervalSeconds: saved.bannerIntervalSeconds ?? 4,
          bannerAnimationEffect: saved.bannerAnimationEffect || 'slide',
        });
      }
      setDirty(false);
      setToast(message);
      setTimeout(() => setToast(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to publish landing pages');
    } finally {
      setSaving(false);
    }
  };

  const handleFieldChange = (e) => {
    const { name, type, checked, value } = e.target;
    const nextVal =
      type === 'checkbox'
        ? checked
        : type === 'number'
        ? Number(value)
        : value;
    setForm((prev) => ({ ...prev, [name]: nextVal }));
    setDirty(true);
  };

  const handleBannersChange = (nextBanners) => {
    setForm((prev) => ({ ...prev, landingBanners: nextBanners }));
    setDirty(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary mb-1">
            <HiSparkles className="w-4 h-4" />
            <span>Home Page Showcase Manager</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Landing Pages &amp; Slideshow
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Upload new landing page designs or event banners and configure their one-by-one transition animation on the Home page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-primary/40 cursor-pointer"
          >
            <HiEye className="w-4 h-4 text-primary" />
            {showPreview ? 'Hide Preview' : 'Show Live Preview'}
          </button>

          <button
            type="button"
            onClick={() => void loadData()}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-primary cursor-pointer"
            title="Reload saved slides"
          >
            <HiArrowPath className="w-4 h-4" />
          </button>

          <Button
            type="button"
            variant="primary"
            loading={saving}
            onClick={() => void persistSlides(form)}
            className="px-5 py-2.5 text-sm"
          >
            {dirty ? 'Save & Publish Live*' : 'Publish to Home Page'}
          </Button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-semibold">
          <HiCheckCircle className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs sm:text-sm font-semibold">
          <HiExclamationTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {dirty && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-semibold">
          <span>You have unsaved landing page or animation changes.</span>
          <button
            type="button"
            onClick={() => void persistSlides(form)}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 cursor-pointer self-start sm:self-auto"
          >
            Publish Changes Now
          </button>
        </div>
      )}

      {/* Live Preview of Home Page Slideshow */}
      {showPreview && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-wider text-slate-500">
              Live Home Slideshow Preview ({form.bannerAnimationEffect || 'slide'})
            </span>
            <span className="text-slate-400">
              {(form.landingBanners || []).filter((b) => b.isActive !== false && b.imageUrl).length}{' '}
              active custom slides
            </span>
          </div>
          <div className="p-2 sm:p-4">
            <LandingBannerCarousel
              banners={form.landingBanners}
              events={events}
              autoPlay={form.bannerAutoPlay !== false}
              intervalSeconds={form.bannerIntervalSeconds ?? 4}
              animationEffect={form.bannerAnimationEffect || 'slide'}
              user={user}
              compact
            />
          </div>
        </div>
      )}

      {/* Upload & Animation Manager */}
      <LandingBannersManager
        form={form}
        onFieldChange={handleFieldChange}
        onBannersChange={handleBannersChange}
      />

      <div className="flex justify-end">
        <Button
          type="button"
          variant="primary"
          loading={saving}
          onClick={() => void persistSlides(form)}
          className="px-7 py-3 text-sm"
        >
          Save &amp; Publish Landing Pages Live
        </Button>
      </div>
    </div>
  );
};

export default LandingPages;
