import { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2, Upload, X } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { apiRequest, uploadImageFile } from '../lib/api';
import { safeImageUrl } from '../lib/formatters';
import type { Candidate } from '../types/pilkades';

const EMPTY_FORM = {
  nomorUrut: 1,
  namaCalon: '',
  fotoUrl: '/src/assets/images/candidate_portrait_1_1796859093154.jpg',
  tempatLahir: '',
  tanggalLahir: '',
  alamat: '',
  visi: '',
  misi: '',
  status: 'aktif' as 'aktif' | 'nonaktif',
};

export function CandidatesPage({
  token,
  onToast,
  onDataChanged,
}: {
  token: string;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onDataChanged: () => void;
}) {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Candidate | null>(null);

  const loadCandidates = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ candidates: Candidate[] }>('/api/candidates', { token });
      setCandidates(res.candidates);
    } catch (err) {
      onToast('error', 'Gagal Memuat Calon', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCandidates();
  }, [token]);

  const openCreate = () => {
    const nextNo = candidates.length > 0 ? Math.max(...candidates.map((c) => c.nomorUrut)) + 1 : 1;
    setEditingId(null);
    setForm({ ...EMPTY_FORM, nomorUrut: nextNo });
    setModalOpen(true);
  };

  const openEdit = (c: Candidate) => {
    setEditingId(c.id);
    setForm({
      nomorUrut: c.nomorUrut,
      namaCalon: c.namaCalon,
      fotoUrl: c.fotoUrl,
      tempatLahir: c.tempatLahir,
      tanggalLahir: c.tanggalLahir,
      alamat: c.alamat,
      visi: c.visi,
      misi: c.misi,
      status: c.status,
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file, token);
      setForm((prev) => ({ ...prev, fotoUrl: url }));
      onToast('success', 'Foto Calon Diunggah');
    } catch (err) {
      onToast('error', 'Gagal Unggah Foto', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/api/candidates/${editingId}`, {
          method: 'PUT',
          token,
          body: form,
        });
        onToast('success', 'Calon Diperbarui');
      } else {
        await apiRequest('/api/candidates', {
          method: 'POST',
          token,
          body: form,
        });
        onToast('success', 'Calon Ditambahkan');
      }
      setModalOpen(false);
      await loadCandidates();
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Menyimpan Calon', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/candidates/${deleteTarget.id}`, {
        method: 'DELETE',
        token,
      });
      onToast('success', 'Calon Dihapus');
      setDeleteTarget(null);
      await loadCandidates();
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Menghapus Calon', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Manajemen Calon Kepala Desa</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola nomor urut, profil, foto resmi, visi dan misi calon peserta Pilkades 2027.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tambah Calon
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Memuat daftar calon...</div>
      ) : candidates.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">Belum ada calon kepala desa yang terdaftar.</p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2544] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Daftarkan Calon Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {candidates.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-square bg-slate-100 relative overflow-hidden">
                <img
                  src={safeImageUrl(c.fotoUrl)}
                  alt={c.namaCalon}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 bg-[#0F2544] text-white font-mono font-bold text-sm px-3 py-1 rounded-lg shadow">
                  No. 0{c.nomorUrut}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">{c.namaCalon}</h3>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded border shrink-0 ${
                      c.status === 'aktif'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {c.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>

                {(c.tempatLahir || c.alamat) && (
                  <p className="text-xs text-slate-500 mt-1">
                    {c.tempatLahir ? `${c.tempatLahir}` : ''}
                    {c.tempatLahir && c.alamat ? ' · ' : ''}
                    {c.alamat}
                  </p>
                )}

                {c.visi && (
                  <p className="text-xs text-slate-700 mt-3 line-clamp-3 leading-relaxed">
                    <strong className="text-slate-900">Visi:</strong> {c.visi}
                  </p>
                )}

                <div className="mt-auto pt-4 flex items-center justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(c)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Edit Data Calon' : 'Tambah Calon Kepala Desa'}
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Urut
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    required
                    value={form.nomorUrut}
                    onChange={(e) => setForm({ ...form, nomorUrut: parseInt(e.target.value || '1', 10) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap & Gelar
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaCalon}
                    onChange={(e) => setForm({ ...form, namaCalon: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                <img
                  src={safeImageUrl(form.fotoUrl)}
                  alt="Preview"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Mengunggah...' : 'Unggah Foto Calon'}
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  <input
                    type="text"
                    value={form.fotoUrl}
                    onChange={(e) => setForm({ ...form, fotoUrl: e.target.value })}
                    placeholder="Atau URL foto calon"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tempat Lahir (Opsional)
                  </label>
                  <input
                    type="text"
                    value={form.tempatLahir}
                    onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Lahir (Opsional)
                  </label>
                  <input
                    type="date"
                    value={form.tanggalLahir}
                    onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alamat (Opsional)
                </label>
                <input
                  type="text"
                  value={form.alamat}
                  onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Visi (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={form.visi}
                  onChange={(e) => setForm({ ...form, visi: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Misi (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={form.misi}
                  onChange={(e) => setForm({ ...form, misi: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Calon
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'aktif' | 'nonaktif' })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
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
        title="Hapus Calon Kepala Desa?"
        message={`Anda yakin ingin menghapus Calon No. 0${deleteTarget?.nomorUrut} (${deleteTarget?.namaCalon})?`}
        confirmLabel="Ya, Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
