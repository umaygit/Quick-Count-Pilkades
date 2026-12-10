import { useEffect, useState } from 'react';
import {
  Cloud,
  Download,
  History,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { apiRequest } from '../lib/api';
import { formatDateTimeId } from '../lib/formatters';
import { syncSummaryToFirestore } from '../firebase';
import type {
  ActivityLog,
  AppSettings,
  QuickCountSummary,
  UserRecord,
} from '../types/pilkades';

export function SettingsPage({
  token,
  user,
  summary,
  firebaseEmail,
  onConnectFirebase,
  onToast,
  onDataChanged,
}: {
  token: string;
  user: UserRecord;
  summary: QuickCountSummary | null;
  firebaseEmail: string | null;
  onConnectFirebase: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onDataChanged: () => void;
}) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [confirmResetDemo, setConfirmResetDemo] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, logRes] = await Promise.all([
        apiRequest<{ appSettings: AppSettings }>('/api/settings', { token }),
        apiRequest<{ logs: ActivityLog[] }>('/api/activity-logs', { token }),
      ]);
      setSettings(sRes.appSettings);
      setLogs(logRes.logs);
    } catch (err) {
      onToast('error', 'Gagal Memuat Pengaturan', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        token,
        body: settings,
      });
      onToast('success', 'Pengaturan Sistem Disimpan');
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Menyimpan Pengaturan', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleSyncFirestore = async () => {
    if (!summary) return;
    setSyncingCloud(true);
    try {
      await syncSummaryToFirestore(summary);
      onToast('success', 'Sinkronisasi Cloud Firestore Berhasil', 'Ringkasan publik disinkronkan.');
    } catch (err) {
      onToast('error', 'Gagal Sinkronisasi Firestore', err instanceof Error ? err.message : undefined);
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleBackup = async () => {
    try {
      const data = await apiRequest<Record<string, unknown>>('/api/system/backup', { token });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Backup_Pilkades2027_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('success', 'Cadangan Database Diunduh');
    } catch (err) {
      onToast('error', 'Gagal Backup', err instanceof Error ? err.message : undefined);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiRequest('/api/system/restore', {
        method: 'POST',
        token,
        body: parsed,
      });
      onToast('success', 'Restore Database Berhasil');
      onDataChanged();
      await loadData();
    } catch (err) {
      onToast('error', 'Gagal Restore Data', err instanceof Error ? err.message : undefined);
    }
  };

  const handleResetDemo = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/system/reset-demo', { method: 'POST', token });
      onToast('success', 'Data Simulasi DEMO Diatur Ulang');
      setConfirmResetDemo(false);
      onDataChanged();
      await loadData();
    } catch (err) {
      onToast('error', 'Gagal Reset Demo', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat pengaturan sistem...</div>;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Pengaturan Identitas & Publikasi</h2>
          <p className="text-xs text-slate-500">
            Atur judul sistem, warna tema, status publikasi dashboard publik, dan mode dataset.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Aplikasi</label>
            <input
              type="text"
              value={settings.appTitle}
              onChange={(e) => setSettings({ ...settings, appTitle: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subjudul</label>
            <input
              type="text"
              value={settings.subtitle}
              onChange={(e) => setSettings({ ...settings, subtitle: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Warna Primer (Navy)</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={settings.primaryColor}
                onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })}
                className="w-10 h-9 rounded border border-slate-300"
              />
              <input
                type="text"
                value={settings.primaryColor}
                onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })}
                className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Warna Aksen (Merah)</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={settings.accentColor}
                onChange={(e) => setSettings({ ...settings, accentColor: e.target.value })}
                className="w-10 h-9 rounded border border-slate-300"
              />
              <input
                type="text"
                value={settings.accentColor}
                onChange={(e) => setSettings({ ...settings, accentColor: e.target.value })}
                className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <label className="flex items-center justify-between p-4 rounded-xl border border-slate-200 cursor-pointer">
            <div>
              <p className="text-sm font-bold text-slate-900">Publikasi Quick Count Publik</p>
              <p className="text-xs text-slate-500">
                Tampilkan hasil penghitungan cepat pada halaman publik tanpa login.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.isQuickCountPublished}
              onChange={(e) => setSettings({ ...settings, isQuickCountPublished: e.target.checked })}
              className="w-5 h-5 accent-[#0F2544]"
            />
          </label>

          <div className="p-4 rounded-xl border border-slate-200">
            <label className="block text-xs font-bold text-slate-900 mb-1">
              Mode Dataset Aktif (DEMO vs Pemilihan Resmi)
            </label>
            <select
              disabled={user.role !== 'super_admin'}
              value={settings.activeDatasetMode}
              onChange={(e) =>
                setSettings({ ...settings, activeDatasetMode: e.target.value as 'demo' | 'live' })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              <option value="demo">Mode Simulasi DEMO (Pengujian)</option>
              <option value="live">Mode Pemilihan Resmi (LIVE)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-100">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-sm font-semibold"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Firebase Cloud Sync & Backup/Restore */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-[#0F2544]" />
            <h3 className="text-base font-bold text-slate-900">Firebase Cloud Firestore</h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {firebaseEmail
              ? `Terhubung sebagai ${firebaseEmail}. Klik sinkronisasi untuk mendorong ringkasan publik ke Cloud Firestore.`
              : 'Hubungkan akun Google Firebase Anda untuk mengaktifkan sinkronisasi langsung ke Cloud Firestore lintas perangkat.'}
          </p>
          {firebaseEmail ? (
            <button
              type="button"
              disabled={syncingCloud}
              onClick={handleSyncFirestore}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              <Cloud className="w-4 h-4" />
              {syncingCloud ? 'Menyinkronkan...' : 'Sinkronkan ke Cloud Firestore'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectFirebase}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-xs font-semibold"
            >
              <Cloud className="w-4 h-4" />
              Hubungkan Google Firebase Auth
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Backup, Restore & Simulasi</h3>
          <p className="text-xs text-slate-600">
            Cadangkan seluruh data pemilihan ke berkas JSON atau atur ulang data simulasi DEMO.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {user.role === 'super_admin' && (
              <>
                <button
                  type="button"
                  onClick={handleBackup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800"
                >
                  <Download className="w-4 h-4" />
                  Backup JSON
                </button>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Restore JSON
                  <input type="file" accept=".json,application/json" onChange={handleRestoreFile} className="hidden" />
                </label>
              </>
            )}
            <button
              type="button"
              onClick={() => setConfirmResetDemo(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Data DEMO
            </button>
          </div>
        </div>
      </div>

      {/* Audit Log Aktivitas */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-[#0F2544]" />
          <h3 className="text-base font-bold text-slate-900">Audit Log Aktivitas Sistem</h3>
        </div>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left font-semibold text-slate-500">
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">Pengguna</th>
                <th className="py-2.5 px-3">Modul</th>
                <th className="py-2.5 px-3">Aksi</th>
                <th className="py-2.5 px-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                    {formatDateTimeId(l.createdAt)}
                  </td>
                  <td className="py-2 px-3 font-semibold text-slate-800">
                    @{l.username}
                  </td>
                  <td className="py-2 px-3 text-slate-600">{l.module}</td>
                  <td className="py-2 px-3 font-mono text-[#0F2544]">{l.action}</td>
                  <td className="py-2 px-3 text-slate-700">{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={confirmResetDemo}
        loading={saving}
        title="Reset Data Simulasi DEMO?"
        message="Seluruh data simulasi DEMO (calon, TPS, dan suara DEMO) akan dikembalikan ke kondisi awal pengujian. Data LIVE tidak terpengaruh."
        confirmLabel="Ya, Reset DEMO"
        onCancel={() => setConfirmResetDemo(false)}
        onConfirm={handleResetDemo}
      />
    </div>
  );
}
