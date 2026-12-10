import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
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
import {
  formatDateId,
  formatDateTimeId,
  formatNumber,
  getTpsStatusMeta,
  safeImageUrl,
} from '../lib/formatters';
import type { QuickCountSummary, UserRecord } from '../types/pilkades';

const BAR_COLORS = ['#0F2544', '#C81E1E', '#1D4ED8', '#475569'];

export function DashboardPage({
  summary,
  user,
  onRefresh,
  onGoToInput,
  onGoToVerify,
}: {
  summary: QuickCountSummary | null;
  user: UserRecord;
  onRefresh: () => void;
  onGoToInput: () => void;
  onGoToVerify: () => void;
}) {
  if (!summary) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Memuat ringkasan dashboard...
      </div>
    );
  }

  const candidateChartData = summary.candidateRankings.map((c) => ({
    name: `No. 0${c.nomorUrut}`,
    namaCalon: c.namaCalon,
    suara: c.totalVotes,
  }));

  const tpsProgressChartData = summary.tpsList.map((t) => ({
    name: `TPS ${t.nomorTps}`,
    dpt: t.jumlahDpt,
    hadir: t.pemilihHadir,
    sah: t.suaraSah,
  }));

  const waitingVerificationCount = summary.tpsList.filter(
    (t) => t.status === 'menunggu_verifikasi',
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Identity Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{summary.desa.namaDesa}</span>
            <span aria-hidden="true">·</span>
            <span>Kec. {summary.desa.kecamatan}</span>
            <span aria-hidden="true">·</span>
            <span>Kab. {summary.desa.kabupaten}</span>
            <span aria-hidden="true">·</span>
            <span>Periode {summary.pilkades.periode}</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            Pemilihan Kepala Desa Tahun {summary.pilkades.tahun}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Tanggal Pemungutan Suara: {formatDateId(summary.pilkades.tanggalPemilihan)} · Ketua Panitia:{' '}
            {summary.pilkades.namaKetuaPanitia}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[11px] text-slate-500 flex items-center justify-end gap-1">
              <Clock className="w-3.5 h-3.5" /> Pembaruan Terakhir
            </span>
            <p className="text-xs font-mono font-semibold text-slate-800 tabular-nums">
              {formatDateTimeId(summary.lastUpdatedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Role-Specific Action Alerts */}
      {user.role === 'operator_tps' && (
        <div className="bg-[#0F2544] text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-300 font-medium">Tugas Operator TPS Anda</p>
            <h3 className="text-base font-bold mt-0.5">
              {summary.tpsList.find((t) => t.id === user.assignedTpsId)?.namaTps ||
                'Belum ditugaskan ke TPS'}
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Input hasil penghitungan suara dan unggah foto Formulir C-Hasil dari TPS Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToInput}
            className="px-4 py-2.5 rounded-lg bg-[#C81E1E] hover:bg-red-700 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            Buka Form Input Suara
          </button>
        </div>
      )}

      {(user.role === 'super_admin' || user.role === 'admin_panitia') &&
        waitingVerificationCount > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
              <p className="text-sm text-amber-900">
                Ada <strong>{waitingVerificationCount} TPS</strong> menunggu verifikasi panitia sebelum masuk ke hasil quick count resmi.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToVerify}
              className="px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Verifikasi Sekarang
            </button>
          </div>
        )}

      {/* 8 Key KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total DPT</span>
            <Users className="w-4 h-4 text-[#0F2544]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatNumber(summary.totalDpt)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Daftar Pemilih Tetap</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Progres TPS Terverifikasi</span>
            <MapPin className="w-4 h-4 text-[#C81E1E]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {summary.verifiedTpsCount} / {summary.totalTps}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.progressPercentage}% TPS telah diverifikasi
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Calon Kepala Desa</span>
            <Award className="w-4 h-4 text-[#0F2544]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {summary.totalCandidates}
          </p>
          <p className="text-xs text-slate-500 mt-1">Peserta pemilihan aktif</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Suara Masuk</span>
            <Vote className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatNumber(summary.totalSuaraMasuk)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Pemilih hadir: {formatNumber(summary.totalPemilihHadir)} ({summary.participationPercentage}%)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Total Suara Sah</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-2">
            {formatNumber(summary.totalSuaraSah)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Dari TPS terverifikasi</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Total Suara Tidak Sah</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-2">
            {formatNumber(summary.totalSuaraTidakSah)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Surat suara rusak / tidak sah</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Pemilih Menggunakan Hak Suara</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatNumber(summary.totalPemilihHadir)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Partisipasi {summary.participationPercentage}%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">TPS Belum Terverifikasi</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-2">
            {summary.pendingTpsCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Draft / Menunggu / Belum Input</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-bold text-slate-900">
            Grafik Perolehan Suara Calon
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Akumulasi suara sah dari TPS berstatus Terverifikasi
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={candidateChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(v) => [`${formatNumber(Number(v))} suara`, 'Suara Sah']}
                  labelFormatter={(_l, p) => p?.[0]?.payload?.namaCalon || ''}
                />
                <Bar dataKey="suara" radius={[6, 6, 0, 0]}>
                  {candidateChartData.map((c, idx) => (
                    <Cell key={c.name} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-bold text-slate-900">
            Progres Penginputan Suara per TPS
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Perbandingan jumlah DPT dengan pemilih hadir per TPS
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tpsProgressChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => formatNumber(Number(v))} />
                <Bar dataKey="dpt" name="Total DPT" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="hadir" name="Pemilih Hadir" fill="#0F2544" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Candidate Ranking & TPS Status Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-bold text-slate-900 mb-4">
            Ranking Sementara Calon
          </h3>
          <div className="space-y-3">
            {summary.candidateRankings.map((c) => (
              <div
                key={c.candidateId}
                className="flex items-center gap-3 p-3 rounded-lg border border-slate-200"
              >
                <span className="w-7 text-center font-mono font-bold text-sm text-[#0F2544]">
                  #{c.rank}
                </span>
                <img
                  src={safeImageUrl(c.fotoUrl)}
                  alt={c.namaCalon}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{c.namaCalon}</p>
                  <p className="text-xs text-slate-500">Nomor Urut 0{c.nomorUrut}</p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <p className="text-sm font-bold text-slate-900">{formatNumber(c.totalVotes)}</p>
                  <p className="text-xs text-[#C81E1E] font-semibold">{c.percentage}%</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-bold text-slate-900 mb-4">
            Ringkasan Status Seluruh TPS
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2.5 px-2">TPS</th>
                  <th className="py-2.5 px-2">Dusun</th>
                  <th className="py-2.5 px-2 text-right">DPT</th>
                  <th className="py-2.5 px-2 text-right">Suara Sah</th>
                  <th className="py-2.5 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.tpsList.map((t) => {
                  const meta = getTpsStatusMeta(t.status);
                  return (
                    <tr key={t.id}>
                      <td className="py-2.5 px-2 font-semibold text-slate-900">
                        TPS {t.nomorTps}
                      </td>
                      <td className="py-2.5 px-2 text-slate-600">{t.dusun}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {formatNumber(t.jumlahDpt)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {t.suaraSah > 0 ? formatNumber(t.suaraSah) : '-'}
                      </td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border ${meta.colorClass}`}
                        >
                          {t.status === 'terverifikasi' && <CheckCircle2 className="w-3 h-3" />}
                          {meta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
