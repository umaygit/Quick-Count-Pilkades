import { useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { apiRequest } from '../lib/api';
import { formatDateId, formatDateTimeId, formatNumber, getTpsStatusMeta, safeImageUrl } from '../lib/formatters';
import type { Candidate, QuickCountSummary, VoteResult } from '../types/pilkades';

export function ReportsPage({
  token,
  summary,
  onToast,
}: {
  token: string;
  summary: QuickCountSummary | null;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}) {
  const [reportTab, setReportTab] = useState<'calon' | 'tps' | 'sah' | 'per_tps'>('calon');
  const [voteResults, setVoteResults] = useState<VoteResult[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedTpsId, setSelectedTpsId] = useState<string>('');

  useEffect(() => {
    Promise.all([
      apiRequest<{ voteResults: VoteResult[] }>('/api/vote-results', { token }),
      apiRequest<{ candidates: Candidate[] }>('/api/candidates', { token }),
    ])
      .then(([vr, cand]) => {
        setVoteResults(vr.voteResults);
        setCandidates(cand.candidates);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (summary?.tpsList.length && !selectedTpsId) {
      setSelectedTpsId(summary.tpsList[0].id);
    }
  }, [summary, selectedTpsId]);

  if (!summary) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat data laporan...</div>;
  }

  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const candRows = summary.candidateRankings.map((c) => ({
        Peringkat: c.rank,
        'Nomor Urut': `0${c.nomorUrut}`,
        'Nama Calon': c.namaCalon,
        'Total Suara Sah': c.totalVotes,
        'Persentase (%)': c.percentage,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(candRows), 'Perolehan Calon');

      const tpsRows = summary.tpsList.map((t) => ({
        'No TPS': t.nomorTps,
        'Nama TPS': t.namaTps,
        Dusun: t.dusun,
        DPT: t.jumlahDpt,
        'Pemilih Hadir': t.pemilihHadir,
        'Suara Sah': t.suaraSah,
        'Suara Tidak Sah': t.suaraTidakSah,
        Status: getTpsStatusMeta(t.status).label,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tpsRows), 'Rekapitulasi TPS');

      const summaryRows = [
        { Keterangan: 'Desa', Nilai: summary.desa.namaDesa },
        { Keterangan: 'Kecamatan / Kabupaten', Nilai: `${summary.desa.kecamatan}, ${summary.desa.kabupaten}` },
        { Keterangan: 'Total DPT', Nilai: summary.totalDpt },
        { Keterangan: 'Total TPS', Nilai: summary.totalTps },
        { Keterangan: 'TPS Terverifikasi', Nilai: summary.verifiedTpsCount },
        { Keterangan: 'Progres (%)', Nilai: summary.progressPercentage },
        { Keterangan: 'Total Suara Sah', Nilai: summary.totalSuaraSah },
        { Keterangan: 'Total Suara Tidak Sah', Nilai: summary.totalSuaraTidakSah },
        { Keterangan: 'Total Pemilih Hadir', Nilai: summary.totalPemilihHadir },
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan');

      XLSX.writeFile(
        wb,
        `Laporan_QuickCount_Pilkades_${summary.pilkades.tahun}_${summary.desa.namaDesa.replace(/\s+/g, '_')}.xlsx`,
      );
      onToast('success', 'Export Excel Berhasil');
    } catch (err) {
      onToast('error', 'Gagal Export Excel', err instanceof Error ? err.message : undefined);
    }
  };

  const handleExportPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('PANITIA PEMILIHAN KEPALA DESA TAHUN ' + summary.pilkades.tahun, 105, 16, { align: 'center' });
      doc.setFontSize(13);
      doc.text(summary.desa.namaDesa.toUpperCase(), 105, 22, { align: 'center' });
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Kecamatan ${summary.desa.kecamatan}, Kabupaten ${summary.desa.kabupaten}, Provinsi ${summary.desa.provinsi}`,
        105,
        27,
        { align: 'center' },
      );
      doc.line(14, 31, 196, 31);

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('LAPORAN REKAPITULASI QUICK COUNT PILKADES 2027', 105, 39, { align: 'center' });
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `Dicetak: ${formatDateTimeId(new Date().toISOString())} | Progres TPS Terverifikasi: ${summary.verifiedTpsCount}/${summary.totalTps} (${summary.progressPercentage}%)`,
        105,
        44,
        { align: 'center' },
      );

      autoTable(doc, {
        startY: 50,
        head: [['Peringkat', 'No. Urut', 'Nama Calon Kepala Desa', 'Perolehan Suara', 'Persentase']],
        body: summary.candidateRankings.map((c) => [
          `#${c.rank}`,
          `0${c.nomorUrut}`,
          c.namaCalon,
          formatNumber(c.totalVotes),
          `${c.percentage}%`,
        ]),
        headStyles: { fillColor: [15, 37, 68] },
      });

      const afterCandY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 95;
      autoTable(doc, {
        startY: afterCandY + 8,
        head: [['TPS', 'Dusun', 'DPT', 'Hadir', 'Suara Sah', 'Tidak Sah', 'Status']],
        body: summary.tpsList.map((t) => [
          `TPS ${t.nomorTps}`,
          t.dusun,
          formatNumber(t.jumlahDpt),
          formatNumber(t.pemilihHadir),
          formatNumber(t.suaraSah),
          formatNumber(t.suaraTidakSah),
          getTpsStatusMeta(t.status).label,
        ]),
        headStyles: { fillColor: [200, 30, 30] },
      });

      doc.save(
        `Laporan_QuickCount_Pilkades_${summary.pilkades.tahun}_${summary.desa.namaDesa.replace(/\s+/g, '_')}.pdf`,
      );
      onToast('success', 'Export PDF Berhasil');
    } catch (err) {
      onToast('error', 'Gagal Export PDF', err instanceof Error ? err.message : undefined);
    }
  };

  const selectedTps = summary.tpsList.find((t) => t.id === selectedTpsId);
  const selectedVr = voteResults.find((v) => v.tpsId === selectedTpsId);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'calon', label: 'Perolehan Calon' },
            { id: 'tps', label: 'Rekap Seluruh TPS' },
            { id: 'sah', label: 'Suara Sah & Tidak Sah' },
            { id: 'per_tps', label: 'Detail per TPS' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportTab(t.id as typeof reportTab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                reportTab === t.id ? 'bg-white text-[#0F2544] shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-[#C81E1E]" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-xs font-semibold whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Laporan
          </button>
        </div>
      </div>

      {/* Printable Report Sheet with Official Kop */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-6">
        {/* Official Kop */}
        <div className="flex items-center gap-4 border-b-2 border-[#0F2544] pb-5">
          <img
            src={safeImageUrl(summary.desa.logoUrl)}
            alt="Logo Panitia"
            referrerPolicy="no-referrer"
            className="w-16 h-16 object-contain shrink-0"
          />
          <div className="flex-1 text-center sm:text-left">
            <p className="text-xs font-bold tracking-wide text-[#C81E1E]">
              PANITIA PEMILIHAN KEPALA DESA TAHUN {summary.pilkades.tahun}
            </p>
            <h2 className="text-xl font-extrabold text-[#0F2544] uppercase">
              {summary.desa.namaDesa}
            </h2>
            <p className="text-xs text-slate-600">
              Kecamatan {summary.desa.kecamatan}, Kabupaten {summary.desa.kabupaten}, Provinsi{' '}
              {summary.desa.provinsi} · Pelaksanaan: {formatDateId(summary.pilkades.tanggalPemilihan)}
            </p>
          </div>
        </div>

        {/* Report Section */}
        {reportTab === 'calon' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Rekapitulasi Perolehan Suara Calon Kepala Desa ({summary.verifiedTpsCount} / {summary.totalTps} TPS Terverifikasi)
            </h3>
            <table className="w-full text-sm border border-slate-200">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Peringkat</th>
                  <th className="py-2.5 px-3">No. Urut</th>
                  <th className="py-2.5 px-3">Nama Calon Kepala Desa</th>
                  <th className="py-2.5 px-3 text-right">Perolehan Suara</th>
                  <th className="py-2.5 px-3 text-right">Persentase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {summary.candidateRankings.map((c) => (
                  <tr key={c.candidateId}>
                    <td className="py-2.5 px-3 font-mono font-bold">#{c.rank}</td>
                    <td className="py-2.5 px-3 font-mono">0{c.nomorUrut}</td>
                    <td className="py-2.5 px-3 font-semibold">{c.namaCalon}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                      {formatNumber(c.totalVotes)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {c.percentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'tps' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Rekapitulasi Progres Penghitungan Seluruh TPS ({summary.progressPercentage}%)
            </h3>
            <table className="w-full text-sm border border-slate-200">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">TPS</th>
                  <th className="py-2.5 px-3">Lokasi & Dusun</th>
                  <th className="py-2.5 px-3 text-right">DPT</th>
                  <th className="py-2.5 px-3 text-right">Hadir</th>
                  <th className="py-2.5 px-3 text-right">Suara Sah</th>
                  <th className="py-2.5 px-3 text-right">Tidak Sah</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {summary.tpsList.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-3 font-mono font-bold">TPS {t.nomorTps}</td>
                    <td className="py-2.5 px-3">
                      {t.namaTps} ({t.dusun})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatNumber(t.jumlahDpt)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatNumber(t.pemilihHadir)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                      {formatNumber(t.suaraSah)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatNumber(t.suaraTidakSah)}
                    </td>
                    <td className="py-2.5 px-3 text-xs">{getTpsStatusMeta(t.status).label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'sah' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Laporan Rekapitulasi Suara Sah, Tidak Sah & Partisipasi Pemilih
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 border border-slate-200 rounded-lg">
                <span className="text-xs text-slate-500">Total DPT Terdaftar</span>
                <p className="text-xl font-bold font-mono mt-1">{formatNumber(summary.totalDpt)}</p>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg">
                <span className="text-xs text-slate-500">Pemilih Menggunakan Hak Suara</span>
                <p className="text-xl font-bold font-mono mt-1">
                  {formatNumber(summary.totalPemilihHadir)} ({summary.participationPercentage}%)
                </p>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg">
                <span className="text-xs text-slate-500">Total Suara Sah</span>
                <p className="text-xl font-bold font-mono text-emerald-700 mt-1">
                  {formatNumber(summary.totalSuaraSah)}
                </p>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg">
                <span className="text-xs text-slate-500">Total Suara Tidak Sah</span>
                <p className="text-xl font-bold font-mono text-red-700 mt-1">
                  {formatNumber(summary.totalSuaraTidakSah)}
                </p>
              </div>
            </div>
          </div>
        )}

        {reportTab === 'per_tps' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <h3 className="text-base font-bold text-slate-900">Laporan Hasil Detail per TPS</h3>
              <select
                value={selectedTpsId}
                onChange={(e) => setSelectedTpsId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {summary.tpsList.map((t) => (
                  <option key={t.id} value={t.id}>
                    TPS {t.nomorTps} — {t.namaTps}
                  </option>
                ))}
              </select>
            </div>

            {selectedTps && (
              <div className="space-y-4">
                <p className="text-sm font-semibold text-slate-800">
                  {selectedTps.namaTps} · {selectedTps.dusun} · Status:{' '}
                  {getTpsStatusMeta(selectedTps.status).label}
                </p>
                {selectedVr ? (
                  <table className="w-full text-sm border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-3">No. Urut</th>
                        <th className="py-2.5 px-3">Calon Kepala Desa</th>
                        <th className="py-2.5 px-3 text-right">Jumlah Suara</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedVr.details.map((d) => {
                        const c = candidates.find((cand) => cand.id === d.candidateId);
                        return (
                          <tr key={d.id}>
                            <td className="py-2.5 px-3 font-mono">0{d.nomorUrut}</td>
                            <td className="py-2.5 px-3 font-medium">{c?.namaCalon || d.candidateId}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold">
                              {formatNumber(d.jumlahSuara)}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-slate-50 font-semibold">
                        <td colSpan={2} className="py-2.5 px-3">Total Suara Sah / Tidak Sah / Hadir</td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatNumber(selectedVr.suaraSah)} / {formatNumber(selectedVr.suaraTidakSah)} / {formatNumber(selectedVr.pemilihHadir)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-slate-500">Belum ada input hasil pada TPS ini.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Official Signature Block */}
        <div className="pt-8 border-t border-slate-200 flex justify-end text-xs text-slate-700 print-break-inside-avoid">
          <div className="text-center w-64 space-y-14">
            <div>
              <p>
                {summary.desa.namaDesa}, {formatDateId(new Date().toISOString())}
              </p>
              <p className="font-bold">Ketua Panitia Pilkades {summary.pilkades.tahun}</p>
            </div>
            <p className="font-bold underline">{summary.pilkades.namaKetuaPanitia}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
