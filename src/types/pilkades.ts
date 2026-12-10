export type RoleId = 'super_admin' | 'admin_panitia' | 'operator_tps' | 'publik';

export interface RoleDefinition {
  id: RoleId;
  name: string;
  description: string;
}

export type DatasetMode = 'demo' | 'live';

export type TpsStatus =
  | 'belum_input'
  | 'draft'
  | 'menunggu_verifikasi'
  | 'terverifikasi'
  | 'perlu_perbaikan';

export type VoteResultStatus =
  | 'draft'
  | 'menunggu_verifikasi'
  | 'terverifikasi'
  | 'perlu_perbaikan'
  | 'ditolak';

export interface UserRecord {
  id: string;
  username: string;
  fullName: string;
  role: RoleId;
  assignedTpsId: string | null;
  isActive: boolean;
  email?: string;
  phone?: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
}

export interface DesaIdentity {
  id: string;
  namaDesa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  kodeDesa: string;
  logoUrl: string;
}

export interface PilkadesConfig {
  id: string;
  tahun: number;
  tanggalPemilihan: string;
  periode: string;
  namaKetuaPanitia: string;
  informasiPelaksanaan: string;
  bannerUrl: string;
  status: 'persiapan' | 'berlangsung' | 'selesai';
}

export interface Candidate {
  id: string;
  nomorUrut: number;
  namaCalon: string;
  fotoUrl: string;
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  visi: string;
  misi: string;
  status: 'aktif' | 'nonaktif';
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TpsRecord {
  id: string;
  nomorTps: string;
  namaTps: string;
  dusun: string;
  jumlahDpt: number;
  operatorId: string | null;
  status: TpsStatus;
  isLocked: boolean;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OperatorProfile {
  id: string;
  userId: string;
  tpsId: string | null;
  namaPetugas: string;
  noHp: string;
  assignedAt: string;
  isDemo: boolean;
}

export interface VoterStatistic {
  id: string;
  tpsId: string;
  dptLakiLaki: number;
  dptPerempuan: number;
  totalDpt: number;
  pemilihHadir: number;
  suratSuaraTidakDigunakan: number;
  isDemo: boolean;
}

export interface VoteResultDetail {
  id: string;
  voteResultId: string;
  tpsId: string;
  candidateId: string;
  nomorUrut: number;
  jumlahSuara: number;
  isDemo: boolean;
}

export interface VoteResult {
  id: string;
  tpsId: string;
  operatorUserId: string;
  jumlahDpt: number;
  pemilihHadir: number;
  suaraSah: number;
  suaraTidakSah: number;
  suratSuaraTidakDigunakan: number;
  catatanPetugas: string;
  buktiFotoUrl: string;
  status: VoteResultStatus;
  isLocked: boolean;
  rejectionReason: string;
  submittedByUserId: string;
  verifiedByUserId: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  isDemo: boolean;
  updatedAt: string;
  details: VoteResultDetail[];
}

export interface VerificationLog {
  id: string;
  voteResultId: string;
  tpsId: string;
  action: 'submit' | 'approve' | 'reject' | 'request_revision' | 'unlock' | 'lock' | 'edit';
  actorUserId: string;
  actorName: string;
  actorRole: RoleId;
  reason: string;
  previousSnapshot?: string;
  newSnapshot?: string;
  isDemo: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  username: string;
  role: RoleId;
  action: string;
  module: string;
  detail: string;
  isDemo: boolean;
  createdAt: string;
}

export interface AppSettings {
  id: string;
  appTitle: string;
  subtitle: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  isQuickCountPublished: boolean;
  activeDatasetMode: DatasetMode;
  updatedAt: string;
}

export interface CandidateVoteAggregate {
  candidateId: string;
  nomorUrut: number;
  namaCalon: string;
  fotoUrl: string;
  status: 'aktif' | 'nonaktif';
  totalVotes: number;
  percentage: number;
  rank: number;
}

export interface QuickCountSummary {
  datasetMode: DatasetMode;
  isPublished: boolean;
  desa: DesaIdentity;
  pilkades: PilkadesConfig;
  appSettings: AppSettings;
  totalDpt: number;
  totalTps: number;
  verifiedTpsCount: number;
  pendingTpsCount: number;
  progressPercentage: number;
  totalCandidates: number;
  totalSuaraMasuk: number;
  totalSuaraSah: number;
  totalSuaraTidakSah: number;
  totalPemilihHadir: number;
  participationPercentage: number;
  candidateRankings: CandidateVoteAggregate[];
  tpsList: Array<{
    id: string;
    nomorTps: string;
    namaTps: string;
    dusun: string;
    jumlahDpt: number;
    status: TpsStatus;
    isLocked: boolean;
    pemilihHadir: number;
    suaraSah: number;
    suaraTidakSah: number;
    updatedAt: string;
    operatorName?: string;
    operatorUsername?: string;
  }>;
  lastUpdatedAt: string;
}

export interface AuthSession {
  token: string;
  user: UserRecord;
  datasetMode: DatasetMode;
}
