import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Lock,
  LogIn,
  RefreshCw,
  Search,
  Users,
  Vote,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import {
  formatDateId,
  formatDateTimeId,
  formatNumber,
  getTpsStatusMeta,
  safeImageUrl,
} from '../lib/formatters';
import { subscribePublicSnapshot } from '../firebase';
import type { QuickCountSummary } from '../types/pilkades';

const CANDIDATE_COLORS = ['#0F2544', '#C81E1E', '#1E40AF', '#475569', '#B91C1C'];

export function PublicQuickCountPage({
  onOpenLogin,
}: {
  onOpenLogin: () => void;
}) {
  const [summary, setSummary] = useState<QuickCountSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tpsFilter, setTpsFilter] = useState<'all' | 'masuk' | 'belum'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchPublicSummary = async () => {
    try {
      const data = await apiRequest<QuickCountSummary>('/api/public/quick-count');
      setSummary(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat hasil quick count.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPublicSummary();
    const evtSource = new EventSource('/api/events');
    evtSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === 'sync') {
          fetchPublicSummary();
        }
      } catch {
        // ignore ping
      }
    };
    return () => {
      evtSource.close();
    };
  }, []);

  useEffect(() => {
    const mode = summary?.datasetMode || 'demo';
    const unsub = subscribePublicSnapshot(mode, () => {
      fetchPublicSummary();
    });
    return () => unsub();
  }, [summary?.datasetMode]);

  const filteredTps = useMemo(() => {
    if (!summary) return [];
    return summary.tpsList.filter((t) => {
      const isVerified = t.status === 'terverifikasi';
      if (tpsFilter === 'masuk' && !isVerified) return false;
      if (tpsFilter === 'belum' && isVerified) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          t.nomorTps.toLowerCase().includes(q) ||
          t.namaTps.toLowerCase().includes(q) ||
          t.dusun.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [summary, tpsFilter, searchQuery]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 gap-3">
        <div className="w-8 h-8 border-2 border-[#0F2544] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-600 font-medium">Memuat data Quick Count Pilkades 2027...</p>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md w-full text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Gagal Memuat Portal Publik</h2>
          <p className="text-sm text-slate-600">{error || 'Data belum tersedia.'}</p>
          <button
            type="button"
            onClick={fetchPublicSummary}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2544] text-white text-sm font-medium"
          >
            <RefreshCw className="w-4 h-4" />
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  const chartData = summary.candidateRankings.map((c) => ({
    name: `No. ${c.nomorUrut}`,
    fullName: c.namaCalon,
    suara: c.totalVotes,
    persentase: c.percentage,
  }));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src={safeImageUrl(summary.desa.logoUrl)}
              alt="Logo Pilkades 2027"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded object-contain border border-slate-200 bg-white"
            />
            <span className="font-bold text-base sm:text-lg tracking-tight text-[#0F2544]">
              QUICK COUNT PILKADES 2027
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#ringkasan" className="hover:text-[#0F2544] transition-colors whitespace-nowrap shrink-0">
              Ringkasan
            </a>
            <a href="#perolehan" className="hover:text-[#0F2544] transition-colors whitespace-nowrap shrink-0">
              Perolehan Suara
            </a>
            <a href="#progres-tps" className="hover:text-[#0F2544] transition-colors whitespace-nowrap shrink-0">
              Daftar TPS
            </a>
          </nav>

          <button
            type="button"
            onClick={onOpenLogin}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            Masuk Petugas
          </button>
        </div>
      </header>

      {/* Hero Header */}
      <section id="top" className="relative bg-[#0F2544] text-white overflow-hidden border-b border-slate-200">
        <img
          src={safeImageUrl(summary.pilkades.bannerUrl, '/src/assets/images/pilkades_hero_banner_1796859091170.jpg')}
          alt={`Balai ${summary.desa.namaDesa}`}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F2544]/95 via-[#0F2544]/85 to-[#0F2544]/70" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200 font-medium">
                <span>{summary.desa.namaDesa}</span>
                <span aria-hidden="true">·</span>
                <span>Kec. {summary.desa.kecamatan}</span>
                <span aria-hidden="true">·</span>
                <span>Kab. {summary.desa.kabupaten}</span>
                <span aria-hidden="true">·</span>
                <span>{summary.desa.provinsi}</span>
                {summary.datasetMode === 'demo' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-300">DATA SIMULASI DEMO</span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
                QUICK COUNT PILKADES {summary.pilkades.tahun}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                Pemilihan Kepala Desa {summary.desa.namaDesa} Periode {summary.pilkades.periode} · Pelaksanaan{' '}
                {formatDateId(summary.pilkades.tanggalPemilihan)}
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-xl px-4 py-3 text-sm shrink-0">
              <div className="flex items-center gap-2 text-slate-200 text-xs">
                <Clock className="w-3.5 h-3.5" />
                <span>Pembaruan Terakhir</span>
              </div>
              <p className="font-mono font-semibold text-white mt-0.5 tabular-nums">
                {formatDateTimeId(summary.lastUpdatedAt)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Mandatory Legal Disclaimer */}
      <div className="bg-[#C81E1E] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-center gap-2.5 text-center">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <p className="text-xs sm:text-sm font-semibold tracking-wide">
            HASIL QUICK COUNT INI MERUPAKAN HASIL PENGHITUNGAN CEPAT DAN BUKAN HASIL RESMI PENETAPAN PEMILIHAN KEPALA DESA.
          </p>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {!summary.isPublished ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto space-y-3">
            <Lock className="w-10 h-10 text-slate-400 mx-auto" />
            <h2 className="text-xl font-bold text-slate-900">
              Publikasi Quick Count Belum Dibuka
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Panitia Pilkades {summary.desa.namaDesa} belum mengaktifkan tayangan publik hasil penghitungan cepat. Silakan periksa kembali secara berkala.
            </p>
          </div>
        ) : (
          <>
            {/* KPI Summary Row */}
            <section id="ringkasan" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Progres TPS Masuk</span>
                  <CheckCircle2 className="w-4 h-4 text-[#0F2544]" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {summary.verifiedTpsCount} / {summary.totalTps} TPS
                </p>
                <div className="mt-2.5 w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-[#C81E1E] h-full transition-all duration-300"
                    style={{ width: `${Math.min(100, summary.progressPercentage)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {summary.progressPercentage}% TPS terverifikasi
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Total Suara Masuk</span>
                  <Vote className="w-4 h-4 text-[#C81E1E]" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {formatNumber(summary.totalSuaraMasuk)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  Dari total {formatNumber(summary.totalDpt)} DPT terdaftar
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Total Suara Sah</span>
                  <BarChart3 className="w-4 h-4 text-emerald-700" />
                </div>
                <p className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                  {formatNumber(summary.totalSuaraSah)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {summary.totalSuaraMasuk > 0
                    ? `${((summary.totalSuaraSah / summary.totalSuaraMasuk) * 100).toFixed(1)}% dari suara masuk`
                    : 'Menunggu hasil terverifikasi'}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>Suara Tidak Sah</span>
                  <Users className="w-4 h-4 text-slate-500" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-800 font-mono tabular-nums">
                  {formatNumber(summary.totalSuaraTidakSah)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  Partisipasi hadir: {summary.participationPercentage}%
                </p>
              </div>
            </section>

            {/* Candidate Ranking & Bar Chart */}
            <section id="perolehan" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Ranking Sementara Perolehan Suara
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Dihitung otomatis khusus dari data TPS yang telah terverifikasi panitia
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchPublicSummary}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Segarkan
                  </button>
                </div>

                {summary.candidateRankings.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center py-12 text-sm text-slate-500">
                    Belum ada calon kepala desa yang terdaftar.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {summary.candidateRankings.map((cand, idx) => {
                      const barColor = CANDIDATE_COLORS[idx % CANDIDATE_COLORS.length];
                      return (
                        <div
                          key={cand.candidateId}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center gap-4"
                        >
                          <div className="text-center w-9 shrink-0">
                            <span className="text-[11px] font-medium text-slate-500 block">
                              Peringkat
                            </span>
                            <span className="text-lg font-extrabold text-[#0F2544] font-mono tabular-nums">
                              #{cand.rank}
                            </span>
                          </div>
                          <img
                            src={safeImageUrl(cand.fotoUrl, '/src/assets/images/candidate_portrait_1_1796859093154.jpg')}
                            alt={cand.namaCalon}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-xs font-semibold text-[#C81E1E] mr-2">
                                  No. Urut 0{cand.nomorUrut}
                                </span>
                                <h3 className="text-base font-bold text-slate-900 truncate inline">
                                  {cand.namaCalon}
                                </h3>
                              </div>
                              <div className="text-right font-mono tabular-nums shrink-0">
                                <span className="text-base font-bold text-slate-900">
                                  {formatNumber(cand.totalVotes)} suara
                                </span>
                                <span className="text-xs font-semibold text-[#0F2544] ml-2">
                                  ({cand.percentage}%)
                                </span>
                              </div>
                            </div>
                            <div className="mt-2.5 w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.min(100, cand.percentage)}%`,
                                  backgroundColor: barColor,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
                <h2 className="text-lg font-bold text-slate-900">
                  Grafik Batang Perolehan Suara
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  Perbandingan suara sah masing-masing calon kepala desa
                </p>
                <div className="flex-1 min-h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#334155' }} />
                      <Tooltip
                        formatter={(value) => [`${formatNumber(Number(value))} suara`, 'Perolehan']}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullName || ''}
                      />
                      <Bar dataKey="suara" radius={[6, 6, 0, 0]}>
                        {chartData.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={CANDIDATE_COLORS[idx % CANDIDATE_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            {/* TPS Progress Table */}
            <section id="progres-tps" className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Daftar TPS Masuk dan Belum Masuk
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Status real-time penerimaan suara per TPS di {summary.desa.namaDesa}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari TPS atau dusun..."
                      className="pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {[
                      { key: 'all', label: 'Semua' },
                      { key: 'masuk', label: 'Sudah Masuk' },
                      { key: 'belum', label: 'Belum Masuk' },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setTpsFilter(tab.key as 'all' | 'masuk' | 'belum')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          tpsFilter === tab.key
                            ? 'bg-white text-[#0F2544] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                      <th className="py-3 px-3">TPS</th>
                      <th className="py-3 px-3">Lokasi & Dusun</th>
                      <th className="py-3 px-3 text-right">DPT</th>
                      <th className="py-3 px-3 text-right">Pemilih Hadir</th>
                      <th className="py-3 px-3 text-right">Suara Sah</th>
                      <th className="py-3 px-3 text-right">Tidak Sah</th>
                      <th className="py-3 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTps.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          Tidak ada TPS yang sesuai dengan filter pencarian.
                        </td>
                      </tr>
                    ) : (
                      filteredTps.map((t) => {
                        const isVerified = t.status === 'terverifikasi';
                        const statusMeta = isVerified
                          ? getTpsStatusMeta('terverifikasi')
                          : { label: 'Belum Masuk', colorClass: 'text-slate-600 bg-slate-100 border-slate-200' };
                        return (
                          <tr key={t.id} className="hover:bg-slate-50/80">
                            <td className="py-3 px-3 font-mono font-semibold text-[#0F2544]">
                              TPS {t.nomorTps}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-slate-900">{t.namaTps}</p>
                              <p className="text-xs text-slate-500">{t.dusun}</p>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {formatNumber(t.jumlahDpt)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {isVerified ? formatNumber(t.pemilihHadir) : '-'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                              {isVerified ? formatNumber(t.suaraSah) : '-'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                              {isVerified ? formatNumber(t.suaraTidakSah) : '-'}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border ${statusMeta.colorClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>
            Panitia Pemilihan Kepala Desa {summary.desa.namaDesa} · Ketua Panitia:{' '}
            {summary.pilkades.namaKetuaPanitia}
          </p>
          <p>QUICK COUNT PILKADES {summary.pilkades.tahun}</p>
        </div>
      </footer>
    </div>
  );
}
