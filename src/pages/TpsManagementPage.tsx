import { useEffect, useMemo, useState } from 'react';
import { Edit2, Lock, Plus, Search, Trash2, X } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { apiRequest } from '../lib/api';
import { formatNumber, getTpsStatusMeta } from '../lib/formatters';
import type { TpsRecord, UserRecord } from '../types/pilkades';

interface EnrichedTps extends TpsRecord {
  operatorName: string;
  operatorUsername: string;
  operatorPhone: string;
}

export function TpsManagementPage({
  token,
  onToast,
  onDataChanged,
}: {
  token: string;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onDataChanged: () => void;
}) {
  const [tpsList, setTpsList] = useState<EnrichedTps[]>([]);
  const [operators, setOperators] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EnrichedTps | null>(null);

  const [form, setForm] = useState({
    nomorTps: '',
    namaTps: '',
    dusun: '',
    jumlahDpt: 400,
    operatorMode: 'existing' as 'existing' | 'new',
    operatorId: '',
    operatorName: '',
    operatorUsername: '',
    operatorPassword: '',
    operatorPhone: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [tpsRes, userRes] = await Promise.all([
        apiRequest<{ tps: EnrichedTps[] }>('/api/tps', { token }),
        apiRequest<{ users: UserRecord[] }>('/api/users', { token }),
      ]);
      setTpsList(tpsRes.tps);
      setOperators(userRes.users.filter((u) => u.role === 'operator_tps'));
    } catch (err) {
      onToast('error', 'Gagal Memuat TPS', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const filtered = useMemo(() => {
    return tpsList.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          t.nomorTps.toLowerCase().includes(q) ||
          t.namaTps.toLowerCase().includes(q) ||
          t.dusun.toLowerCase().includes(q) ||
          t.operatorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tpsList, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    const nextNum = String(tpsList.length + 1).padStart(2, '0');
    setEditingId(null);
    setForm({
      nomorTps: nextNum,
      namaTps: `TPS ${nextNum} — `,
      dusun: '',
      jumlahDpt: 400,
      operatorMode: 'new',
      operatorId: '',
      operatorName: '',
      operatorUsername: `op.tps${nextNum}`,
      operatorPassword: '',
      operatorPhone: '',
    });
    setModalOpen(true);
  };

  const openEdit = (t: EnrichedTps) => {
    setEditingId(t.id);
    setForm({
      nomorTps: t.nomorTps,
      namaTps: t.namaTps,
      dusun: t.dusun,
      jumlahDpt: t.jumlahDpt,
      operatorMode: 'existing',
      operatorId: t.operatorId || '',
      operatorName: t.operatorName,
      operatorUsername: t.operatorUsername,
      operatorPassword: '',
      operatorPhone: t.operatorPhone,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload =
        form.operatorMode === 'new' && !editingId
          ? {
              nomorTps: form.nomorTps,
              namaTps: form.namaTps,
              dusun: form.dusun,
              jumlahDpt: form.jumlahDpt,
              operatorName: form.operatorName,
              operatorUsername: form.operatorUsername,
              operatorPassword: form.operatorPassword,
              operatorPhone: form.operatorPhone,
            }
          : {
              nomorTps: form.nomorTps,
              namaTps: form.namaTps,
              dusun: form.dusun,
              jumlahDpt: form.jumlahDpt,
              operatorId: form.operatorId || null,
            };

      if (editingId) {
        await apiRequest(`/api/tps/${editingId}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        onToast('success', 'Data TPS Diperbarui');
      } else {
        await apiRequest('/api/tps', {
          method: 'POST',
          token,
          body: payload,
        });
        onToast('success', 'TPS Baru Ditambahkan');
      }
      setModalOpen(false);
      await loadData();
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Menyimpan TPS', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/tps/${deleteTarget.id}`, { method: 'DELETE', token });
      onToast('success', 'TPS Dihapus');
      setDeleteTarget(null);
      await loadData();
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Menghapus TPS', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Manajemen TPS & Petugas Operator</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Atur TPS, jumlah DPT, penugasan operator, dan pantau status penginputan suara.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tambah TPS
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari TPS, dusun, atau operator..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">Semua Status</option>
          <option value="belum_input">Belum Input</option>
          <option value="draft">Draft</option>
          <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
          <option value="terverifikasi">Terverifikasi</option>
          <option value="perlu_perbaikan">Perlu Perbaikan</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Memuat data TPS...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">No. TPS</th>
                  <th className="py-3 px-4">Lokasi & Dusun</th>
                  <th className="py-3 px-4 text-right">DPT</th>
                  <th className="py-3 px-4">Operator TPS</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Tidak ada TPS yang ditemukan.
                    </td>
                  </tr>
                ) : (
                  paged.map((t) => {
                    const meta = getTpsStatusMeta(t.status);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-[#0F2544]">
                          TPS {t.nomorTps}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{t.namaTps}</p>
                          <p className="text-xs text-slate-500">{t.dusun}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatNumber(t.jumlahDpt)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-800">{t.operatorName}</p>
                          <p className="text-xs font-mono text-slate-500">@{t.operatorUsername}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border ${meta.colorClass}`}
                          >
                            {t.isLocked && <Lock className="w-3 h-3" />}
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Halaman {page} dari {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Form */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Edit Data TPS' : 'Tambah TPS Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor TPS
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nomorTps}
                    onChange={(e) => setForm({ ...form, nomorTps: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jumlah DPT
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.jumlahDpt}
                    onChange={(e) => setForm({ ...form, jumlahDpt: parseInt(e.target.value || '0', 10) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama / Lokasi TPS
                </label>
                <input
                  type="text"
                  required
                  value={form.namaTps}
                  onChange={(e) => setForm({ ...form, namaTps: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Dusun / Wilayah
                </label>
                <input
                  type="text"
                  required
                  value={form.dusun}
                  onChange={(e) => setForm({ ...form, dusun: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {!editingId && (
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, operatorMode: 'new' })}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                      form.operatorMode === 'new'
                        ? 'bg-[#0F2544] text-white border-[#0F2544]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    Buat Akun Operator Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, operatorMode: 'existing' })}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                      form.operatorMode === 'existing'
                        ? 'bg-[#0F2544] text-white border-[#0F2544]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    Pilih Operator Ada
                  </button>
                </div>
              )}

              {form.operatorMode === 'new' && !editingId ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Petugas / Operator TPS
                    </label>
                    <input
                      type="text"
                      value={form.operatorName}
                      onChange={(e) => setForm({ ...form, operatorName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Username Operator
                      </label>
                      <input
                        type="text"
                        value={form.operatorUsername}
                        onChange={(e) => setForm({ ...form, operatorUsername: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kata Sandi Operator
                      </label>
                      <input
                        type="password"
                        value={form.operatorPassword}
                        onChange={(e) => setForm({ ...form, operatorPassword: e.target.value })}
                        placeholder="Min. 6 karakter"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Petugas Operator TPS
                  </label>
                  <select
                    value={form.operatorId}
                    onChange={(e) => setForm({ ...form, operatorId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Belum Ditugaskan --</option>
                    {operators.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.fullName} (@{op.username})
                      </option>
                    ))}
                  </select>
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
                  {saving ? 'Menyimpan...' : 'Simpan TPS'}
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
        title="Hapus Data TPS?"
        message={`Menghapus TPS ${deleteTarget?.nomorTps} juga menghapus hasil suara terkait TPS tersebut. Lanjutkan?`}
        confirmLabel="Ya, Hapus TPS"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
