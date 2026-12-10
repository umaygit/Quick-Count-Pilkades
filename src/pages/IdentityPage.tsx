import { useEffect, useState } from 'react';
import { Save, Upload } from 'lucide-react';
import { apiRequest, uploadImageFile } from '../lib/api';
import { safeImageUrl } from '../lib/formatters';
import type { DesaIdentity, PilkadesConfig } from '../types/pilkades';

export function IdentityPage({
  token,
  onToast,
  onDataChanged,
}: {
  token: string;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onDataChanged: () => void;
}) {
  const [desa, setDesa] = useState<DesaIdentity | null>(null);
  const [pilkades, setPilkades] = useState<PilkadesConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ desa: DesaIdentity; pilkades: PilkadesConfig }>('/api/pilkades/identity', { token })
      .then((res) => {
        setDesa(res.desa);
        setPilkades(res.pilkades);
      })
      .catch((err) => onToast('error', 'Gagal Memuat Identitas', err.message))
      .finally(() => setLoading(false));
  }, [token]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !desa) return;
    try {
      const url = await uploadImageFile(f, token);
      setDesa({ ...desa, logoUrl: url });
      onToast('success', 'Logo Desa Diunggah');
    } catch (err) {
      onToast('error', 'Gagal Unggah Logo', err instanceof Error ? err.message : undefined);
    }
  };

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !pilkades) return;
    try {
      const url = await uploadImageFile(f, token);
      setPilkades({ ...pilkades, bannerUrl: url });
      onToast('success', 'Banner Pilkades Diunggah');
    } catch (err) {
      onToast('error', 'Gagal Unggah Banner', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!desa || !pilkades) return;
    setSaving(true);
    try {
      await apiRequest('/api/pilkades/identity', {
        method: 'PUT',
        token,
        body: { desa, pilkades },
      });
      onToast('success', 'Identitas Pilkades Tersimpan');
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Menyimpan Identitas', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  if (loading || !desa || !pilkades) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat identitas desa...</div>;
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Identitas Wilayah Desa</h2>
          <p className="text-xs text-slate-500">
            Informasi desa ini ditampilkan pada dashboard utama, portal publik, dan kop laporan resmi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Desa</label>
            <input
              type="text"
              required
              value={desa.namaDesa}
              onChange={(e) => setDesa({ ...desa, namaDesa: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kecamatan</label>
            <input
              type="text"
              required
              value={desa.kecamatan}
              onChange={(e) => setDesa({ ...desa, kecamatan: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kabupaten</label>
            <input
              type="text"
              required
              value={desa.kabupaten}
              onChange={(e) => setDesa({ ...desa, kabupaten: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Provinsi</label>
            <input
              type="text"
              required
              value={desa.provinsi}
              onChange={(e) => setDesa({ ...desa, provinsi: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pt-2">
          <img
            src={safeImageUrl(desa.logoUrl)}
            alt="Logo Desa"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-xl object-contain border border-slate-200 p-1 bg-white"
          />
          <div className="space-y-1.5 flex-1">
            <p className="text-xs font-semibold text-slate-700">Logo Desa / Panitia</p>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-50">
              <Upload className="w-3.5 h-3.5" />
              Ganti Logo Desa
              <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
            </label>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h2 className="text-base font-bold text-slate-900">Pelaksanaan Pilkades 2027</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tahun Pelaksanaan
            </label>
            <input
              type="number"
              required
              value={pilkades.tahun}
              onChange={(e) => setPilkades({ ...pilkades, tahun: parseInt(e.target.value || '2027', 10) })}
              className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Pemilihan
            </label>
            <input
              type="date"
              required
              value={pilkades.tanggalPemilihan}
              onChange={(e) => setPilkades({ ...pilkades, tanggalPemilihan: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Periode Jabatan
            </label>
            <input
              type="text"
              value={pilkades.periode}
              onChange={(e) => setPilkades({ ...pilkades, periode: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Ketua Panitia Pilkades
          </label>
          <input
            type="text"
            required
            value={pilkades.namaKetuaPanitia}
            onChange={(e) => setPilkades({ ...pilkades, namaKetuaPanitia: e.target.value })}
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Informasi Pelaksanaan Pilkades
          </label>
          <textarea
            rows={3}
            value={pilkades.informasiPelaksanaan}
            onChange={(e) => setPilkades({ ...pilkades, informasiPelaksanaan: e.target.value })}
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700">Foto / Banner Pilkades</p>
          <img
            src={safeImageUrl(pilkades.bannerUrl, '/src/assets/images/pilkades_hero_banner_1796859091170.jpg')}
            alt="Banner Pilkades"
            referrerPolicy="no-referrer"
            className="w-full h-44 object-cover rounded-xl border border-slate-200"
          />
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-50">
            <Upload className="w-3.5 h-3.5" />
            Ganti Foto Banner
            <input type="file" accept="image/*" onChange={handleUploadBanner} className="hidden" />
          </label>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-100">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-sm font-semibold disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Identitas Pilkades'}
          </button>
        </div>
      </div>
    </form>
  );
}
