import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  HiOutlineAcademicCap,
  HiOutlineTrophy,
  HiOutlineCheckCircle,
  HiCamera,
  HiTrash,
  HiArrowDownTray,
} from 'react-icons/hi2';
import { SiGithub, SiLinkedin } from 'react-icons/si';
import { getMyRegistrations } from '../../api/registration.service';
import { getMyCertificates, downloadCertificateFile } from '../../api/services';
import Card from '../../components/ui/Card';
import Avatar from '../../components/ui/Avatar';
import Badge from '../../components/ui/Badge';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const resizeProfileImage = (file) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 320;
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
          resolve(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image file'));
    };
    img.src = objectUrl;
  });

const Profile = () => {
  const { user, refreshUser, updateProfile, updateProfilePhoto } = useAuth();
  const fileInputRef = useRef(null);

  const [registrations, setRegistrations] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editError, setEditError] = useState('');
  const [editFormData, setEditFormData] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    linkedIn: user?.linkedIn || '',
    github: user?.github || '',
    skills: user?.skills ? user.skills.join(', ') : '',
  });
  const [editLoading, setEditLoading] = useState(false);

  const loadProfileActivity = useCallback(async () => {
    const [regsRes, certsRes] = await Promise.allSettled([
      getMyRegistrations(),
      getMyCertificates(),
    ]);
    if (regsRes.status === 'fulfilled') {
      setRegistrations(regsRes.value.data.data || []);
    }
    if (certsRes.status === 'fulfilled') {
      setCertificates(certsRes.value.data.data || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadProfileActivity();
    });
    return () => {
      active = false;
    };
  }, [loadProfileActivity]);

  useSocketEvent('registrations:updated', loadProfileActivity);
  useSocketEvent('certificates:updated', loadProfileActivity);
  useSocketEvent('users:updated', () => {
    refreshUser?.();
  });

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError('');
    if (!ALLOWED_TYPES.includes(file.type)) {
      setPhotoError('Please choose a JPEG, PNG, WEBP, or GIF image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Image must be smaller than 5MB.');
      return;
    }

    setPhotoLoading(true);
    try {
      const processed = file.type === 'image/gif' ? file : await resizeProfileImage(file);
      const res = await updateProfilePhoto(processed);
      if (!res?.success) {
        setPhotoError(res?.message || 'Failed to upload profile photo.');
      }
    } catch (err) {
      setPhotoError(err.message || 'Could not process image.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoError('');
    setPhotoLoading(true);
    const res = await updateProfile({ photo: '' });
    setPhotoLoading(false);
    if (!res?.success) {
      setPhotoError(res?.message || 'Failed to remove profile photo.');
    }
  };

  const openEditModal = () => {
    setEditError('');
    setEditFormData({
      name: user?.name || '',
      phone: user?.phone || '',
      linkedIn: user?.linkedIn || '',
      github: user?.github || '',
      skills: user?.skills ? user.skills.join(', ') : '',
    });
    setIsEditOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditLoading(true);
    setEditError('');

    const skillsArray = editFormData.skills
      ? editFormData.skills.split(',').map((s) => s.trim()).filter((s) => s !== '')
      : [];

    const res = await updateProfile({
      name: editFormData.name,
      phone: editFormData.phone,
      linkedIn: editFormData.linkedIn,
      github: editFormData.github,
      skills: skillsArray,
    });

    setEditLoading(false);
    if (res?.success) {
      setIsEditOpen(false);
    } else {
      setEditError(res?.message || 'Failed to update profile');
    }
  };

  const totalRegs = registrations.length;
  const participatedCount = Math.max(user?.eventsParticipated ?? 0, totalRegs);

  const performanceData = registrations.slice(0, 6).map((reg) => ({
    name: reg.eventId?.name || 'Event',
    score: reg.checkedIn || reg.status === 'attended' ? 100 : reg.status === 'registered' || reg.status === 'approved' ? 50 : 25,
  }));

  return (
    <div className="space-y-8 select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handlePhotoSelect}
        className="hidden"
      />

      {/* Profile Header card */}
      <Card className="p-8 border border-slate-200/10 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-tr from-primary to-secondary opacity-20" />

        <div className="relative pt-12 flex flex-col md:flex-row items-center md:items-start text-center md:text-left gap-6 justify-between">
          <div className="flex flex-col md:flex-row items-center gap-6">
            <div className="relative group">
              <Avatar src={user?.photo} name={user?.name} size="xl" className="ring-4 ring-white dark:ring-slate-900 shadow-xl rounded-full" />
              <button
                type="button"
                disabled={photoLoading}
                onClick={() => fileInputRef.current?.click()}
                title="Choose profile picture"
                aria-label="Choose profile picture"
                className="absolute bottom-1 right-1 p-2.5 rounded-full bg-primary hover:bg-primary-600 text-white shadow-lg border-2 border-white dark:border-slate-900 transition-transform hover:scale-105 cursor-pointer disabled:opacity-60"
              >
                <HiCamera className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white leading-tight">
                {user?.name || '—'}
              </h2>
              <p className="text-slate-500 font-semibold uppercase text-xs tracking-wider">
                {user?.rollNo || '—'} • {user?.department || '—'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1 justify-center md:justify-start">
                {user?.year && <Badge variant="primary">Year {user.year}</Badge>}
                <Badge variant="secondary" className="capitalize">{user?.role || 'student'}</Badge>
              </div>
              {photoError && (
                <p className="text-xs text-rose-500 font-semibold pt-1">{photoError}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-4 md:mt-0">
            <Button
              variant="outline"
              size="sm"
              loading={photoLoading}
              onClick={() => fileInputRef.current?.click()}
              className="text-xs"
            >
              <HiCamera className="w-4 h-4" /> Choose Photo
            </Button>
            {user?.photo && (
              <Button
                variant="outline"
                size="sm"
                disabled={photoLoading}
                onClick={handleRemovePhoto}
                className="text-xs text-rose-500 border-rose-500/30 hover:bg-rose-500/10"
              >
                <HiTrash className="w-4 h-4" /> Remove
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={openEditModal} className="text-xs">
              Edit Profile
            </Button>
          </div>
        </div>
      </Card>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Events Participated', val: participatedCount, icon: HiOutlineCheckCircle },
          { label: 'Events Won', val: user?.eventsWon ?? 0, icon: HiOutlineTrophy },
          { label: 'Certificates Earned', val: certificates.length, icon: HiOutlineAcademicCap },
        ].map((item, i) => (
          <Card key={i} className="flex items-center gap-4 py-4 border border-slate-200/10">
            <div className="p-3 rounded-lg bg-primary/10 text-primary text-xl">
              <item.icon />
            </div>
            <div className="text-left">
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{item.label}</p>
              <p className="text-lg font-extrabold text-slate-800 dark:text-white">{item.val}</p>
            </div>
          </Card>
        ))}
      </div>

      {/* Earned Badges & Certificates */}
      {(user?.badges?.length > 0 || certificates.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {user?.badges?.length > 0 && (
            <Card className="space-y-4 border border-slate-200/10">
              <h3 className="font-bold text-slate-800 dark:text-white text-base">Earned Badges</h3>
              <div className="flex flex-wrap gap-2.5">
                {user.badges.map((b, idx) => (
                  <div
                    key={b._id || idx}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary dark:text-primary-300 border border-primary/20 text-xs font-bold"
                  >
                    <span>{b.icon || '🏅'}</span>
                    <span>{b.name}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {certificates.length > 0 && (
            <Card className="space-y-4 border border-slate-200/10">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800 dark:text-white text-base">
                  My &amp; Team Certificates
                </h3>
                <Badge variant="primary">{certificates.length}</Badge>
              </div>
              <div className="space-y-2.5">
                {certificates.map((cert) => (
                  <div
                    key={cert._id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/50 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{cert.title}</p>
                        {cert.isTeamMemberCopy && (
                          <Badge variant="secondary">
                            Team Member: {cert.recipientName || cert.userId?.name || 'Member'}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {cert.eventId?.name || 'Coders Club GPREC'}
                        {cert.teamName ? ` · Team ${cert.teamName}` : ''} ·{' '}
                        {cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString() : '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCertificateFile(cert._id, cert.fileName || `${cert.title}.pdf`)
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors flex-shrink-0 cursor-pointer"
                    >
                      <HiArrowDownTray className="w-3.5 h-3.5" /> Download
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Main split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="space-y-8">
          <Card className="space-y-4 border border-slate-200/10">
            <h3 className="font-bold text-slate-800 dark:text-white text-base">Skills</h3>
            <div className="flex flex-wrap gap-2">
              {user?.skills && user.skills.length > 0 ? (
                user.skills.map((skill) => (
                  <span key={skill} className="px-3 py-1 bg-primary/5 dark:bg-primary/10 rounded-xl text-xs font-bold text-primary dark:text-primary-300 border border-primary/10">
                    {skill}
                  </span>
                ))
              ) : (
                <p className="text-xs text-slate-500">No skills added yet.</p>
              )}
            </div>
          </Card>

          <Card className="space-y-4 border border-slate-200/10">
            <h3 className="font-bold text-slate-800 dark:text-white text-base">Social Profiles</h3>
            <div className="space-y-3 text-sm">
              {user?.github ? (
                <a href={user.github} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-slate-600 dark:text-slate-300 hover:text-primary transition-colors">
                  <SiGithub className="text-lg" /> GitHub Profile
                </a>
              ) : (
                <p className="flex items-center gap-3 text-xs text-slate-500">
                  <SiGithub className="text-base" /> GitHub not linked yet
                </p>
              )}
              {user?.linkedIn ? (
                <a href={user.linkedIn} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-slate-600 dark:text-slate-300 hover:text-primary transition-colors">
                  <SiLinkedin className="text-lg" /> LinkedIn Profile
                </a>
              ) : (
                <p className="flex items-center gap-3 text-xs text-slate-500">
                  <SiLinkedin className="text-base" /> LinkedIn not linked yet
                </p>
              )}
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="space-y-6 border border-slate-200/10 h-full">
            <h3 className="font-bold text-slate-800 dark:text-white text-base">Event Participation Activity</h3>
            {performanceData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-center text-sm text-slate-500">
                No event participation recorded yet. Register for upcoming events to track your activity.
              </div>
            ) : (
              <div className="h-64 w-full text-xs">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={performanceData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" opacity={0.1} />
                    <XAxis dataKey="name" stroke="#94A3B8" />
                    <YAxis stroke="#94A3B8" domain={[0, 100]} />
                    <Tooltip contentStyle={{ background: '#1E293B', border: 'none', borderRadius: '8px', color: '#fff' }} />
                    <Bar dataKey="score" fill="#7C3AED" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Edit Profile Modal */}
      <Modal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} title="Edit Profile">
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {editError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
              {editError}
            </div>
          )}

          <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
            <Avatar src={user?.photo} name={user?.name} size="md" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Profile Picture</p>
              <p className="text-[11px] text-slate-500">JPEG, PNG, WEBP or GIF up to 5MB</p>
            </div>
            <button
              type="button"
              disabled={photoLoading}
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors cursor-pointer"
            >
              {photoLoading ? 'Uploading...' : 'Choose'}
            </button>
          </div>

          <Input
            label="Full Name"
            value={editFormData.name}
            onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
            required
          />
          <Input
            label="Phone"
            value={editFormData.phone}
            onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
          />
          <Input
            label="LinkedIn URL"
            value={editFormData.linkedIn}
            onChange={(e) => setEditFormData({ ...editFormData, linkedIn: e.target.value })}
          />
          <Input
            label="GitHub URL"
            value={editFormData.github}
            onChange={(e) => setEditFormData({ ...editFormData, github: e.target.value })}
          />
          <div className="flex flex-col gap-1.5 w-full">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Skills (Comma-separated)</label>
            <input
              type="text"
              placeholder="e.g. React, Node.js, C++"
              value={editFormData.skills}
              onChange={(e) => setEditFormData({ ...editFormData, skills: e.target.value })}
              className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-300 text-sm"
            />
          </div>

          <Button type="submit" variant="primary" loading={editLoading} className="w-full py-3">
            Save Changes
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default Profile;
