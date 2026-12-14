import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  HiUsers,
  HiMagnifyingGlass,
  HiShieldCheck,
  HiTrash,
  HiUserPlus,
  HiNoSymbol,
  HiPencilSquare,
  HiPlus,
} from 'react-icons/hi2';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import {
  getAllUsers,
  updateUser,
  toggleUserActive,
  changeUserRole,
  deleteUser,
} from '../../api/user.service';

const DEPARTMENTS = ['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CSD', 'CSM', 'CAI', 'Faculty', 'Management'];

const UserManagement = () => {
  const { user, can } = useAuth();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [loading, setLoading] = useState(true);

  const [editingUser, setEditingUser] = useState(null);
  const [editUserForm, setEditUserForm] = useState({
    name: '',
    rollNo: '',
    department: 'CSE',
    year: '',
    eventsParticipated: 0,
    eventsWon: 0,
    attendance: 0,
    skillsText: '',
    badges: [],
  });
  const [newBadge, setNewBadge] = useState({ name: '', icon: '🏅' });
  const [savingUser, setSavingUser] = useState(false);

  const isPrivileged = ['admin', 'superadmin'].includes(user?.role);
  const canEdit = Boolean(can?.editContent) || isPrivileged;
  const canDelete = Boolean(can?.deleteAdmin) || user?.role === 'superadmin';

  const loadUsers = useCallback(async () => {
    try {
      const res = await getAllUsers({ limit: 100 });
      setUsers(res.data.data || []);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadUsers();
    });
    return () => {
      active = false;
    };
  }, [loadUsers]);

  useSocketEvent('users:updated', loadUsers);

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    const matchSearch =
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.rollNo?.toLowerCase().includes(q);
    const matchRole = filterRole === 'all' || u.role === filterRole;
    return matchSearch && matchRole;
  });

  const canModifyTarget = (targetUser) => {
    if (!canEdit) return false;
    if (targetUser.isSuperAdminLocked || targetUser.role === 'superadmin') {
      return String(targetUser._id) === String(user?._id);
    }
    return true;
  };

  const openEditUserModal = (targetUser) => {
    setEditingUser(targetUser);
    setEditUserForm({
      name: targetUser.name || '',
      rollNo: targetUser.rollNo || '',
      department: targetUser.department || 'CSE',
      year: targetUser.year ?? '',
      eventsParticipated: targetUser.eventsParticipated ?? 0,
      eventsWon: targetUser.eventsWon ?? 0,
      attendance: targetUser.attendance ?? 0,
      skillsText: Array.isArray(targetUser.skills) ? targetUser.skills.join(', ') : '',
      badges: Array.isArray(targetUser.badges)
        ? targetUser.badges.map((b) => ({ name: b.name, icon: b.icon || '🏅' }))
        : [],
    });
    setNewBadge({ name: '', icon: '🏅' });
  };

  const handleAddBadge = () => {
    if (!newBadge.name.trim()) return;
    setEditUserForm((prev) => ({
      ...prev,
      badges: [...prev.badges, { name: newBadge.name.trim(), icon: newBadge.icon.trim() || '🏅' }],
    }));
    setNewBadge({ name: '', icon: '🏅' });
  };

  const handleRemoveBadge = (idx) => {
    setEditUserForm((prev) => ({
      ...prev,
      badges: prev.badges.filter((_, i) => i !== idx),
    }));
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingUser(true);
    try {
      const payload = {
        name: editUserForm.name.trim(),
        rollNo: editUserForm.rollNo.trim(),
        department: editUserForm.department,
        year: editUserForm.year === '' ? null : Number(editUserForm.year),
        eventsParticipated: Math.max(0, Number(editUserForm.eventsParticipated) || 0),
        eventsWon: Math.max(0, Number(editUserForm.eventsWon) || 0),
        attendance: Math.min(100, Math.max(0, Number(editUserForm.attendance) || 0)),
        skills: editUserForm.skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        badges: editUserForm.badges,
      };
      const res = await updateUser(editingUser._id, payload);
      const updated = res.data?.data;
      if (updated) {
        setUsers((prev) => prev.map((u) => (u._id === updated._id ? updated : u)));
      }
      setEditingUser(null);
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to update user details');
    } finally {
      setSavingUser(false);
    }
  };

  const toggleStatus = async (id) => {
    try {
      const res = await toggleUserActive(id);
      setUsers((prev) =>
        prev.map((u) => (u._id === id ? { ...u, isActive: res.data.data.isActive } : u))
      );
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to toggle status');
    }
  };

  const changeRole = async (id, newRole) => {
    try {
      const res = await changeUserRole(id, newRole);
      setUsers((prev) =>
        prev.map((u) => (u._id === id ? { ...u, role: res.data.data.role } : u))
      );
    } catch (error) {
      alert(error.response?.data?.message || 'Failed to change role');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this user?')) {
      try {
        await deleteUser(id);
        setUsers((prev) => prev.filter((u) => u._id !== id));
      } catch (error) {
        alert(error.response?.data?.message || 'Failed to delete user');
      }
    }
  };

  const counts = {
    total: users.length,
    superadmin: users.filter((u) => u.role === 'superadmin').length,
    admins: users.filter((u) => u.role === 'admin').length,
    members: users.filter((u) => u.role === 'member').length,
    students: users.filter((u) => u.role === 'student').length,
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white flex items-center gap-3">
            <HiUsers className="text-primary" /> User Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Edit student profiles, scores, badges, roles, and account access.
          </p>
        </div>
        <Link
          to="/dashboard/admin/add-admin"
          className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-primary to-secondary text-white font-bold rounded-xl shadow-lg shadow-primary/30 hover:shadow-xl hover:-translate-y-0.5 transition-all text-sm self-start sm:self-auto"
        >
          <HiUserPlus className="w-5 h-5" /> Add Admin
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total', value: counts.total, color: 'text-slate-800 dark:text-white' },
          { label: 'Super Admins', value: counts.superadmin, color: 'text-amber-500' },
          { label: 'Admins', value: counts.admins, color: 'text-primary' },
          { label: 'Members', value: counts.members, color: 'text-emerald-500' },
          { label: 'Students', value: counts.students, color: 'text-secondary' },
        ].map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="text-center py-3">
              <p className={`text-2xl font-black ${s.color}`}>{s.value}</p>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">{s.label}</p>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search by name, roll no, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full py-2.5 pl-11 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
          <HiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        </div>
        <select
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Roles</option>
          <option value="superadmin">Super Admin</option>
          <option value="admin">Admin</option>
          <option value="member">Member</option>
          <option value="student">Student</option>
        </select>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/10 bg-slate-50 dark:bg-slate-900/60">
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase">User</th>
                <th className="px-5 py-4 text-left text-xs font-bold text-slate-400 uppercase hidden md:table-cell">Dept / Roll</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase hidden lg:table-cell">Events / Wins</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Role</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Status</th>
                <th className="px-5 py-4 text-center text-xs font-bold text-slate-400 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/10">
              {filtered.map((u, idx) => (
                <motion.tr
                  key={u._id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.02 }}
                  className={`transition-colors ${u.isSuperAdminLocked ? 'bg-amber-500/5' : 'hover:bg-slate-50 dark:hover:bg-slate-900/30'}`}
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full text-white flex items-center justify-center font-bold text-sm flex-shrink-0 ${u.isSuperAdminLocked ? 'bg-gradient-to-tr from-amber-400 to-rose-500' : 'bg-gradient-to-tr from-primary to-secondary'}`}>
                        {u.isSuperAdminLocked ? '🔒' : u.name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-white text-sm">{u.name}</p>
                        <p className="text-[11px] text-slate-400">{u.email}</p>
                        {u.isSuperAdminLocked && <p className="text-[10px] text-amber-500 font-bold">LOCKED ROLE</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-slate-500 text-xs hidden md:table-cell">
                    <p className="font-mono font-semibold text-slate-700 dark:text-slate-300">{u.rollNo}</p>
                    <p className="text-[11px]">{u.department}{u.year ? ` · Y${u.year}` : ''}</p>
                  </td>
                  <td className="px-5 py-4 text-center hidden lg:table-cell text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {u.eventsParticipated ?? 0}
                    </span>
                    {' / '}
                    <span className="font-bold text-amber-500">{u.eventsWon ?? 0} wins</span>
                    {(u.badges || []).length > 0 && (
                      <p className="text-[10px] text-primary mt-0.5">{u.badges.length} badge(s)</p>
                    )}
                  </td>
                  <td className="px-5 py-4 text-center">
                    {u.isSuperAdminLocked ? (
                      <Badge variant="warning" className="uppercase text-[10px]">Super Admin</Badge>
                    ) : (
                      <select
                        value={u.role}
                        onChange={(e) => changeRole(u._id, e.target.value)}
                        disabled={user?.role !== 'superadmin'}
                        className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border-0 rounded px-2 py-1 outline-none ring-1 ring-slate-200 dark:ring-slate-700 disabled:opacity-60"
                      >
                        <option value="student">Student</option>
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    )}
                  </td>
                  <td className="px-5 py-4 text-center">
                    {u.isSuperAdminLocked ? (
                      <Badge variant="success">Active</Badge>
                    ) : (
                      <button
                        onClick={() => toggleStatus(u._id)}
                        disabled={user?.role !== 'superadmin'}
                        className={`text-2xl ${u.isActive === false ? 'text-slate-300 dark:text-slate-600' : 'text-emerald-500'} hover:opacity-75 transition-opacity disabled:opacity-40 cursor-pointer`}
                        title={user?.role === 'superadmin' ? 'Toggle Active Status' : 'Only Super Admin can suspend users'}
                      >
                        {u.isActive === false ? <HiNoSymbol /> : <HiShieldCheck />}
                      </button>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        disabled={!canModifyTarget(u)}
                        className="p-2 text-primary hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                        title="Edit Profile, Stats & Badges"
                      >
                        <HiPencilSquare className="w-4 h-4" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(u._id)}
                          disabled={u.isSuperAdminLocked}
                          className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                          title="Delete User"
                        >
                          <HiTrash className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {loading ? (
            <div className="py-16 text-center text-slate-400">Loading users...</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              <HiUsers className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-semibold">No users found</p>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Edit User Details, Leaderboard Stats & Badges Modal */}
      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit User · ${editingUser?.name || ''}`}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Full Name</label>
              <input
                type="text"
                value={editUserForm.name}
                onChange={(e) => setEditUserForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Roll No</label>
              <input
                type="text"
                value={editUserForm.rollNo}
                onChange={(e) => setEditUserForm((p) => ({ ...p, rollNo: e.target.value }))}
                className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Department</label>
              <select
                value={editUserForm.department}
                onChange={(e) => setEditUserForm((p) => ({ ...p, department: e.target.value }))}
                className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Year (1–4 or Blank)</label>
              <select
                value={editUserForm.year}
                onChange={(e) => setEditUserForm((p) => ({ ...p, year: e.target.value }))}
                className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              >
                <option value="">N/A</option>
                <option value="1">1st Year</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
                <option value="4">4th Year</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Events Joined</label>
              <input
                type="number"
                min={0}
                value={editUserForm.eventsParticipated}
                onChange={(e) => setEditUserForm((p) => ({ ...p, eventsParticipated: e.target.value }))}
                className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Events Won</label>
              <input
                type="number"
                min={0}
                value={editUserForm.eventsWon}
                onChange={(e) => setEditUserForm((p) => ({ ...p, eventsWon: e.target.value }))}
                className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Attendance %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={editUserForm.attendance}
                onChange={(e) => setEditUserForm((p) => ({ ...p, attendance: e.target.value }))}
                className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Skills (comma-separated)</label>
            <input
              type="text"
              value={editUserForm.skillsText}
              onChange={(e) => setEditUserForm((p) => ({ ...p, skillsText: e.target.value }))}
              placeholder="React, Node.js, DSA"
              className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="block text-xs font-semibold text-slate-500">Badges Earned</label>
            <div className="flex flex-wrap gap-2">
              {editUserForm.badges.map((b, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold border border-primary/20"
                >
                  <span>{b.icon}</span>
                  <span>{b.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBadge(i)}
                    className="text-rose-500 hover:text-rose-600 ml-1 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newBadge.icon}
                onChange={(e) => setNewBadge((p) => ({ ...p, icon: e.target.value }))}
                placeholder="🏅"
                className="w-16 py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-center"
              />
              <input
                type="text"
                value={newBadge.name}
                onChange={(e) => setNewBadge((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Hackathon Winner"
                className="flex-1 py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm"
              />
              <Button type="button" variant="outline" size="sm" onClick={handleAddBadge}>
                <HiPlus className="w-4 h-4" /> Add
              </Button>
            </div>
          </div>

          <Button type="submit" variant="primary" loading={savingUser} className="w-full py-3">
            Save User Changes
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default UserManagement;
