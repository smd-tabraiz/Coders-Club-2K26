import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiXMark,
  HiPlus,
  HiPhoto,
  HiTrash,
  HiPencilSquare,
} from 'react-icons/hi2';
import { useAuth } from '../../context/AuthContext';
import { getGallery, uploadPhoto, updatePhoto, deletePhoto } from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { ALLOWED_IMAGE_TYPES, resizeImageFile } from '../../utils/imageResize';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';

const GALLERY_CATEGORIES = [
  { id: 'workshops', label: 'Workshops' },
  { id: 'hackathons', label: 'Hackathons' },
  { id: 'competitions', label: 'Competitions' },
  { id: 'club_activities', label: 'Club Activities' },
];

const Gallery = () => {
  const { user, can } = useAuth();
  const canUpload = Boolean(can?.manageGallery) || ['member', 'admin', 'superadmin'].includes(user?.role);
  const isAdmin = ['admin', 'superadmin'].includes(user?.role);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [lightboxImg, setLightboxImg] = useState(null);

  // Upload modal state (member, admin, superadmin)
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('workshops');
  const [caption, setCaption] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);

  // Edit modal state (admin/superadmin or owner)
  const [editingItem, setEditingItem] = useState(null);
  const [editCaption, setEditCaption] = useState('');
  const [editCategory, setEditCategory] = useState('workshops');
  const [editFile, setEditFile] = useState(null);
  const [editPreview, setEditPreview] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const editFileRef = useRef(null);

  const loadGallery = useCallback(async () => {
    try {
      const res = await getGallery(categoryFilter === 'All' ? {} : { category: categoryFilter });
      setItems(res.data.data || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadGallery();
    });
    return () => {
      active = false;
    };
  }, [loadGallery]);

  useSocketEvent('gallery:updated', loadGallery);

  const openUploadModal = () => {
    setUploadError('');
    setCaption('');
    setSelectedCategory(
      categoryFilter !== 'All'
        ? categoryFilter.toLowerCase().replace(/\s+/g, '_')
        : 'workshops'
    );
    setSelectedFiles([]);
    setIsUploadOpen(true);
  };

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    if (selectedFiles.length + files.length > 10) {
      setUploadError('You can upload up to 10 photos at once.');
      return;
    }

    try {
      const processed = [];
      for (const file of files) {
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
          setUploadError('Only JPEG, PNG, WEBP, or GIF image files are allowed.');
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          setUploadError('Each photo must be smaller than 5MB.');
          return;
        }
        const resized = await resizeImageFile(file, 1400);
        processed.push({ file: resized, preview: URL.createObjectURL(resized) });
      }
      setSelectedFiles((prev) => [...prev, ...processed]);
      setUploadError('');
    } catch (err) {
      setUploadError(err.message || 'Could not process image.');
    }
  };

  const handleRemoveFile = (idx) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadError('');

    if (!caption.trim()) {
      setUploadError('Please enter a caption for the photos.');
      return;
    }
    if (selectedFiles.length === 0) {
      setUploadError('Please select at least one photo to upload.');
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('category', selectedCategory);
      fd.append('caption', caption.trim());
      fd.append('type', 'photo');
      selectedFiles.forEach((item) => {
        fd.append('media', item.file);
      });

      const res = await uploadPhoto(fd);
      const created = Array.isArray(res.data?.items)
        ? res.data.items
        : Array.isArray(res.data?.data)
        ? res.data.data
        : res.data?.data
        ? [res.data.data]
        : [];

      const activeCategorySlug = categoryFilter.toLowerCase().replace(/\s+/g, '_');
      if (categoryFilter === 'All' || activeCategorySlug === selectedCategory) {
        if (created.length > 0) setItems((prev) => [...created, ...prev]);
      } else {
        const matchedTab = GALLERY_CATEGORIES.find((c) => c.id === selectedCategory);
        if (matchedTab) setCategoryFilter(matchedTab.label);
      }

      setIsUploadOpen(false);
    } catch (err) {
      setUploadError(err.response?.data?.message || 'Failed to upload photos.');
    } finally {
      setUploading(false);
    }
  };

  const canManageItem = (item) => {
    if (!canUpload) return false;
    if (isAdmin) return true;
    const uploaderId = item.uploadedBy?._id || item.uploadedBy;
    return uploaderId && user?._id && String(uploaderId) === String(user._id);
  };

  const openEditModal = (e, item) => {
    e.stopPropagation();
    setEditingItem(item);
    setEditCaption(item.caption || '');
    setEditCategory(item.category || 'club_activities');
    setEditFile(null);
    setEditPreview(item.url || '');
    setEditError('');
  };

  const handleEditFileSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setEditError('Only JPEG, PNG, WEBP, or GIF image files are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setEditError('Photo must be smaller than 5MB.');
      return;
    }
    try {
      const resized = await resizeImageFile(file, 1400);
      setEditFile(resized);
      setEditPreview(URL.createObjectURL(resized));
      setEditError('');
    } catch (err) {
      setEditError(err.message || 'Could not process image.');
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editCaption.trim()) {
      setEditError('Caption cannot be empty.');
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      const fd = new FormData();
      fd.append('caption', editCaption.trim());
      fd.append('category', editCategory);
      if (editFile) {
        fd.append('media', editFile);
      }
      const res = await updatePhoto(editingItem._id, fd);
      const updated = res.data?.data;
      if (updated) {
        setItems((prev) => prev.map((it) => (it._id === updated._id ? updated : it)));
        if (lightboxImg?._id === updated._id) setLightboxImg(updated);
      }
      setEditingItem(null);
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update photo.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    if (!window.confirm('Remove this photo from the gallery?')) return;
    try {
      await deletePhoto(id);
      setItems((prev) => prev.filter((item) => item._id !== id));
      if (lightboxImg?._id === id) setLightboxImg(null);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove photo');
    }
  };

  return (
    <div className="space-y-8 select-none">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">Club Gallery</h1>
          <p className="text-sm text-slate-500">Visual highlights of workshops, hackathons, competitions, and club activities</p>
        </div>

        {canUpload && (
          <Button type="button" variant="primary" onClick={openUploadModal} className="self-start sm:self-auto">
            <HiPlus className="w-5 h-5 mr-1.5" />
            Add Photos
          </Button>
        )}
      </div>

      {/* Category Tab Selector */}
      <div className="flex flex-wrap border-b border-slate-200/20 gap-6">
        {['All', 'Workshops', 'Hackathons', 'Competitions', 'Club Activities'].map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`pb-3 text-sm font-bold capitalize relative cursor-pointer ${
              categoryFilter === cat ? 'text-primary' : 'text-slate-500'
            }`}
          >
            {cat}
            {categoryFilter === cat && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
        ))}
      </div>

      {/* Grid Masonry Layout */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-20 glass rounded-2xl border border-slate-200/10 space-y-3">
          <p className="text-slate-500 font-medium">No media uploaded in this category yet.</p>
          {canUpload && (
            <Button type="button" variant="outline" size="sm" onClick={openUploadModal}>
              <HiPlus className="w-4 h-4 mr-1" /> Add Photos
            </Button>
          )}
        </div>
      ) : (
        <div className="columns-1 sm:columns-2 md:columns-3 gap-6 space-y-6">
          {items.map((item) => (
            <div
              key={item._id}
              onClick={() => setLightboxImg(item)}
              className="break-inside-avoid relative rounded-2xl overflow-hidden cursor-pointer group shadow-lg border border-slate-200/10 transition-transform duration-300 hover:scale-[1.02]"
            >
              <img src={item.url} alt={item.caption} className="w-full h-auto object-cover" />

              {canManageItem(item) && (
                <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => openEditModal(e, item)}
                    aria-label="Edit photo"
                    className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-primary text-white cursor-pointer"
                    title="Edit photo details"
                  >
                    <HiPencilSquare className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, item._id)}
                    aria-label="Remove photo"
                    className="p-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white cursor-pointer"
                    title="Delete photo"
                  >
                    <HiTrash className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent opacity-0 group-hover:opacity-100 flex flex-col justify-end p-5 text-white transition-opacity duration-300 pointer-events-none">
                <span className="text-[10px] uppercase font-bold text-accent tracking-wider">
                  {(item.category || 'club_activities').replace('_', ' ')}
                </span>
                <h4 className="font-bold text-sm">{item.caption}</h4>
                {item.uploadedBy?.name && (
                  <p className="text-[10px] text-slate-300 mt-0.5">Added by {item.uploadedBy.name}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Photos Modal */}
      {canUpload && (
        <Modal
          isOpen={isUploadOpen}
          onClose={() => setIsUploadOpen(false)}
          title="Add Photos to Gallery"
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            {uploadError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                {uploadError}
              </div>
            )}

            <div className="flex flex-col gap-2 w-full">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Select Category <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {GALLERY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedCategory === cat.id
                        ? 'bg-primary text-white border-primary shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary/40'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Caption / Title"
              placeholder="e.g. React Bootcamp Hands-on Session"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              required
            />

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileSelect}
              className="hidden"
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Photos ({selectedFiles.length}/10)
                </label>
                {selectedFiles.length < 10 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    <HiPlus className="w-4 h-4" /> Select Photos
                  </button>
                )}
              </div>

              {selectedFiles.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-8 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary/60 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-primary transition-colors cursor-pointer"
                >
                  <HiPhoto className="w-8 h-8" />
                  <span className="text-sm font-semibold">Click to choose photos</span>
                  <span className="text-xs text-slate-400">JPEG, PNG, WEBP, or GIF (up to 10 photos, 5MB each)</span>
                </button>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                  {selectedFiles.map((item, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-24 bg-slate-100 dark:bg-slate-900"
                    >
                      <img src={item.preview} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(idx)}
                        aria-label={`Remove selected photo ${idx + 1}`}
                        className="absolute top-1 right-1 p-1 rounded-full bg-rose-600/90 text-white cursor-pointer"
                      >
                        <HiXMark className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button type="submit" variant="primary" loading={uploading} className="w-full py-3">
              Upload {selectedFiles.length > 1 ? `${selectedFiles.length} Photos` : 'Photo'}
            </Button>
          </form>
        </Modal>
      )}

      {/* Edit Photo Modal */}
      {canUpload && (
        <Modal
          isOpen={Boolean(editingItem)}
          onClose={() => setEditingItem(null)}
          title="Edit Gallery Photo"
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {editError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                {editError}
              </div>
            )}

            <input
              ref={editFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleEditFileSelect}
              className="hidden"
            />

            {editPreview && (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-44 bg-slate-900">
                <img src={editPreview} alt="Edit preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => editFileRef.current?.click()}
                  className="absolute bottom-2 right-2 px-3 py-1.5 rounded-lg bg-slate-950/80 text-white text-xs font-bold hover:bg-primary transition-colors cursor-pointer"
                >
                  Replace Image
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2 w-full">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Category</label>
              <div className="grid grid-cols-2 gap-2.5">
                {GALLERY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEditCategory(cat.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      editCategory === cat.id
                        ? 'bg-primary text-white border-primary shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary/40'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Caption"
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              required
            />

            <Button type="submit" variant="primary" loading={savingEdit} className="w-full py-3">
              Save Photo Changes
            </Button>
          </form>
        </Modal>
      )}

      {/* Lightbox Overlay */}
      <AnimatePresence>
        {lightboxImg && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxImg(null)}
              className="fixed inset-0 bg-slate-950/90 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 max-w-4xl w-full max-h-[85vh] overflow-hidden flex flex-col items-center gap-3"
            >
              <button
                onClick={() => setLightboxImg(null)}
                className="absolute top-0 right-0 p-2 text-white hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <HiXMark className="w-7 h-7" />
              </button>
              <img src={lightboxImg.url} alt={lightboxImg.caption} className="max-w-full max-h-[72vh] object-contain rounded-lg" />
              <Badge variant="secondary">{(lightboxImg.category || 'club_activities').replace('_', ' ')}</Badge>
              <p className="text-white font-bold text-sm tracking-wide text-center">{lightboxImg.caption}</p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Gallery;
