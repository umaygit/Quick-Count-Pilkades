import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Lock,
  Save,
  Send,
  Upload,
} from 'lucide-react';
import { apiRequest, uploadImageFile } from '../lib/api';
import { formatNumber, getTpsStatusMeta, safeImageUrl } from '../lib/formatters';
import type {
  Candidate,
  TpsRecord,
  UserRecord,
  VoteResult,
} from '../types/pilkades';

interface EnrichedTps extends TpsRecord {
  operatorName?: string;
}

export function VoteInputPage({
  token,
  user,
  onToast,
  onDataChanged,
}: {
  token: string;
  user: UserRecord;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onDataChanged: () => void;
}) {
  const [tpsList, setTpsList] = useState<EnrichedTps[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [voteResults, setVoteResults] = useState<VoteResult[]>([]);
  const [selectedTpsId, setSelectedTpsId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Form state
  const [pemilihHadir, setPemilihHadir] = useState<number>(0);
  const [suaraSah, setSuaraSah] = useState<number>(0);
  const [suaraTidakSah, setSuaraTidakSah] = useState<number>(0);
  const [suratSuaraTidakDigunakan, setSuratSuaraTidakDigunakan] = useState<number>(0);
  const [catatanPetugas, setCatatanPetugas] = useState<string>('');
  const [buktiFotoUrl, setBuktiFotoUrl] = useState<string>('');
  const [candidateVotes, setCandidateVotes] = useState<Record<string, number>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [tpsRes, candRes, vrRes] = await Promise.all([
        apiRequest<{ tps: EnrichedTps[] }>('/api/tps', { token }),
        apiRequest<{ candidates: Candidate[] }>('/api/candidates', { token }),
        apiRequest<{ voteResults: VoteResult[] }>('/api/vote-results', { token }),
      ]);
      setTpsList(tpsRes.tps);
      const activeCands = candRes.candidates.filter((c) => c.status === 'aktif');
      setCandidates(activeCands);
      setVoteResults(vrRes.voteResults);

      const defaultTpsId =
        user.role === 'operator_tps' && user.assignedTpsId
          ? user.assignedTpsId
          : selectedTpsId || tpsRes.tps[0]?.id || '';
      setSelectedTpsId(defaultTpsId);
    } catch (err) {
      onToast('error', 'Gagal Memuat Data', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const currentTps = useMemo(
    () => tpsList.find((t) => t.id === selectedTpsId) || null,
    [tpsList, selectedTpsId],
  );
  const currentResult = useMemo(
    () => voteResults.find((r) => r.tpsId === selectedTpsId) || null,
    [voteResults, selectedTpsId],
  );

  useEffect(() => {
    if (!currentTps) return;
    const initVotes: Record<string, number> = {};
    for (const c of candidates) {
      const found = currentResult?.details.find((d) => d.candidateId === c.id);
      initVotes[c.id] = found ? found.jumlahSuara : 0;
    }
    setCandidateVotes(initVotes);
    setPemilihHadir(currentResult?.pemilihHadir ?? 0);
    setSuaraSah(currentResult?.suaraSah ?? 0);
    setSuaraTidakSah(currentResult?.suaraTidakSah ?? 0);
    setSuratSuaraTidakDigunakan(
      currentResult?.suratSuaraTidakDigunakan ?? currentTps.jumlahDpt,
    );
    setCatatanPetugas(currentResult?.catatanPetugas ?? '');
    setBuktiFotoUrl(currentResult?.buktiFotoUrl ?? '');
  }, [selectedTpsId, currentTps, currentResult, candidates]);

  const sumCandidateVotes = useMemo(
    () => Object.values(candidateVotes).reduce((acc, v) => acc + (Number(v) || 0), 0),
    [candidateVotes],
  );

  const isLockedForUser = Boolean(
    currentResult &&
      (currentResult.isLocked || currentResult.status === 'terverifikasi') &&
      user.role === 'operator_tps',
  );

  const validationErrors = useMemo(() => {
    const errs: string[] = [];
    if (!currentTps) return ['Pilih TPS terlebih dahulu.'];

    for (const c of candidates) {
      const v = candidateVotes[c.id] ?? 0;
      if (v < 0 || !Number.isInteger(v)) {
        errs.push(`Suara Calon No. ${c.nomorUrut} (${c.namaCalon}) tidak boleh negatif.`);
      }
    }
    if (pemilihHadir < 0 || suaraSah < 0 || suaraTidakSah < 0 || suratSuaraTidakDigunakan < 0) {
      errs.push('Semua angka jumlah suara tidak boleh negatif.');
    }
    if (pemilihHadir > currentTps.jumlahDpt) {
      errs.push(
        `Jumlah pemilih hadir (${pemilihHadir}) melebihi total DPT (${currentTps.jumlahDpt}).`,
      );
    }
    if (sumCandidateVotes !== suaraSah) {
      errs.push(
        `Total suara seluruh calon (${sumCandidateVotes}) harus sama dengan jumlah suara sah (${suaraSah}).`,
      );
    }
    if (suaraSah + suaraTidakSah !== pemilihHadir) {
      errs.push(
        `Jumlah suara sah + tidak sah (${suaraSah + suaraTidakSah}) harus sama dengan pemilih hadir (${pemilihHadir}).`,
      );
    }
    if (sumCandidateVotes + suaraTidakSah !== suaraSah + suaraTidakSah) {
      errs.push('Total suara calon + suara tidak sah tidak seimbang.');
    }
    return errs;
  }, [
    currentTps,
    candidates,
    candidateVotes,
    pemilihHadir,
    suaraSah,
    suaraTidakSah,
    suratSuaraTidakDigunakan,
    sumCandidateVotes,
  ]);

  const handleAutoSyncTotals = () => {
    const totalSah = sumCandidateVotes;
    const totalHadir = totalSah + suaraTidakSah;
    setSuaraSah(totalSah);
    setPemilihHadir(totalHadir);
    if (currentTps) {
      setSuratSuaraTidakDigunakan(Math.max(0, currentTps.jumlahDpt - totalHadir));
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file, token);
      setBuktiFotoUrl(url);
      onToast('success', 'Foto C-Hasil Diunggah', 'Bukti formulir siap dikirim.');
    } catch (err) {
      onToast('error', 'Gagal Unggah Foto', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (action: 'draft' | 'submit') => {
    if (!currentTps) return;
    if (validationErrors.length > 0) {
      onToast('error', 'Validasi Gagal', validationErrors[0]);
      return;
    }
    if (action === 'submit' && !buktiFotoUrl) {
      onToast(
        'error',
        'Bukti Formulir Wajib Diunggah',
        'Unggah foto Formulir C-Hasil sebelum mengirim ke panitia.',
      );
      return;
    }

    setSaving(true);
    try {
      await apiRequest(`/api/vote-results/${currentTps.id}`, {
        method: 'POST',
        token,
        body: {
          action,
          pemilihHadir,
          suaraSah,
          suaraTidakSah,
          suratSuaraTidakDigunakan,
          catatanPetugas,
          buktiFotoUrl,
          details: candidates.map((c) => ({
            candidateId: c.id,
            jumlahSuara: candidateVotes[c.id] ?? 0,
          })),
        },
      });
      onToast(
        'success',
        action === 'submit' ? 'Hasil TPS Berhasil Dikirim' : 'Draft Tersimpan',
        action === 'submit'
          ? 'Data masuk ke antrean verifikasi Admin Panitia.'
          : 'Anda masih dapat menyunting sebelum mengirim.',
      );
      await loadData();
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Menyimpan Hasil', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Memuat formulir TPS...</div>;
  }

  if (tpsList.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto">
        <AlertCircle className="w-10 h-10 text-amber-600 mx-auto mb-3" />
        <h3 className="text-lg font-bold text-slate-900">Belum Ada TPS Ditugaskan</h3>
        <p className="text-sm text-slate-600 mt-1">
          Hubungi Admin Panitia untuk mendaftarkan atau menugaskan Anda ke TPS tertentu.
        </p>
      </div>
    );
  }

  const statusMeta = currentTps ? getTpsStatusMeta(currentTps.status) : null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* TPS Selector & Status Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1">
          <label className="block text-xs font-semibold text-slate-500 mb-1">
            TPS Penugasan
          </label>
          {user.role === 'operator_tps' ? (
            <p className="text-base font-bold text-slate-900">
              {currentTps?.namaTps} ({currentTps?.dusun})
            </p>
          ) : (
            <select
              value={selectedTpsId}
              onChange={(e) => setSelectedTpsId(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20"
            >
              {tpsList.map((t) => (
                <option key={t.id} value={t.id}>
                  TPS {t.nomorTps} — {t.namaTps}
                </option>
              ))}
            </select>
          )}
        </div>

        {currentTps && statusMeta && (
          <div className="flex items-center gap-4 shrink-0">
            <div>
              <span className="text-xs text-slate-500 block">Jumlah DPT</span>
              <span className="text-base font-bold font-mono tabular-nums text-[#0F2544]">
                {formatNumber(currentTps.jumlahDpt)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Status TPS</span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded border ${statusMeta.colorClass}`}
              >
                {statusMeta.label}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Lock / Revision Notice */}
      {isLockedForUser && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
          <Lock className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-900">
            <p className="font-bold">Hasil TPS Telah Diverifikasi & Dikunci</p>
            <p className="text-xs mt-0.5">
              Data ini sudah dihitung pada Quick Count resmi dan tidak dapat diubah oleh operator. Hubungi Panitia Desa jika diperlukan koreksi.
            </p>
          </div>
        </div>
      )}

      {currentResult?.rejectionReason && currentTps?.status === 'perlu_perbaikan' && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <div className="text-sm text-red-900">
            <p className="font-bold">Catatan Perbaikan dari Panitia</p>
            <p className="text-xs mt-0.5">{currentResult.rejectionReason}</p>
          </div>
        </div>
      )}

      {/* Candidate Votes Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              1. Perolehan Suara Calon Kepala Desa
            </h3>
            <p className="text-xs text-slate-500">
              Masukkan jumlah suara sah tiap calon sesuai Formulir C-Hasil.
            </p>
          </div>
          <button
            type="button"
            disabled={isLockedForUser}
            onClick={handleAutoSyncTotals}
            className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-[#0F2544] disabled:opacity-50 whitespace-nowrap"
          >
            Hitung Otomatis Suara Sah & Hadir
          </button>
        </div>

        <div className="space-y-3">
          {candidates.map((c) => (
            <div
              key={c.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/60"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={safeImageUrl(c.fotoUrl)}
                  alt={c.namaCalon}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#C81E1E]">
                    Nomor Urut 0{c.nomorUrut}
                  </span>
                  <p className="text-sm font-bold text-slate-900 truncate">{c.namaCalon}</p>
                </div>
              </div>

              <div className="sm:w-44">
                <label className="block text-[11px] font-medium text-slate-500 mb-1 sm:text-right">
                  Jumlah Suara
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={isLockedForUser}
                  value={candidateVotes[c.id] ?? 0}
                  onChange={(e) =>
                    setCandidateVotes((prev) => ({
                      ...prev,
                      [c.id]: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                    }))
                  }
                  className="w-full px-3 py-2.5 text-base font-mono font-bold text-right border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544]/25 disabled:bg-slate-100"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm">
          <span className="font-semibold text-slate-700">Total Akumulasi Suara Calon</span>
          <span className="font-mono font-bold text-lg text-[#0F2544] tabular-nums">
            {formatNumber(sumCandidateVotes)} suara
          </span>
        </div>
      </div>

      {/* Ballot & Voter Statistics Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900">
          2. Rekapitulasi Kehadiran & Surat Suara
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jumlah Pemilih Hadir (Maks DPT: {currentTps?.jumlahDpt})
            </label>
            <input
              type="number"
              min={0}
              disabled={isLockedForUser}
              value={pemilihHadir}
              onChange={(e) => setPemilihHadir(Math.max(0, parseInt(e.target.value || '0', 10) || 0))}
              className="w-full px-3.5 py-2.5 text-base font-mono font-semibold border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jumlah Suara Sah
            </label>
            <input
              type="number"
              min={0}
              disabled={isLockedForUser}
              value={suaraSah}
              onChange={(e) => setSuaraSah(Math.max(0, parseInt(e.target.value || '0', 10) || 0))}
              className="w-full px-3.5 py-2.5 text-base font-mono font-semibold border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jumlah Suara Tidak Sah
            </label>
            <input
              type="number"
              min={0}
              disabled={isLockedForUser}
              value={suaraTidakSah}
              onChange={(e) => setSuaraTidakSah(Math.max(0, parseInt(e.target.value || '0', 10) || 0))}
              className="w-full px-3.5 py-2.5 text-base font-mono font-semibold border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Surat Suara Tidak Digunakan
            </label>
            <input
              type="number"
              min={0}
              disabled={isLockedForUser}
              value={suratSuaraTidakDigunakan}
              onChange={(e) =>
                setSuratSuaraTidakDigunakan(Math.max(0, parseInt(e.target.value || '0', 10) || 0))
              }
              className="w-full px-3.5 py-2.5 text-base font-mono font-semibold border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Catatan Petugas TPS (Opsional)
          </label>
          <textarea
            rows={2}
            disabled={isLockedForUser}
            value={catatanPetugas}
            onChange={(e) => setCatatanPetugas(e.target.value)}
            placeholder="Catatan kejadian khusus atau keterangan saksi..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
          />
        </div>
      </div>

      {/* C-Hasil Photo Upload */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900">
          3. Foto Formulir C-Hasil / Dokumen Rekapitulasi TPS
        </h3>

        <div className="flex flex-col sm:flex-row items-start gap-4">
          <div className="w-full sm:w-48 h-56 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
            {buktiFotoUrl ? (
              <img
                src={safeImageUrl(buktiFotoUrl)}
                alt="Bukti Formulir C-Hasil"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center p-4 text-xs text-slate-500">
                <Camera className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                Belum ada foto bukti diunggah
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              Ambil atau unggah foto Formulir C-Hasil yang jelas dan terbaca agar Panitia Desa dapat memverifikasi angka perolehan suara.
            </p>
            {!isLockedForUser && (
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer">
                <Upload className="w-4 h-4 text-[#0F2544]" />
                {uploading ? 'Mengunggah Foto...' : 'Pilih / Ambil Foto Formulir'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Automatic Validation Panel */}
      <div
        className={`rounded-xl border p-4 ${
          validationErrors.length === 0
            ? 'bg-emerald-50 border-emerald-200'
            : 'bg-red-50 border-red-200'
        }`}
      >
        {validationErrors.length === 0 ? (
          <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Validasi Matematika Suara Seimbang — Siap Disimpan atau Dikirim.</span>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Data Belum Valid (Pengiriman Diblokir Otomatis):</span>
            </div>
            <ul className="list-disc pl-6 text-xs text-red-800 space-y-0.5">
              {validationErrors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Sticky Mobile-Friendly Action Bar */}
      {!isLockedForUser && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pb-6">
          <button
            type="button"
            disabled={saving || validationErrors.length > 0}
            onClick={() => handleSave('draft')}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Draft'}
          </button>

          <button
            type="button"
            disabled={saving || validationErrors.length > 0 || !buktiFotoUrl}
            onClick={() => handleSave('submit')}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#C81E1E] hover:bg-red-800 text-white text-sm font-semibold disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {saving ? 'Mengirim...' : 'Kirim Hasil TPS'}
          </button>
        </div>
      )}
    </div>
  );
}
