import { useState, useEffect } from 'react';
import {
  Sparkles,
  Users,
  Search,
  ShieldAlert,
  Trash2,
  Lock,
  Unlock,
  Mail,
  Phone,
  Edit,
  X,
  Save,
  UserCheck
} from 'lucide-react';
import toast from 'react-hot-toast';

import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import dummyData from '../../assets/dummyData.json';
import { API_BASE_URL, apiFetch} from '../../config/api.js';
import AdminReportButton from '../../components/admin/AdminReportButton.jsx';

const roleToLabel = { admin: 'Admin', vip_client: 'VIP Client', team_member: 'Team Member', client: 'Client', user: 'Client' };
const roleToApi = { Admin: 'admin', 'VIP Client': 'vip_client', 'Team Member': 'team_member', Client: 'client' };
const statusToLabel = { active: 'Active', inactive: 'In-Active', suspended: 'Suspended', closed: 'Closed' };

const normalizeUser = (user) => ({
  ...user,
  id: user.id || user._id,
  name: user.name || 'Unnamed user',
  email: user.email || 'No email',
  image: user.image || user.avatar || '',
  phone: user.contact || user.phone || '',
  country: user.country || '',
  responsibility: user.responsibility || '',
  role: roleToLabel[user.role] || user.role || 'Client',
  status: statusToLabel[user.status] || user.status || 'Unknown'
});

const UserAvatar = ({ user }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = user.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  if (!user.image || imageFailed) {
    return (
      <span
        aria-label={`No profile photo for ${user.name}`}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-400/10 text-xs font-black text-amber-200"
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={user.image}
      alt={`${user.name}'s profile`}
      referrerPolicy="no-referrer"
      onError={() => setImageFailed(true)}
      className="h-10 w-10 shrink-0 rounded-xl border-2 border-amber-400/40 object-cover shadow-md"
    />
  );
};

const AdminUsers = () => {
  const data = dummyData.adminUserManagement;
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL'); // 'ALL', 'Client', 'Admin', 'VIP Client'

  // Edit Modal State
  const [editingUser, setEditingUser] = useState(null);
  const [editFormData, setEditFormData] = useState({
    name: '',
    email: '',
    phone: '',
    country: '',
    role: 'Client',
    responsibility: '',
    status: 'Active'
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadUsers = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/users`, { credentials: 'include' });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'User records could not be loaded.');
        }
        setUsers(result.users.map(normalizeUser));
      } catch (error) {
        toast.error(error.message || 'User records could not be loaded.');
      } finally {
        setIsLoading(false);
      }
    };
    void loadUsers();
  }, []);

  const triggerToast = (msg) => {
    toast.success(msg, {
      duration: 3000,
      position: 'top-right',
      style: {
        background: '#10140f',
        border: '1px solid rgba(251, 191, 36, 0.35)',
        borderRadius: '12px',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.4)',
        color: '#f3f4f6',
        fontSize: '13px',
        fontWeight: 600,
        padding: '12px 16px'
      },
      iconTheme: {
        primary: '#fbbf24',
        secondary: '#10140f'
      }
    });
  };

  // Toggle User Status (Active / Suspended)
  const toggleUserStatus = async (id) => {
    const selectedUser = users.find((user) => user.id === id);
    if (!selectedUser) return;

    const nextStatus = selectedUser.status === 'Active' ? 'Suspended' : 'Active';
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus.toLowerCase() })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'User status could not be updated.');
      setUsers((prev) => prev.map((user) => user.id === id ? normalizeUser(result.user) : user));
    } catch (error) {
      toast.error(error.message || 'User status could not be updated.');
      return;
    }
    triggerToast(`User ${selectedUser.name} status updated to ${nextStatus}`);
  };

  // Open Edit Modal
  const handleEditClick = (user) => {
    setEditingUser(user);
    setEditFormData({
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      country: user.country,
      role: user.role,
      responsibility: user.responsibility || '',
      status: user.status
    });
  };

  // Save Edit Form
  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/users/${encodeURIComponent(editingUser.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editFormData.name,
          contact: editFormData.phone,
          country: editFormData.country,
          role: roleToApi[editFormData.role],
          responsibility: editFormData.role === 'Team Member' ? editFormData.responsibility : '',
          status: editFormData.status.toLowerCase().replace('-', '')
        })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'User could not be updated.');
      setUsers((prev) => prev.map((user) => user.id === editingUser.id ? normalizeUser(result.user) : user));
    } catch (error) {
      toast.error(error.message || 'User could not be updated.');
      return;
    }

    triggerToast(`User "${editFormData.name}" updated successfully`);
    setEditingUser(null);
  };

  // Delete User Handler
  const handleDeleteUser = async (id, name) => {
    if (window.confirm(`Are you sure you want to permanently delete ${name}?`)) {
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/users/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'include'
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'User could not be deleted.');
        setUsers((prev) => prev.filter((user) => user.id !== id));
      } catch (error) {
        toast.error(error.message || 'User could not be deleted.');
        return;
      }
      triggerToast(`User "${name}" deleted from records`);
    }
  };

  if (!data) return null;

  // Filter Users
  const query = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    const matchesSearch = [u.name, u.email, u.country, u.phone]
      .some((value) => value.toLowerCase().includes(query));

    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  return (
    <div className="relative flex min-h-screen w-full min-w-0 overflow-x-hidden bg-[#020602] text-white selection:bg-amber-400 selection:text-black">
      {/* ---------------- 1. ADMIN SIDEBAR ---------------- */}
      <AdminSidebar />

      {/* ---------------- 2. MAIN CONTENT AREA ---------------- */}
      <main className="relative z-10 ml-0 w-full min-w-0 flex-1 space-y-6 p-4 pt-20 sm:space-y-8 sm:p-6 lg:ml-72 lg:w-[calc(100%-18rem)] lg:flex-none lg:p-8 lg:pt-8">
        
        {/* Background Ambient Glow */}
        <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[800px] h-[400px] bg-gradient-to-tr from-amber-400/20 via-yellow-500/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* ---------------- 3. PAGE HEADER ---------------- */}
        <div className="flex min-w-0 flex-col justify-between gap-5 rounded-3xl border border-amber-400/35 bg-gradient-to-r from-[#0e0c02] via-[#1c1800] to-[#0e0c02] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-2xl sm:p-7 md:flex-row md:items-center">
          <div className="min-w-0 space-y-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-black uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} />
              <span>{data.badge}</span>
            </div>

            <h1 className="break-words text-2xl font-black tracking-tight text-white sm:text-4xl">
              {data.heading}
            </h1>

            <p className="max-w-2xl text-xs leading-relaxed text-gray-300 sm:text-sm">
              {data.subheading}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
            <AdminReportButton
              title="Investrade Registered Users"
              fileName="investrade-users-report"
              rows={filteredUsers}
              columns={[
                { key: 'name', label: 'Name' },
                { key: 'email', label: 'Email' },
                { key: 'phone', label: 'Phone' },
                { key: 'country', label: 'Country' },
                { key: 'role', label: 'Role' },
                { key: 'status', label: 'Status' },
                { key: 'responsibility', label: 'Responsibility' }
              ]}
            />
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-amber-400/30 bg-[#1c1800] px-5 py-3 font-mono text-xs font-extrabold text-amber-300">
              <UserCheck className="w-4 h-4" />
              <span>Total Users: {users.length}</span>
            </div>
          </div>
        </div>

        {/* ---------------- 4. SEARCH & ROLE FILTER BAR ---------------- */}
        {isLoading && (
          <p role="status" className="text-center text-sm text-gray-400">Loading user records from MongoDB…</p>
        )}
        <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-amber-400/30 bg-[#080702]/90 p-3 shadow-xl backdrop-blur-xl sm:p-4 lg:flex-row lg:items-center lg:justify-between">
          
          {/* Search Box */}
          <div className="relative w-full min-w-0 lg:max-w-md lg:flex-1">
            <Search className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, email, or country..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search users by name, email, phone, or country"
              className="min-h-11 w-full rounded-xl border border-amber-400/30 bg-[#121003] pl-10 pr-4 py-2.5 text-xs text-white placeholder-gray-500 focus:border-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/50"
            />
          </div>

          {/* Role Filter Tabs */}
          <div role="group" aria-label="Filter users by role" className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto pb-1 lg:justify-end lg:pb-0">
            {['ALL', 'Client', 'VIP Client', 'Team Member', 'Admin'].map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                aria-pressed={roleFilter === role}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                  roleFilter === role
                    ? 'bg-amber-400 text-black shadow-[0_0_15px_rgba(251,191,36,0.4)]'
                    : 'bg-[#121003] text-gray-300 hover:text-white border border-amber-400/20'
                }`}
              >
                {role}
              </button>
            ))}
          </div>

        </div>

        {/* ---------------- 5. USERS DIRECTORY TABLE ---------------- */}
        <div className="min-w-0 space-y-5 rounded-3xl border border-amber-400/30 bg-[#080702]/90 p-4 shadow-2xl backdrop-blur-xl sm:space-y-6 sm:p-6 lg:p-8">
          <div className="flex min-w-0 items-center justify-between gap-3 border-b border-amber-400/20 pb-4">
            <h3 className="flex min-w-0 items-center gap-2 text-base font-black text-white sm:text-lg">
              <Users className="w-5 h-5 text-amber-400" />
              <span className="min-w-0 break-words">User Accounts Directory ({filteredUsers.length})</span>
            </h3>
          </div>

          <div className="space-y-3 xl:hidden">
            {filteredUsers.length === 0 && !isLoading ? (
              <p className="rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-8 text-center text-sm text-gray-400">
                No users match your search or role filter.
              </p>
            ) : filteredUsers.map((user) => {
              const isAdmin = user.role === 'Admin';
              const isActive = user.status === 'Active';

              return (
                <article key={user.id} className="min-w-0 space-y-4 rounded-2xl border border-amber-400/15 bg-[#0b0d08] p-4 shadow-lg">
                  <div className="flex min-w-0 items-start gap-3">
                    <UserAvatar user={user} />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <h4 className="break-words text-sm font-black text-white">{user.name}</h4>
                        {isAdmin && <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-label="Administrator" />}
                      </div>
                      <p className="mt-1 break-all text-[10px] font-bold text-amber-300">
                        {user.username ? `@${user.username}` : user.badge || user.email}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-black uppercase ${
                      isActive
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-red-500/40 bg-red-500/15 text-red-300'
                    }`}>
                      {user.status}
                    </span>
                  </div>

                  <dl className="grid min-w-0 grid-cols-1 gap-3 border-t border-white/[0.07] pt-3 sm:grid-cols-2">
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-wider text-gray-500">Email</dt>
                      <dd className="mt-1 flex min-w-0 items-start gap-2 break-all text-xs text-gray-200">
                        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>{user.email}</span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-wider text-gray-500">Phone</dt>
                      <dd className="mt-1 flex min-w-0 items-start gap-2 break-all text-xs text-gray-300">
                        <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>{user.phone || 'Not provided'}</span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-wider text-gray-500">Country</dt>
                      <dd className="mt-1 break-words text-xs font-semibold text-white">{user.country || 'Not provided'}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-wider text-gray-500">System role</dt>
                      <dd className="mt-1">
                        <span className={`inline-flex max-w-full rounded-full border px-2.5 py-1 text-[9px] font-black uppercase ${
                          isAdmin
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                            : user.role === 'VIP Client'
                              ? 'border-yellow-400/40 bg-yellow-400/10 text-yellow-200'
                              : user.role === 'Team Member'
                                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        }`}>
                          {user.role}
                        </span>
                      </dd>
                    </div>
                  </dl>

                  <div className="grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-3">
                    <button
                      type="button"
                      onClick={() => handleEditClick(user)}
                      aria-label={`Edit ${user.name}`}
                      className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl border border-amber-400/30 bg-[#121003] px-1 text-[9px] font-bold text-amber-200 transition hover:bg-amber-400 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      <Edit className="h-3.5 w-3.5 shrink-0" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleUserStatus(user.id)}
                      aria-label={`${isActive ? 'Suspend' : 'Activate'} ${user.name}`}
                      className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl border px-1 text-[9px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                        isActive
                          ? 'border-amber-400/30 bg-[#121003] text-amber-200 hover:bg-red-500/20 hover:text-red-200'
                          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                      }`}
                    >
                      {isActive ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <Unlock className="h-3.5 w-3.5 shrink-0" />}
                      <span>{isActive ? 'Suspend' : 'Activate'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(user.id, user.name)}
                      aria-label={`Delete ${user.name}`}
                      className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl border border-red-500/30 bg-[#121003] px-1 text-[9px] font-bold text-red-200 transition hover:bg-red-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden min-w-0 overflow-x-auto xl:block">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-amber-400/20 text-[11px] font-black uppercase text-gray-400">
                  <th className="py-3 px-4">User Profile</th>
                  <th className="py-3 px-4">Contact Parameters</th>
                  <th className="py-3 px-4">Country</th>
                  <th className="py-3 px-4">System Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-400/10 text-xs">
                {filteredUsers.length === 0 && !isLoading && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">
                      No users match your search or role filter.
                    </td>
                  </tr>
                )}
                {filteredUsers.map((user) => {
                  const isAdmin = user.role === 'Admin';
                  const isActive = user.status === 'Active';

                  return (
                    <tr key={user.id} className="hover:bg-[#121003] transition-colors">
                      
                      {/* Avatar & Name */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar user={user} />
                          <div className="min-w-0">
                            <div className="font-black text-white flex items-center gap-1.5">
                              {user.name}
                              {isAdmin && <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            </div>
                            <span className="block max-w-48 truncate text-[10px] font-bold text-amber-400">
                              {user.username ? `@${user.username}` : user.badge || user.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Email & Phone */}
                      <td className="py-4 px-4 space-y-0.5">
                        <div className="text-gray-300 font-mono flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          {user.email}
                        </div>
                        <div className="text-gray-400 font-mono text-[11px] flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          {user.phone || 'Not provided'}
                        </div>
                      </td>

                      {/* Country */}
                      <td className="max-w-40 break-words px-4 py-4 font-extrabold text-white">
                        <span>{user.country || 'Not provided'}</span>
                      </td>

                      {/* System Role */}
                      <td className="py-4 px-4">
                        <span
                          className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                            isAdmin
                              ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                              : user.role === 'VIP Client'
                              ? 'bg-yellow-400/15 text-yellow-300 border-yellow-400/40'
                                : user.role === 'Team Member'
                                ? 'bg-cyan-400/15 text-cyan-200 border-cyan-400/40'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          }`}
                        >
                          {user.role}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">
                        <span
                          className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                            isActive
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                              : 'bg-red-500/20 text-red-400 border-red-500/40'
                          }`}
                        >
                          {user.status}
                        </span>
                      </td>

                      {/* Action Buttons: EDIT & DELETE & TOGGLE */}
                      <td className="py-4 px-4 text-right space-x-2">
                        {/* Edit User Details */}
                        <button
                          onClick={() => handleEditClick(user)}
                          title="Edit User Details"
                          className="p-2 rounded-xl bg-[#121003] border border-amber-400/40 text-amber-400 hover:bg-amber-400 hover:text-black transition-all cursor-pointer"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        {/* Status Toggle */}
                        <button
                          onClick={() => toggleUserStatus(user.id)}
                          title="Toggle Status (Active/Suspended)"
                          className={`p-2 rounded-xl border transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[#121003] border-amber-400/30 text-amber-400 hover:bg-red-500/20 hover:text-red-400'
                              : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                          }`}
                        >
                          {isActive ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                        </button>

                        {/* Delete User */}
                        <button
                          onClick={() => handleDeleteUser(user.id, user.name)}
                          title="Delete User Account"
                          className="p-2 rounded-xl bg-[#121003] border border-red-500/30 text-red-400 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

      </main>

      {/* ---------------- 6. EDIT USER MODAL ---------------- */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex min-h-full items-start justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:p-5">
          <div className="relative my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg space-y-5 overflow-y-auto overscroll-contain rounded-3xl border border-amber-400/40 bg-[#080702] p-5 shadow-[0_0_50px_rgba(251,191,36,0.35)] animate-in fade-in duration-300 sm:max-h-[calc(100dvh-2.5rem)] sm:space-y-6 sm:p-8">
            
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              aria-label="Close edit user dialog"
              className="absolute right-4 top-4 rounded-lg p-2 text-gray-400 transition hover:bg-amber-400/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:right-5 sm:top-5"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="min-w-0 space-y-1 pr-9">
              <h3 className="flex min-w-0 items-center gap-2 text-lg font-black text-white sm:text-xl">
                <Edit className="w-5 h-5 text-amber-400" />
                <span className="min-w-0 break-words">Edit User: <span className="text-amber-300">{editingUser.name}</span></span>
              </h3>
              <p className="text-xs leading-relaxed text-gray-400">Modify credentials, contact information, and security permissions.</p>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-4">
              
              {/* Full Name */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Email & Phone Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={editFormData.email}
                    readOnly
                    aria-label="Verified Google email"
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={editFormData.phone}
                    onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Country & Role Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Country *</label>
                  <input
                    type="text"
                    required
                    value={editFormData.country}
                    onChange={(e) => setEditFormData({ ...editFormData, country: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">System Role *</label>
                  <select
                    value={editFormData.role}
                    onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="Client">Client</option>
                    <option value="VIP Client">VIP Client</option>
                    <option value="Team Member">Team Member</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
              </div>

              {editFormData.role === 'Team Member' && (
                <div className="space-y-1">
                  <label htmlFor="team-member-responsibility" className="text-xs font-bold text-gray-300">
                    Team Member Responsibility *
                  </label>
                  <textarea
                    id="team-member-responsibility"
                    required
                    maxLength={500}
                    rows={3}
                    value={editFormData.responsibility}
                    onChange={(e) => setEditFormData({ ...editFormData, responsibility: e.target.value })}
                    placeholder="Describe this team member's responsibilities..."
                    className="w-full resize-y bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-gray-500 focus:outline-none focus:border-amber-400"
                  />
                  <p className="text-right text-[10px] text-gray-500">{editFormData.responsibility.length}/500</p>
                </div>
              )}

              {/* Status Selector */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">Account Status *</label>
                <select
                  value={editFormData.status}
                  onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
                  className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="Active">Active</option>
                  <option value="In-Active">In-Active</option>
                  <option value="Suspended">Suspended</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="min-h-11 w-full rounded-xl border border-amber-400/20 bg-[#121003] px-5 py-3 text-xs font-bold text-gray-300 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:w-auto"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-xs font-extrabold text-black shadow-[0_0_20px_rgba(251,191,36,0.4)] transition-all hover:bg-yellow-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 sm:w-auto"
                >
                  <Save className="w-4 h-4 stroke-[2.5]" />
                  <span>Save User Changes</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
};

export default AdminUsers;