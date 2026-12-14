import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  HiArrowLeft,
  HiPlus,
  HiTrash,
  HiPhoto,
  HiXMark,
  HiPencilSquare,
} from 'react-icons/hi2';
import { SiGithub, SiLinkedin } from 'react-icons/si';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  getTeamBatch,
  updateTeam,
  addTeamMember,
  updateTeamMember,
  removeTeamMember,
} from '../../api/services';
import { ALLOWED_IMAGE_TYPES, resizeImageFile } from '../../utils/imageResize';
import Card from '../../components/ui/Card';
import Avatar from '../../components/ui/Avatar';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';

const TEAM_CATEGORIES = ['Technical', 'Organising', 'Designing', 'Social Media'];

const TEAM_ROLES = [
  'President',
  'Vice President',
  'Lead',
  'Coordinator',
  'Core Member',
];

const categoryVariant = (category) => {
  switch (category) {
    case 'Technical':
      return 'primary';
    case 'Organising':
      return 'success';
    case 'Designing':
      return 'warning';
    case 'Social Media':
      return 'secondary';
    default:
      return 'secondary';
  }
};

const getMemberCategory = (member) => member?.category || 'Technical';

const TeamBatch = () => {
  const { teamId, batch: batchParam } = useParams();
  const batch = batchParam || teamId;
  const { user, can } = useAuth();
  const canManage = Boolean(can?.manageTeams) || ['member', 'admin', 'superadmin'].includes(user?.role);

  const [team, setTeam] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingGroupPhoto, setUpdatingGroupPhoto] = useState(false);

  // Add / Edit Member modal state
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [name, setName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [department, setDepartment] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Technical');
  const [selectedRole, setSelectedRole] = useState('Core Member');
  const [customRole, setCustomRole] = useState('');
  const [intro, setIntro] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [linkedIn, setLinkedIn] = useState('');
  const [github, setGithub] = useState('');
  const [memberPhotoFile, setMemberPhotoFile] = useState(null);
  const [memberPhotoPreview, setMemberPhotoPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const groupPhotoInputRef = useRef(null);
  const memberPhotoInputRef = useRef(null);

  const loadBatch = useCallback(async () => {
    try {
      const res = await getTeamBatch(batch);
      setError('');
      setTeam(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Team batch not found.');
      setTeam({ batch, members: [] });
    } finally {
      setLoading(false);
    }
  }, [batch]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadBatch();
    });
    return () => {
      active = false;
    };
  }, [loadBatch]);

  useSocketEvent('teams:updated', loadBatch);

  const handleGroupPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      alert('Photo must be JPEG, PNG, WEBP, or GIF.');
      return;
    }
    setUpdatingGroupPhoto(true);
    try {
      const processed = await resizeImageFile(file, 1400);
      const fd = new FormData();
      fd.append('groupPhoto', processed);
      const res = await updateTeam(batch, fd);
      setTeam(res.data.data);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update batch photo.');
    } finally {
      setUpdatingGroupPhoto(false);
    }
  };

  const openAddMemberModal = () => {
    setEditingMemberId(null);
    setFormError('');
    setName('');
    setRollNo('');
    setDepartment('');
    setSelectedCategory(categoryFilter !== 'All' ? categoryFilter : 'Technical');
    setSelectedRole('Core Member');
    setCustomRole('');
    setIntro('');
    setSkillsText('');
    setLinkedIn('');
    setGithub('');
    setMemberPhotoFile(null);
    setMemberPhotoPreview('');
    setIsMemberModalOpen(true);
  };

  const openEditMemberModal = (member) => {
    const existingRole = member.role || member.position || 'Core Member';
    const isStandardRole = TEAM_ROLES.includes(existingRole);
    setEditingMemberId(member._id);
    setFormError('');
    setName(member.name || '');
    setRollNo(member.rollNo || '');
    setDepartment(member.department || '');
    setSelectedCategory(getMemberCategory(member));
    setSelectedRole(isStandardRole ? existingRole : 'other');
    setCustomRole(isStandardRole ? '' : existingRole);
    setIntro(member.intro || '');
    setSkillsText((member.skills || []).join(', '));
    setLinkedIn(member.linkedIn || '');
    setGithub(member.github || '');
    setMemberPhotoFile(null);
    setMemberPhotoPreview(member.photo || '');
    setIsMemberModalOpen(true);
  };

  const handleMemberPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFormError('Photo must be JPEG, PNG, WEBP, or GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Photo must be smaller than 5MB.');
      return;
    }
    try {
      const processed = await resizeImageFile(file, 800);
      setMemberPhotoFile(processed);
      setMemberPhotoPreview(URL.createObjectURL(processed));
      setFormError('');
    } catch (err) {
      setFormError(err.message || 'Could not process photo.');
    }
  };

  const handleMemberSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const resolvedRole =
      selectedRole === 'other' ? customRole.trim() : selectedRole;

    if (!name.trim()) {
      setFormError('Please enter member name.');
      return;
    }
    if (!rollNo.trim()) {
      setFormError('Please enter member roll number.');
      return;
    }
    if (!department.trim()) {
      setFormError('Please enter member department.');
      return;
    }
    if (!resolvedRole) {
      setFormError('Please enter a role.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('rollNo', rollNo.trim());
      fd.append('department', department.trim());
      fd.append('category', selectedCategory);
      fd.append('role', resolvedRole);
      fd.append('position', resolvedRole);
      fd.append('intro', intro.trim());
      fd.append('skills', skillsText.trim());
      fd.append('linkedIn', linkedIn.trim());
      fd.append('github', github.trim());
      if (memberPhotoFile) {
        fd.append('photo', memberPhotoFile);
      }

      const res = editingMemberId
        ? await updateTeamMember(batch, editingMemberId, fd)
        : await addTeamMember(batch, fd);

      setTeam(res.data.data);
      setIsMemberModalOpen(false);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save member details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!window.confirm('Remove this member from the team batch?')) return;
    try {
      const res = await removeTeamMember(batch, memberId);
      setTeam(res.data.data);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove member.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-40">
        <Spinner size="lg" />
      </div>
    );
  }

  const members = team?.members || [];
  const filteredMembers =
    categoryFilter === 'All'
      ? members
      : members.filter((m) => getMemberCategory(m) === categoryFilter);

  return (
    <div className="space-y-8 select-none">
      {/* Back Link */}
      <Link to="/dashboard/teams" className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors text-sm font-bold">
        <HiArrowLeft /> Back to Teams
      </Link>

      {/* Page Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">Team Batch {batch}</h1>
          <p className="text-sm text-slate-500">Organized into Technical, Organising, Designing, and Social Media teams</p>
        </div>

        {canManage && team?._id && (
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={groupPhotoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleGroupPhotoUpload}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={updatingGroupPhoto}
              onClick={() => groupPhotoInputRef.current?.click()}
            >
              <HiPhoto className="w-4 h-4 mr-1.5" />
              Update Batch Photo
            </Button>
            <Button type="button" variant="primary" onClick={openAddMemberModal}>
              <HiPlus className="w-5 h-5 mr-1.5" />
              Add Member
            </Button>
          </div>
        )}
      </div>

      {/* Group Photo Banner */}
      {team?.groupPhoto && (
        <Card className="p-0 overflow-hidden border border-slate-200/10">
          <div className="h-56 sm:h-64 relative bg-slate-900">
            <img
              src={team.groupPhoto}
              alt={`Team Batch ${batch}`}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent flex items-end p-6 text-white">
              <div className="flex items-center gap-3">
                <Badge variant="primary">Batch {batch}</Badge>
                <span className="text-xs font-semibold text-slate-200">
                  {members.length} Core Members
                </span>
              </div>
            </div>
          </div>
        </Card>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      {/* 4 Team Category Tabs */}
      <div className="flex flex-wrap border-b border-slate-200/20 gap-6">
        {['All', ...TEAM_CATEGORIES].map((cat) => {
          const count =
            cat === 'All'
              ? members.length
              : members.filter((m) => getMemberCategory(m) === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`pb-3 text-sm font-bold relative cursor-pointer ${
                categoryFilter === cat ? 'text-primary' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {cat} ({count})
              {categoryFilter === cat && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          );
        })}
      </div>

      {/* Team Cards Grid */}
      {filteredMembers.length === 0 ? (
        <div className="text-center py-20 glass rounded-2xl border border-slate-200/10 space-y-3">
          <p className="text-slate-500 font-medium">
            {categoryFilter === 'All'
              ? 'No members added to this batch roster yet.'
              : `No members added in ${categoryFilter} yet.`}
          </p>
          {canManage && team?._id && (
            <Button type="button" variant="outline" size="sm" onClick={openAddMemberModal}>
              <HiPlus className="w-4 h-4 mr-1" /> Add {categoryFilter !== 'All' ? categoryFilter : 'First'} Member
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {filteredMembers.map((member) => {
            const memberCategory = getMemberCategory(member);
            const displayRole = member.role || member.position;
            return (
              <Card key={member._id} className="text-center space-y-4 border border-slate-200/10 relative group flex flex-col justify-between">
                {canManage && (
                  <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => openEditMemberModal(member)}
                      aria-label={`Edit ${member.name}`}
                      className="p-1.5 rounded-lg text-primary hover:bg-primary/10 cursor-pointer"
                      title="Edit member"
                    >
                      <HiPencilSquare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member._id)}
                      aria-label={`Remove ${member.name}`}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title="Remove member"
                    >
                      <HiTrash className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  {/* Photo */}
                  <div className="flex justify-center">
                    <Avatar src={member.photo} name={member.name} size="lg" className="ring-4 ring-primary/10" />
                  </div>

                  {/* Identity info */}
                  <div className="space-y-1">
                    <h4 className="font-extrabold text-slate-800 dark:text-white leading-tight">{member.name}</h4>
                    {(member.rollNo || member.department) && (
                      <p className="text-xs text-slate-400 font-semibold font-mono">
                        {[member.rollNo, member.department].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                      <Badge variant={categoryVariant(memberCategory)}>{memberCategory}</Badge>
                      {displayRole && <Badge variant="secondary">{displayRole}</Badge>}
                    </div>
                  </div>

                  {/* Brief Intro */}
                  {member.intro && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-3">
                      {member.intro}
                    </p>
                  )}

                  {/* Skills pills */}
                  {(member.skills || []).length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                      {member.skills.map((skill) => (
                        <span key={skill} className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-950 font-bold text-slate-500">
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Social icons */}
                {(member.linkedIn || member.github) && (
                  <div className="flex justify-center gap-4 text-slate-400 pt-3 border-t border-slate-200/10">
                    {member.linkedIn && (
                      <a
                        href={member.linkedIn}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${member.name} LinkedIn`}
                        className="hover:text-sky-500 transition-colors"
                      >
                        <SiLinkedin className="w-5 h-5" />
                      </a>
                    )}
                    {member.github && (
                      <a
                        href={member.github}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${member.name} GitHub`}
                        className="hover:text-slate-800 dark:hover:text-white transition-colors"
                      >
                        <SiGithub className="w-5 h-5" />
                      </a>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Member Modal */}
      {canManage && (
        <Modal
          isOpen={isMemberModalOpen}
          onClose={() => setIsMemberModalOpen(false)}
          title={editingMemberId ? `Edit Member · Batch ${batch}` : `Add Member · Batch ${batch}`}
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleMemberSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                {formError}
              </div>
            )}

            <input
              ref={memberPhotoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleMemberPhotoSelect}
              className="hidden"
            />

            {/* Member Photo */}
            <div className="flex items-center gap-4">
              {memberPhotoPreview ? (
                <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-primary flex-shrink-0">
                  <img src={memberPhotoPreview} alt="Member preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setMemberPhotoFile(null);
                      setMemberPhotoPreview('');
                    }}
                    className="absolute inset-0 bg-slate-950/50 text-white flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <HiXMark className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <Avatar name={name || 'M'} size="lg" />
              )}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => memberPhotoInputRef.current?.click()}
                >
                  <HiPhoto className="w-4 h-4 mr-1.5" />
                  {editingMemberId ? 'Change Photo' : 'Upload Member Photo'}
                </Button>
                <p className="text-[11px] text-slate-400 mt-1">Profile pic (JPEG, PNG, WEBP, GIF)</p>
              </div>
            </div>

            {/* 1-click Team Category Selector */}
            <div className="flex flex-col gap-2 w-full">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Team Category <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TEAM_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-primary text-white border-primary shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary/40'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Name"
                placeholder="e.g. Ananya Rao"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Input
                label="Roll No"
                placeholder="e.g. 23911A0501"
                value={rollNo}
                onChange={(e) => setRollNo(e.target.value)}
                required
              />
              <Input
                label="Department"
                placeholder="e.g. CSE"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                required
              />
            </div>

            {/* 1-click Role Selector */}
            <div className="flex flex-col gap-2 w-full">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Role <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TEAM_ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRole(r)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedRole === r
                        ? 'bg-primary text-white border-primary shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary/40'
                    }`}
                  >
                    {r}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedRole('other')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    selectedRole === 'other'
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary/40'
                  }`}
                >
                  Other (Custom)
                </button>
              </div>
            </div>

            {selectedRole === 'other' && (
              <Input
                label="Custom Role"
                placeholder="e.g. Event Lead, Content Creator"
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value)}
                required
              />
            )}

            <div className="flex flex-col gap-1.5 w-full">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Brief Intro About Them
              </label>
              <textarea
                placeholder="e.g. Full-stack developer passionate about mentoring students in React and system design."
                value={intro}
                onChange={(e) => setIntro(e.target.value)}
                rows={3}
                className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="LinkedIn URL"
                type="url"
                placeholder="https://linkedin.com/in/username"
                value={linkedIn}
                onChange={(e) => setLinkedIn(e.target.value)}
              />
              <Input
                label="GitHub URL (Optional)"
                type="url"
                placeholder="https://github.com/username"
                value={github}
                onChange={(e) => setGithub(e.target.value)}
              />
            </div>

            <Input
              label="Skills (Optional, comma-separated)"
              placeholder="e.g. React, Node.js, C++"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
            />

            <Button type="submit" variant="primary" loading={submitting} className="w-full py-3">
              {editingMemberId ? 'Save Member Changes' : `Add Member to ${selectedCategory}`}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default TeamBatch;
