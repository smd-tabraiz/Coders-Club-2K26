import { useState, useEffect, useRef } from 'react';
import {
  HiPhoto,
  HiPlus,
  HiTrash,
  HiArrowUp,
  HiArrowDown,
  HiArrowUpTray,
  HiSparkles,
  HiEye,
  HiEyeSlash,
} from 'react-icons/hi2';
import { uploadLandingBanner } from '../../api/services';
import { getAllEvents } from '../../api/event.service';
import Card from '../ui/Card';
import Button from '../ui/Button';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const ANIMATION_OPTIONS = [
  { value: 'slide', label: 'Slide (One After the Other)' },
  { value: 'fade', label: 'Crossfade Dissolve' },
  { value: 'zoom', label: 'Cinematic Zoom' },
  { value: 'flip', label: '3D Flip' },
];

const resizeBannerImage = (file, maxDim = 1400) =>
  new Promise((resolve, reject) => {
    if (file.type === 'image/gif') return resolve(file);
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Could not process image'));
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.86
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image file'));
    };
    img.src = objectUrl;
  });

const LandingBannersManager = ({ form, onFieldChange, onBannersChange }) => {
  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const [replaceIdx, setReplaceIdx] = useState(null);
  const [eventsList, setEventsList] = useState([]);
  const [selectedImportEventId, setSelectedImportEventId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    let active = true;
    getAllEvents()
      .then((res) => {
        if (active) setEventsList(res.data?.data || []);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  const banners = Array.isArray(form.landingBanners) ? form.landingBanners : [];

  const uploadSingleFile = async (rawFile) => {
    if (!ALLOWED_IMAGE_TYPES.includes(rawFile.type)) {
      throw new Error('Only JPEG, PNG, WEBP, or GIF images are allowed.');
    }
    if (rawFile.size > 5 * 1024 * 1024) {
      throw new Error('Image must be smaller than 5MB.');
    }
    const processed = await resizeBannerImage(rawFile, 1400);
    const fd = new FormData();
    fd.append('image', processed);
    const res = await uploadLandingBanner(fd);
    return res.data?.data?.url;
  };

  const handleUploadNewBanners = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    setUploading(true);
    setUploadError('');
    try {
      const added = [];
      for (const file of files) {
        const url = await uploadSingleFile(file);
        if (url) {
          added.push({
            imageUrl: url,
            title: '',
            subtitle: '',
            badgeText: 'Featured Event',
            ctaLabel: 'View Event',
            eventId: '',
            linkUrl: '',
            isActive: true,
          });
        }
      }
      if (added.length > 0) {
        onBannersChange([...banners, ...added]);
      }
    } catch (err) {
      setUploadError(err.response?.data?.message || err.message || 'Failed to upload banner');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceBannerImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || replaceIdx === null) return;

    setUploading(true);
    setUploadError('');
    try {
      const url = await uploadSingleFile(file);
      if (url) {
        onBannersChange(
          banners.map((item, i) => (i === replaceIdx ? { ...item, imageUrl: url } : item))
        );
      }
    } catch (err) {
      setUploadError(err.response?.data?.message || err.message || 'Failed to replace banner image');
    } finally {
      setUploading(false);
      setReplaceIdx(null);
    }
  };

  const handleAddBlankSlide = () => {
    onBannersChange([
      ...banners,
      {
        imageUrl: '',
        title: '',
        subtitle: '',
        badgeText: 'Featured Event',
        ctaLabel: 'View Event',
        eventId: '',
        linkUrl: '',
        isActive: true,
      },
    ]);
  };

  const handleImportFromEvent = () => {
    const ev = eventsList.find((item) => String(item._id) === String(selectedImportEventId));
    if (!ev) return;

    const posters = Array.isArray(ev.posters) ? ev.posters.filter(Boolean) : [];
    const mediaUrls = posters.length > 0 ? posters : ev.banner ? [ev.banner] : [];
    if (mediaUrls.length === 0) return;

    const imported = mediaUrls.map((url) => ({
      imageUrl: url,
      title: ev.name || '',
      subtitle: ev.venue ? `${ev.venue}${ev.time ? ` · ${ev.time}` : ''}` : '',
      badgeText: ev.category ? ev.category.toUpperCase() : 'Featured Event',
      ctaLabel: 'Register / View',
      eventId: ev._id,
      linkUrl: '',
      isActive: true,
    }));
    onBannersChange([...banners, ...imported]);
    setSelectedImportEventId('');
  };

  const updateSlide = (idx, field, val) => {
    onBannersChange(banners.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  };

  const moveSlide = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= banners.length) return;
    const copy = [...banners];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    onBannersChange(copy);
  };

  const removeSlide = (idx) => {
    onBannersChange(banners.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-6">
      {/* Animation & Playback Settings */}
      <Card className="space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200/10">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
            <HiSparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white text-base">
              Landing Banner Slideshow &amp; Animation
            </h3>
            <p className="text-xs text-slate-500">
              Control how uploaded event posters &amp; banners animate one after the other on the landing page.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between py-1">
          <div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Auto-Rotate Banners One After the Other
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically cycle through active posters &amp; banners with animation
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              name="bannerAutoPlay"
              checked={form.bannerAutoPlay !== false}
              onChange={onFieldChange}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Transition Animation Effect
            </label>
            <select
              name="bannerAnimationEffect"
              value={form.bannerAnimationEffect || 'slide'}
              onChange={onFieldChange}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            >
              {ANIMATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Slide Duration (Seconds)
            </label>
            <input
              type="number"
              name="bannerIntervalSeconds"
              min={2}
              max={30}
              value={form.bannerIntervalSeconds ?? 4}
              onChange={onFieldChange}
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>
        </div>
      </Card>

      {/* Banners Manager */}
      <Card className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <HiPhoto className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 dark:text-white text-base">
                Landing Pages &amp; Event Banners ({banners.length})
              </h3>
              <p className="text-xs text-slate-500">
                Upload new landing page slides/banners or import from events, arrange their order, and publish live to the Home page.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleUploadNewBanners}
              className="hidden"
            />
            <input
              ref={replaceInputRef}
              type="file"
              accept="image/*"
              onChange={handleReplaceBannerImage}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <HiArrowUpTray className="w-4 h-4 mr-1.5" />
              {uploading ? 'Uploading...' : 'Upload Landing Page / Banner'}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleAddBlankSlide}>
              <HiPlus className="w-4 h-4 mr-1" /> Add Image URL
            </Button>
          </div>
        </div>

        {/* Quick import from existing events */}
        {eventsList.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              Pull poster/banner from event:
            </span>
            <select
              value={selectedImportEventId}
              onChange={(e) => setSelectedImportEventId(e.target.value)}
              className="flex-1 py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs outline-none focus:ring-2 focus:ring-primary/50"
            >
              <option value="">-- Select an event to import media --</option>
              {eventsList.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.name} ({ev.status})
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedImportEventId}
              onClick={handleImportFromEvent}
            >
              Import Slide
            </Button>
          </div>
        )}

        {uploadError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
            {uploadError}
          </div>
        )}

        {banners.length === 0 ? (
          <div className="p-10 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
            <HiPhoto className="w-10 h-10 mx-auto text-slate-400" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No landing posters or banners added yet
            </p>
            <p className="text-xs text-slate-500">
              Upload event posters/banners above to showcase them in an animated slideshow on the landing page.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {banners.map((item, idx) => (
              <div
                key={item._id || `banner-${idx}`}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-bold">
                      Slide #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateSlide(idx, 'isActive', item.isActive === false)}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer ${
                        item.isActive !== false
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {item.isActive !== false ? (
                        <>
                          <HiEye className="w-3.5 h-3.5" /> Visible
                        </>
                      ) : (
                        <>
                          <HiEyeSlash className="w-3.5 h-3.5" /> Hidden
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => moveSlide(idx, -1)}
                      disabled={idx === 0}
                      title="Move earlier"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 hover:border-primary cursor-pointer"
                    >
                      <HiArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSlide(idx, 1)}
                      disabled={idx === banners.length - 1}
                      title="Move later"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 hover:border-primary cursor-pointer"
                    >
                      <HiArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlide(idx)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline ml-1 cursor-pointer"
                    >
                      <HiTrash className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  {/* Preview */}
                  <div className="md:col-span-4 space-y-2">
                    <div className="h-40 rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title || `Banner ${idx + 1}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-slate-500">No image selected</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceIdx(idx);
                        replaceInputRef.current?.click();
                      }}
                      className="w-full py-1.5 px-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-primary cursor-pointer"
                    >
                      Replace Uploaded Image
                    </button>
                  </div>

                  {/* Metadata */}
                  <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Image URL (auto-filled when uploaded)
                      </label>
                      <input
                        type="text"
                        value={item.imageUrl || ''}
                        onChange={(e) => updateSlide(idx, 'imageUrl', e.target.value)}
                        placeholder="https://... or upload an image"
                        required
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Title Overlay (Optional)
                      </label>
                      <input
                        type="text"
                        value={item.title || ''}
                        onChange={(e) => updateSlide(idx, 'title', e.target.value)}
                        placeholder="e.g. GPREC Coding Marathon"
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Top Badge Text
                      </label>
                      <input
                        type="text"
                        value={item.badgeText || ''}
                        onChange={(e) => updateSlide(idx, 'badgeText', e.target.value)}
                        placeholder="Featured Event"
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Subtitle / Details (Optional)
                      </label>
                      <input
                        type="text"
                        value={item.subtitle || ''}
                        onChange={(e) => updateSlide(idx, 'subtitle', e.target.value)}
                        placeholder="Date, venue, or short highlight..."
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Link to Event (Optional)
                      </label>
                      <select
                        value={item.eventId || ''}
                        onChange={(e) => updateSlide(idx, 'eventId', e.target.value)}
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      >
                        <option value="">None (or use custom URL)</option>
                        {eventsList.map((ev) => (
                          <option key={ev._id} value={ev._id}>
                            {ev.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Button Label
                      </label>
                      <input
                        type="text"
                        value={item.ctaLabel || ''}
                        onChange={(e) => updateSlide(idx, 'ctaLabel', e.target.value)}
                        placeholder="View Event"
                        className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                    {!item.eventId && (
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Custom Link URL (Optional)
                        </label>
                        <input
                          type="text"
                          value={item.linkUrl || ''}
                          onChange={(e) => updateSlide(idx, 'linkUrl', e.target.value)}
                          placeholder="/register or https://..."
                          className="w-full py-2 px-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary/50"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default LandingBannersManager;
