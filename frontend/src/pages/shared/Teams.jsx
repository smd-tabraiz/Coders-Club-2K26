import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiUserGroup, HiPlus, HiPhoto, HiTrash, HiXMark, HiPencilSquare } from 'react-icons/hi2';
import { useAuth } from '../../context/AuthContext';
import { getTeams, createTeam, updateTeam, deleteTeam } from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { ALLOWED_IMAGE_TYPES, resizeImageFile } from '../../utils/imageResize';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';

const BATCH_GRADIENTS = [
  'from-violet-500 to-indigo-500',
  'from-blue-500 to-indigo-500',
  'from-cyan-500 to-blue-500',
  'from-emerald-500 to-cyan-500',
];

const Teams = () => {
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const canManage = Boolean(can?.manageTeams) || ['member', 'admin', 'superadmin'].includes(user?.role);

  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create Batch modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [groupPhotoFile, setGroupPhotoFile] = useState(null);
  const [groupPhotoPreview, setGroupPhotoPreview] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const photoInputRef = useRef(null);

  // Edit Batch modal
  const [editingTeam, setEditingTeam] = useState(null);
  const [editBatchName, setEditBatchName] = useState('');
  const [editPhotoFile, setEditPhotoFile] = useState(null);
  const [editPhotoPreview, setEditPhotoPreview] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const editPhotoInputRef = useRef(null);

  const loadTeams = useCallback(async () => {
    try {
      const res = await getTeams();
      setTeams(res.data.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load teams');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadTeams();
    });
    return () => {
      active = false;
    };
  }, [loadTeams]);

  useSocketEvent('teams:updated', loadTeams);

  const openCreateModal = () => {
    setBatchName('');
    setGroupPhotoFile(null);
    setGroupPhotoPreview('');
    setCreateError('');
    setIsCreateOpen(true);
  };

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setCreateError('Group photo must be JPEG, PNG, WEBP, or GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCreateError('Group photo must be smaller than 5MB.');
      return;
    }
    try {
      const processed = await resizeImageFile(file, 1400);
      setGroupPhotoFile(processed);
      setGroupPhotoPreview(URL.createObjectURL(processed));
      setCreateError('');
    } catch (err) {
      setCreateError(err.message || 'Could not process image.');
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');
    if (!batchName.trim()) {
      setCreateError('Please enter a batch year (e.g. 2027).');
      return;
    }

    setCreating(true);
    try {
      const fd = new FormData();
      fd.append('batch', batchName.trim());
      if (groupPhotoFile) {
        fd.append('groupPhoto', groupPhotoFile);
      }
      const res = await createTeam(fd);
      const created = res.data.data;
      setTeams((prev) => [created, ...prev]);
      setIsCreateOpen(false);
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Failed to create team batch.');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (e, team) => {
    e.stopPropagation();
    setEditingTeam(team);
    setEditBatchName(team.batch || '');
    setEditPhotoFile(null);
    setEditPhotoPreview(team.groupPhoto || '');
    setEditError('');
  };

  const handleEditPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setEditError('Group photo must be JPEG, PNG, WEBP, or GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setEditError('Group photo must be smaller than 5MB.');
      return;
    }
    try {
      const processed = await resizeImageFile(file, 1400);
      setEditPhotoFile(processed);
      setEditPhotoPreview(URL.createObjectURL(processed));
      setEditError('');
    } catch (err) {
      setEditError(err.message || 'Could not process image.');
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingTeam) return;
    setEditError('');
    if (!editBatchName.trim()) {
      setEditError('Batch year cannot be empty.');
      return;
    }

    setSavingEdit(true);
    try {
      const fd = new FormData();
      fd.append('batch', editBatchName.trim());
      if (editPhotoFile) {
        fd.append('groupPhoto', editPhotoFile);
      }
      const res = await updateTeam(editingTeam.batch, fd);
      const updated = res.data.data;
      if (updated) {
        setTeams((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
      }
      setEditingTeam(null);
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update batch.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteBatch = async (e, batch) => {
    e.stopPropagation();
    if (!window.confirm(`Delete Team Batch ${batch}? This removes all members in this batch.`)) return;
    try {
      await deleteTeam(batch);
      setTeams((prev) => prev.filter((t) => t.batch !== batch));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete batch');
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
    <div className="space-y-8 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">Our Teams</h1>
          <p className="text-sm text-slate-500">Meet the batch coordinators and core pillars of Coders Club</p>
        </div>

        {canManage && (
          <Button type="button" variant="primary" onClick={openCreateModal} className="self-start sm:self-auto">
            <HiPlus className="w-5 h-5 mr-1.5" />
            Add Team Batch
          </Button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      {teams.length === 0 ? (
        <div className="text-center py-20 glass rounded-2xl border border-slate-200/10 space-y-3">
          <HiUserGroup className="w-12 h-12 mx-auto text-slate-400 opacity-50" />
          <p className="text-slate-500 font-medium">No team batches have been published yet.</p>
          {canManage && (
            <Button type="button" variant="outline" size="sm" onClick={openCreateModal}>
              <HiPlus className="w-4 h-4 mr-1" /> Create First Team Batch
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {teams.map((team, idx) => (
            <motion.div
              key={team._id || team.batch}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
              onClick={() => navigate(`/dashboard/teams/${team.batch}/batch`)}
              className="cursor-pointer flex"
            >
              <Card className="p-0 overflow-hidden border border-slate-200/10 flex flex-col justify-between w-full min-h-[210px] hover:shadow-2xl transition-all duration-300 relative group">
                {team.groupPhoto && (
                  <img
                    src={team.groupPhoto}
                    alt={`Batch ${team.batch}`}
                    className="absolute inset-0 w-full h-full object-cover opacity-25 group-hover:scale-105 transition-transform duration-500"
                  />
                )}
                <div className={`relative z-10 p-8 bg-gradient-to-tr ${BATCH_GRADIENTS[idx % BATCH_GRADIENTS.length]} bg-opacity-90 text-white flex-1 flex flex-col justify-between`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-4xl font-black">Batch {team.batch}</h3>
                      <p className="text-sm font-semibold opacity-90">Core Team &amp; Coordinators</p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => openEditModal(e, team)}
                          aria-label={`Edit batch ${team.batch}`}
                          className="p-2 rounded-lg bg-slate-950/35 hover:bg-slate-950/60 text-white transition-colors cursor-pointer"
                          title="Edit Team Batch"
                        >
                          <HiPencilSquare className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteBatch(e, team.batch)}
                          aria-label={`Delete batch ${team.batch}`}
                          className="p-2 rounded-lg bg-slate-950/35 hover:bg-rose-600 text-white transition-colors cursor-pointer"
                          title="Delete Team Batch"
                        >
                          <HiTrash className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-between items-center pt-6">
                    <span className="text-xs font-bold bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full">
                      {team.members?.length || 0} Core Members
                    </span>
                    <span className="text-xs font-bold underline">View Batch Page →</span>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      {/* Create Batch Modal */}
      {canManage && (
        <Modal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          title="Add Team Batch"
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {createError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                {createError}
              </div>
            )}

            <Input
              label="Batch Year"
              placeholder="e.g. 2027"
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              required
            />

            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePhotoSelect}
              className="hidden"
            />

            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Team Group Photo (Optional)
              </label>
              {groupPhotoPreview ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-40">
                  <img src={groupPhotoPreview} alt="Group preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setGroupPhotoFile(null);
                      setGroupPhotoPreview('');
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-rose-600 text-white cursor-pointer"
                  >
                    <HiXMark className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary/60 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-primary transition-colors cursor-pointer"
                >
                  <HiPhoto className="w-7 h-7" />
                  <span className="text-xs font-semibold">Upload Batch Group Photo</span>
                </button>
              )}
            </div>

            <Button type="submit" variant="primary" loading={creating} className="w-full py-3">
              Create Team Batch
            </Button>
          </form>
        </Modal>
      )}

      {/* Edit Batch Modal */}
      {canManage && (
        <Modal
          isOpen={Boolean(editingTeam)}
          onClose={() => setEditingTeam(null)}
          title={`Edit Batch · ${editingTeam?.batch || ''}`}
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {editError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                {editError}
              </div>
            )}

            <Input
              label="Batch Year"
              value={editBatchName}
              onChange={(e) => setEditBatchName(e.target.value)}
              required
            />

            <input
              ref={editPhotoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleEditPhotoSelect}
              className="hidden"
            />

            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Group Photo
              </label>
              {editPhotoPreview ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-40">
                  <img src={editPhotoPreview} alt="Group preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="absolute bottom-2 right-2 px-3 py-1 rounded-lg bg-slate-950/80 text-white text-xs font-bold hover:bg-primary cursor-pointer"
                  >
                    Replace Photo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => editPhotoInputRef.current?.click()}
                  className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-primary/60 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-primary transition-colors cursor-pointer"
                >
                  <HiPhoto className="w-7 h-7" />
                  <span className="text-xs font-semibold">Upload Batch Group Photo</span>
                </button>
              )}
            </div>

            <Button type="submit" variant="primary" loading={savingEdit} className="w-full py-3">
              Save Batch Changes
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default Teams;
