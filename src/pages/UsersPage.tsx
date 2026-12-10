import { useEffect, useState } from 'react';
import { Edit2, Key, Plus, Search, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { apiRequest } from '../lib/api';
import { formatDateTimeId, getRoleLabel } from '../lib/formatters';
import type { RoleId, TpsRecord, UserRecord } from '../types/pilkades';

export function UsersPage({
  token,
  currentUser,
  onToast,
}: {
  token: string;
  currentUser: UserRecord;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}) {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [tpsList, setTpsList] = useState<TpsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    username: '',
    fullName: '',
    role: 'operator_tps' as RoleId,
    assignedTpsId: '',
    password: '',
    phone: '',
    email: '',
    isActive: true,
  });

  const loadUsers = async () => {
    setLoading(true);
    try {
      const [uRes, tRes] = await Promise.all([
        apiRequest<{ users: UserRecord[] }>('/api/users', { token }),
        apiRequest<{ tps: TpsRecord[] }>('/api/tps', { token }),
      ]);
      setUsers(uRes.users);
      setTpsList(tRes.tps);
    } catch (err) {
      onToast('error', 'Gagal Memuat Pengguna', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [token]);

  const openCreate = () => {
    setEditingUser(null);
    setForm({
      username: '',
      fullName: '',
      role: 'operator_tps',
      assignedTpsId: '',
      password: '',
      phone: '',
      email: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (u: UserRecord) => {
    setEditingUser(u);
    setForm({
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      assignedTpsId: u.assignedTpsId || '',
      password: '',
      phone: u.phone || '',
      email: u.email || '',
      isActive: u.isActive,
    });
    setModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingUser) {
        await apiRequest(`/api/users/${editingUser.id}`, {
          method: 'PUT',
          token,
          body: {
            fullName: form.fullName,
            role: form.role,
            assignedTpsId: form.role === 'operator_tps' ? form.assignedTpsId || null : null,
            isActive: form.isActive,
            phone: form.phone,
            email: form.email,
          },
        });
        onToast('success', 'Pengguna Diperbarui');
      } else {
        await apiRequest('/api/users', {
          method: 'POST',
          token,
          body: {
            username: form.username,
            fullName: form.fullName,
            role: form.role,
            assignedTpsId: form.role === 'operator_tps' ? form.assignedTpsId || null : null,
            password: form.password,
            phone: form.phone,
            email: form.email,
          },
        });
        onToast('success', 'Pengguna Baru Ditambahkan');
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      onToast('error', 'Gagal Menyimpan Pengguna', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: UserRecord) => {
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PUT',
        token,
        body: { isActive: !u.isActive },
      });
      onToast('success', u.isActive ? 'Akun Dinonaktifkan' : 'Akun Diaktifkan');
      await loadUsers();
    } catch (err) {
      onToast('error', 'Gagal Mengubah Status', err instanceof Error ? err.message : undefined);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        token,
        body: { newPassword },
      });
      onToast('success', 'Kata Sandi Direset', `Sandi baru untuk @${resetTarget.username} telah aktif.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      onToast('error', 'Gagal Reset Kata Sandi', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/users/${deleteTarget.id}`, { method: 'DELETE', token });
      onToast('success', 'Pengguna Dihapus');
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      onToast('error', 'Gagal Menghapus Pengguna', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const filtered = users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return u.username.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Manajemen Pengguna & Hak Akses</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola akun Super Admin, Admin Panitia, dan penugasan Operator TPS.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tambah Pengguna
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau username..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Memuat pengguna...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Nama & Username</th>
                  <th className="py-3 px-4">Peran (Role)</th>
                  <th className="py-3 px-4">Penugasan TPS</th>
                  <th className="py-3 px-4">Login Terakhir</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((u) => {
                  const tpsObj = tpsList.find((t) => t.id === u.assignedTpsId);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{u.fullName}</p>
                        <p className="text-xs font-mono text-slate-500">@{u.username}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {getRoleLabel(u.role)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {tpsObj ? `TPS ${tpsObj.nomorTps}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-500 tabular-nums">
                        {formatDateTimeId(u.lastLoginAt)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 text-xs font-medium rounded border ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          title="Edit"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword('');
                          }}
                          title="Reset Kata Sandi"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium"
                        >
                          <Key className="w-3.5 h-3.5" />
                        </button>
                        {u.id !== currentUser.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              title={u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium"
                            >
                              {u.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              title="Hapus"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 text-xs font-medium"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              {!editingUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role Pengguna</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as RoleId })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {currentUser.role === 'super_admin' && (
                    <option value="super_admin">Super Admin</option>
                  )}
                  <option value="admin_panitia">Admin Panitia</option>
                  <option value="operator_tps">Operator TPS</option>
                  <option value="publik">Publik</option>
                </select>
              </div>
              {form.role === 'operator_tps' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tetapkan ke TPS
                  </label>
                  <select
                    value={form.assignedTpsId}
                    onChange={(e) => setForm({ ...form, assignedTpsId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Belum Ditugaskan --</option>
                    {tpsList.map((t) => (
                      <option key={t.id} value={t.id}>
                        TPS {t.nomorTps} — {t.namaTps}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {!editingUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kata Sandi (Min. 6 Karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#0F2544] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-1">Reset Kata Sandi</h3>
            <p className="text-xs text-slate-500 mb-4">
              Atur kata sandi baru untuk akun <strong>@{resetTarget.username}</strong>.
            </p>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Kata sandi baru (min. 6 karakter)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-lg bg-slate-100 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#C81E1E] text-white text-sm font-semibold"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        danger
        loading={saving}
        title="Hapus Pengguna?"
        message={`Anda yakin ingin menghapus akun @${deleteTarget?.username}?`}
        confirmLabel="Ya, Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteUser}
      />
    </div>
  );
}
