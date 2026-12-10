import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  History,
  Lock,
  RotateCcw,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatDateTimeId,
  formatNumber,
  getTpsStatusMeta,
  safeImageUrl,
} from '../lib/formatters';
import type {
  Candidate,
  TpsRecord,
  VerificationLog,
  VoteResult,
} from '../types/pilkades';

interface EnrichedTps extends TpsRecord {
  operatorName?: string;
}

export function VerificationPage({
  token,
  onToast,
  onDataChanged,
}: {
  token: string;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onDataChanged: () => void;
}) {
  const [tpsList, setTpsList] = useState<EnrichedTps[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [voteResults, setVoteResults] = useState<VoteResult[]>([]);
  const [logs, setLogs] = useState<VerificationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedTpsId, setSelectedTpsId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tpsRes, candRes, vrRes, logRes] = await Promise.all([
        apiRequest<{ tps: EnrichedTps[] }>('/api/tps', { token }),
        apiRequest<{ candidates: Candidate[] }>('/api/candidates', { token }),
        apiRequest<{ voteResults: VoteResult[] }>('/api/vote-results', { token }),
        apiRequest<{ logs: VerificationLog[] }>('/api/verifications/logs', { token }),
      ]);
      setTpsList(tpsRes.tps);
      setCandidates(candRes.candidates);
      setVoteResults(vrRes.voteResults);
      setLogs(logRes.logs);
    } catch (err) {
      onToast('error', 'Gagal Memuat Antrean', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [token]);

  const filteredTps = useMemo(() => {
    return tpsList.filter((t) =>
      statusFilter === 'all' ? true : t.status === statusFilter,
    );
  }, [tpsList, statusFilter]);

  const selectedTps = tpsList.find((t) => t.id === selectedTpsId) || null;
  const selectedVr = voteResults.find((r) => r.tpsId === selectedTpsId) || null;

  const handleAction = async (
    action: 'approve' | 'reject' | 'request_revision' | 'unlock',
  ) => {
    if (!selectedTps) return;
    if ((action === 'reject' || action === 'request_revision' || action === 'unlock') && !reason.trim()) {
      onToast('error', 'Alasan Wajib Diisi', 'Tuliskan alasan atau catatan untuk petugas TPS.');
      return;
    }
    setProcessing(true);
    try {
      await apiRequest(`/api/verifications/${selectedTps.id}/action`, {
        method: 'POST',
        token,
        body: { action, reason: reason.trim() },
      });
      onToast('success', 'Verifikasi Diperbarui', `TPS ${selectedTps.nomorTps} telah diproses.`);
      setReason('');
      setSelectedTpsId(null);
      await loadAll();
      onDataChanged();
    } catch (err) {
      onToast('error', 'Gagal Memproses Verifikasi', err instanceof Error ? err.message : undefined);
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Memuat antrean verifikasi...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Antrean Verifikasi Hasil TPS</h2>
          <p className="text-xs text-slate-500">
            Periksa kesesuaian angka dengan foto Formulir C-Hasil sebelum menyetujui & mengunci TPS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'menunggu_verifikasi', label: 'Menunggu' },
            { key: 'terverifikasi', label: 'Terverifikasi' },
            { key: 'perlu_perbaikan', label: 'Perlu Perbaikan' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.key
                  ? 'bg-white text-[#0F2544] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TPS Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">TPS</th>
                <th className="py-3 px-4">Operator</th>
                <th className="py-3 px-4 text-right">DPT</th>
                <th className="py-3 px-4 text-right">Hadir</th>
                <th className="py-3 px-4 text-right">Sah</th>
                <th className="py-3 px-4 text-right">Tidak Sah</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTps.map((t) => {
                const vr = voteResults.find((r) => r.tpsId === t.id);
                const meta = getTpsStatusMeta(t.status);
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">TPS {t.nomorTps}</p>
                      <p className="text-xs text-slate-500">{t.namaTps}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{t.operatorName || '-'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatNumber(t.jumlahDpt)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {vr ? formatNumber(vr.pemilihHadir) : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {vr ? formatNumber(vr.suaraSah) : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                      {vr ? formatNumber(vr.suaraTidakSah) : '-'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border ${meta.colorClass}`}
                      >
                        {t.isLocked && <Lock className="w-3 h-3" />}
                        {meta.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={!vr}
                        onClick={() => {
                          setSelectedTpsId(t.id);
                          setReason('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Periksa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Verification History */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <History className="w-4 h-4 text-[#0F2544]" />
          <h3 className="text-base font-bold text-slate-900">
            Riwayat Perubahan & Verifikasi Data
          </h3>
        </div>
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada riwayat verifikasi.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.slice(0, 15).map((l) => {
              const tpsObj = tpsList.find((t) => t.id === l.tpsId);
              return (
                <div key={l.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-[#0F2544]">
                      TPS {tpsObj?.nomorTps || l.tpsId}
                    </span>{' '}
                    · <span className="font-semibold uppercase">{l.action}</span> oleh{' '}
                    <span className="font-medium">{l.actorName}</span>
                    {l.reason && <p className="text-slate-600 mt-0.5">Catatan: {l.reason}</p>}
                  </div>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {formatDateTimeId(l.createdAt)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inspection & Action Modal */}
      {selectedTps && selectedVr && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Verifikasi TPS {selectedTps.nomorTps} — {selectedTps.namaTps}
                </h3>
                <p className="text-xs text-slate-500">
                  Operator: {selectedTps.operatorName} · Dikirim: {formatDateTimeId(selectedVr.submittedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTpsId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Vote Breakdown */}
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-500">DPT</span>
                    <p className="text-base font-bold font-mono">{formatNumber(selectedVr.jumlahDpt)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-500">Pemilih Hadir</span>
                    <p className="text-base font-bold font-mono">{formatNumber(selectedVr.pemilihHadir)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <span className="text-emerald-700">Suara Sah</span>
                    <p className="text-base font-bold font-mono text-emerald-800">{formatNumber(selectedVr.suaraSah)}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                    <span className="text-red-700">Tidak Sah</span>
                    <p className="text-base font-bold font-mono text-red-800">{formatNumber(selectedVr.suaraTidakSah)}</p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 border-b border-slate-200">
                    Rincian Suara per Calon
                  </div>
                  <div className="divide-y divide-slate-100">
                    {selectedVr.details.map((d) => {
                      const cand = candidates.find((c) => c.id === d.candidateId);
                      return (
                        <div key={d.id} className="px-4 py-3 flex items-center justify-between text-sm">
                          <span>
                            <strong className="text-[#C81E1E] mr-2">0{d.nomorUrut}</strong>
                            {cand?.namaCalon || d.candidateId}
                          </span>
                          <span className="font-mono font-bold tabular-nums">
                            {formatNumber(d.jumlahSuara)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {selectedVr.catatanPetugas && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <span className="font-bold block mb-1">Catatan Petugas:</span>
                    {selectedVr.catatanPetugas}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Catatan / Alasan Verifikasi (Wajib jika Tolak / Minta Perbaikan / Buka Kunci)
                  </label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Tuliskan catatan pemeriksaan..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  {!selectedVr.isLocked ? (
                    <>
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => handleAction('approve')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Setujui & Kunci TPS
                      </button>
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => handleAction('request_revision')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Minta Perbaikan
                      </button>
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => handleAction('reject')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C81E1E] hover:bg-red-800 text-white text-xs font-semibold"
                      >
                        <XCircle className="w-4 h-4" />
                        Tolak Hasil
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleAction('unlock')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-xs font-semibold"
                    >
                      <Unlock className="w-4 h-4" />
                      Buka Kunci untuk Perbaikan
                    </button>
                  )}
                </div>
              </div>

              {/* Right: Evidence Photo */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">Foto Bukti Formulir C-Hasil</p>
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-100 min-h-[340px] flex items-center justify-center">
                  {selectedVr.buktiFotoUrl ? (
                    <img
                      src={safeImageUrl(selectedVr.buktiFotoUrl)}
                      alt="Bukti Formulir C-Hasil"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[520px] object-contain"
                    />
                  ) : (
                    <p className="text-xs text-slate-500">Tidak ada foto terlampir.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
