import type { RoleId, TpsStatus } from '../types/pilkades';

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(n));
}

export function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function getRoleLabel(role: RoleId): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin_panitia':
      return 'Admin Panitia';
    case 'operator_tps':
      return 'Operator TPS';
    case 'publik':
      return 'Publik';
  }
}

export function getTpsStatusMeta(status: TpsStatus): {
  label: string;
  colorClass: string;
} {
  switch (status) {
    case 'terverifikasi':
      return {
        label: 'Terverifikasi',
        colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      };
    case 'menunggu_verifikasi':
      return {
        label: 'Menunggu Verifikasi',
        colorClass: 'text-amber-700 bg-amber-50 border-amber-200',
      };
    case 'perlu_perbaikan':
      return {
        label: 'Perlu Perbaikan',
        colorClass: 'text-red-700 bg-red-50 border-red-200',
      };
    case 'draft':
      return {
        label: 'Draft',
        colorClass: 'text-sky-700 bg-sky-50 border-sky-200',
      };
    default:
      return {
        label: 'Belum Input',
        colorClass: 'text-slate-600 bg-slate-100 border-slate-200',
      };
  }
}

export function safeImageUrl(url: string | undefined | null, fallback = '/src/assets/images/pilkades_emblem_1796859090588.jpg'): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}
