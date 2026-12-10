import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLog,
  AppSettings,
  Candidate,
  CandidateVoteAggregate,
  DatasetMode,
  DesaIdentity,
  OperatorProfile,
  PilkadesConfig,
  QuickCountSummary,
  RoleDefinition,
  RoleId,
  TpsRecord,
  UserRecord,
  VerificationLog,
  VoteResult,
  VoteResultDetail,
  VoterStatistic,
} from '../src/types/pilkades.ts';

export interface StoredUser extends UserRecord {
  passwordHash: string;
}

export interface DatabaseState {
  roles: RoleDefinition[];
  users: StoredUser[];
  desa: DesaIdentity;
  pilkades: PilkadesConfig;
  appSettings: AppSettings;
  candidates: Candidate[];
  tps: TpsRecord[];
  operators: OperatorProfile[];
  voterStatistics: VoterStatistic[];
  voteResults: VoteResult[];
  verificationLogs: VerificationLog[];
  activityLogs: ActivityLog[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'pilkades_db.json');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');

export function ensureDataDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function stripPassword(user: StoredUser): UserRecord {
  const { passwordHash: _omit, ...safe } = user;
  return safe;
}

export function createDemoSeedData(): Omit<
  DatabaseState,
  'roles' | 'desa' | 'pilkades' | 'appSettings'
> {
  const now = new Date().toISOString();
  const demoUsers: StoredUser[] = [
    {
      id: 'demo_user_superadmin',
      username: 'demo.superadmin',
      fullName: 'H. Bambang Sutrisno (DEMO)',
      role: 'super_admin',
      assignedTpsId: null,
      isActive: true,
      email: 'superadmin.demo@desa-sukamaju.id',
      phone: '081200000001',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    },
    {
      id: 'demo_user_panitia',
      username: 'demo.panitia',
      fullName: 'Siti Aminah, S.Sos (DEMO)',
      role: 'admin_panitia',
      assignedTpsId: null,
      isActive: true,
      email: 'panitia.demo@desa-sukamaju.id',
      phone: '081200000002',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    },
    {
      id: 'demo_user_op1',
      username: 'demo.tps01',
      fullName: 'Rudi Hartono (Operator TPS 01 DEMO)',
      role: 'operator_tps',
      assignedTpsId: 'demo_tps_01',
      isActive: true,
      phone: '081200000101',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    },
    {
      id: 'demo_user_op2',
      username: 'demo.tps02',
      fullName: 'Dewi Lestari (Operator TPS 02 DEMO)',
      role: 'operator_tps',
      assignedTpsId: 'demo_tps_02',
      isActive: true,
      phone: '081200000102',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    },
    {
      id: 'demo_user_op3',
      username: 'demo.tps03',
      fullName: 'Agus Setiawan (Operator TPS 03 DEMO)',
      role: 'operator_tps',
      assignedTpsId: 'demo_tps_03',
      isActive: true,
      phone: '081200000103',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    },
    {
      id: 'demo_user_op4',
      username: 'demo.tps04',
      fullName: 'Nurul Hidayah (Operator TPS 04 DEMO)',
      role: 'operator_tps',
      assignedTpsId: 'demo_tps_04',
      isActive: true,
      phone: '081200000104',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    },
    {
      id: 'demo_user_op5',
      username: 'demo.tps05',
      fullName: 'Fajar Nugroho (Operator TPS 05 DEMO)',
      role: 'operator_tps',
      assignedTpsId: 'demo_tps_05',
      isActive: true,
      phone: '081200000105',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    },
    {
      id: 'demo_user_op6',
      username: 'demo.tps06',
      fullName: 'Indra Kurniawan (Operator TPS 06 DEMO)',
      role: 'operator_tps',
      assignedTpsId: 'demo_tps_06',
      isActive: true,
      phone: '081200000106',
      isDemo: true,
      passwordHash: '',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    },
  ];

  const candidates: Candidate[] = [
    {
      id: 'demo_cand_01',
      nomorUrut: 1,
      namaCalon: 'H. Ahmad Fauzi, S.E.',
      fotoUrl: '/src/assets/images/candidate_portrait_1_1796859093154.jpg',
      tempatLahir: 'Bogor',
      tanggalLahir: '1981-04-12',
      alamat: 'Dusun Krajan RT 02 / RW 01, Desa Sukamaju',
      visi: 'Mewujudkan Desa Sukamaju yang transparan, berdaya saing ekonomi kerakyatan, dan berbasis pelayanan digital.',
      misi: '1. Digitalisasi administrasi kependudukan desa.\n2. Penguatan BUMDes dan UMKM pertanian terpadu.\n3. Perbaikan jalan poros dusun dan irigasi desa.',
      status: 'aktif',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_cand_02',
      nomorUrut: 2,
      namaCalon: 'Hj. Ratna Puspitasari, S.Pd.',
      fotoUrl: '/src/assets/images/candidate_portrait_2_1796859092597.jpg',
      tempatLahir: 'Bandung',
      tanggalLahir: '1985-08-23',
      alamat: 'Dusun Mekarsari RT 04 / RW 02, Desa Sukamaju',
      visi: 'Desa Sukamaju Sejahtera, Sehat, dan Inklusif melalui Pemberdayaan Keluarga dan Pemuda.',
      misi: '1. Beasiswa pendidikan desa dan penguatan Posyandu.\n2. Pelatihan kewirausahaan pemuda dan ibu rumah tangga.\n3. Tata kelola anggaran desa yang terbuka.',
      status: 'aktif',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_cand_03',
      nomorUrut: 3,
      namaCalon: 'Drs. Hendra Wijaya',
      fotoUrl: '/src/assets/images/candidate_portrait_3_1796859092269.jpg',
      tempatLahir: 'Cirebon',
      tanggalLahir: '1973-11-05',
      alamat: 'Dusun Harapan RT 01 / RW 03, Desa Sukamaju',
      visi: 'Menjaga kerukunan warga, memajukan infrastruktur pertanian, dan memperkuat keamanan lingkungan desa.',
      misi: '1. Pembangunan lumbung pangan dan pasar tani desa.\n2. Peningkatan insentif kader RT/RW dan Linmas.\n3. Pengadaan sarana air bersih merata di seluruh dusun.',
      status: 'aktif',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const tps: TpsRecord[] = [
    {
      id: 'demo_tps_01',
      nomorTps: '01',
      namaTps: 'TPS 01 — Balai Dusun Krajan',
      dusun: 'Dusun Krajan',
      jumlahDpt: 520,
      operatorId: 'demo_user_op1',
      status: 'terverifikasi',
      isLocked: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_tps_02',
      nomorTps: '02',
      namaTps: 'TPS 02 — SDN Sukamaju 01',
      dusun: 'Dusun Krajan',
      jumlahDpt: 480,
      operatorId: 'demo_user_op2',
      status: 'terverifikasi',
      isLocked: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_tps_03',
      nomorTps: '03',
      namaTps: 'TPS 03 — Madrasah Mekarsari',
      dusun: 'Dusun Mekarsari',
      jumlahDpt: 510,
      operatorId: 'demo_user_op3',
      status: 'terverifikasi',
      isLocked: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_tps_04',
      nomorTps: '04',
      namaTps: 'TPS 04 — Posyandu Melati',
      dusun: 'Dusun Mekarsari',
      jumlahDpt: 495,
      operatorId: 'demo_user_op4',
      status: 'terverifikasi',
      isLocked: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_tps_05',
      nomorTps: '05',
      namaTps: 'TPS 05 — Balai Warga Harapan',
      dusun: 'Dusun Harapan',
      jumlahDpt: 505,
      operatorId: 'demo_user_op5',
      status: 'menunggu_verifikasi',
      isLocked: false,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_tps_06',
      nomorTps: '06',
      namaTps: 'TPS 06 — Lapangan Voli Harapan',
      dusun: 'Dusun Harapan',
      jumlahDpt: 490,
      operatorId: 'demo_user_op6',
      status: 'belum_input',
      isLocked: false,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const operators: OperatorProfile[] = tps.map((t, idx) => ({
    id: `demo_op_prof_${idx + 1}`,
    userId: t.operatorId || '',
    tpsId: t.id,
    namaPetugas: demoUsers.find((u) => u.id === t.operatorId)?.fullName || 'Petugas TPS',
    noHp: `08120000010${idx + 1}`,
    assignedAt: now,
    isDemo: true,
  }));

  const makeDetails = (
    tpsId: string,
    c1: number,
    c2: number,
    c3: number,
  ): VoteResultDetail[] => [
    {
      id: `${tpsId}_d1`,
      voteResultId: tpsId,
      tpsId,
      candidateId: 'demo_cand_01',
      nomorUrut: 1,
      jumlahSuara: c1,
      isDemo: true,
    },
    {
      id: `${tpsId}_d2`,
      voteResultId: tpsId,
      tpsId,
      candidateId: 'demo_cand_02',
      nomorUrut: 2,
      jumlahSuara: c2,
      isDemo: true,
    },
    {
      id: `${tpsId}_d3`,
      voteResultId: tpsId,
      tpsId,
      candidateId: 'demo_cand_03',
      nomorUrut: 3,
      jumlahSuara: c3,
      isDemo: true,
    },
  ];

  const voteResults: VoteResult[] = [
    {
      id: 'demo_tps_01',
      tpsId: 'demo_tps_01',
      operatorUserId: 'demo_user_op1',
      jumlahDpt: 520,
      pemilihHadir: 446,
      suaraSah: 432,
      suaraTidakSah: 14,
      suratSuaraTidakDigunakan: 74,
      catatanPetugas: 'Penghitungan selesai pukul 14:15 WIB disaksikan saksi seluruh calon.',
      buktiFotoUrl: '/src/assets/images/c1_form_sample_1796859094548.jpg',
      status: 'terverifikasi',
      isLocked: true,
      rejectionReason: '',
      submittedByUserId: 'demo_user_op1',
      verifiedByUserId: 'demo_user_panitia',
      submittedAt: now,
      verifiedAt: now,
      isDemo: true,
      updatedAt: now,
      details: makeDetails('demo_tps_01', 184, 152, 96),
    },
    {
      id: 'demo_tps_02',
      tpsId: 'demo_tps_02',
      operatorUserId: 'demo_user_op2',
      jumlahDpt: 480,
      pemilihHadir: 412,
      suaraSah: 400,
      suaraTidakSah: 12,
      suratSuaraTidakDigunakan: 68,
      catatanPetugas: 'Proses berjalan tertib dan lancar.',
      buktiFotoUrl: '/src/assets/images/c1_form_sample_1796859094548.jpg',
      status: 'terverifikasi',
      isLocked: true,
      rejectionReason: '',
      submittedByUserId: 'demo_user_op2',
      verifiedByUserId: 'demo_user_panitia',
      submittedAt: now,
      verifiedAt: now,
      isDemo: true,
      updatedAt: now,
      details: makeDetails('demo_tps_02', 142, 168, 90),
    },
    {
      id: 'demo_tps_03',
      tpsId: 'demo_tps_03',
      operatorUserId: 'demo_user_op3',
      jumlahDpt: 510,
      pemilihHadir: 438,
      suaraSah: 425,
      suaraTidakSah: 13,
      suratSuaraTidakDigunakan: 72,
      catatanPetugas: 'Rekapitulasi ditandatangani Ketua KPPS & saksi.',
      buktiFotoUrl: '/src/assets/images/c1_form_sample_1796859094548.jpg',
      status: 'terverifikasi',
      isLocked: true,
      rejectionReason: '',
      submittedByUserId: 'demo_user_op3',
      verifiedByUserId: 'demo_user_panitia',
      submittedAt: now,
      verifiedAt: now,
      isDemo: true,
      updatedAt: now,
      details: makeDetails('demo_tps_03', 135, 192, 98),
    },
    {
      id: 'demo_tps_04',
      tpsId: 'demo_tps_04',
      operatorUserId: 'demo_user_op4',
      jumlahDpt: 495,
      pemilihHadir: 421,
      suaraSah: 410,
      suaraTidakSah: 11,
      suratSuaraTidakDigunakan: 74,
      catatanPetugas: 'Seluruh surat suara sesuai daftar hadir.',
      buktiFotoUrl: '/src/assets/images/c1_form_sample_1796859094548.jpg',
      status: 'terverifikasi',
      isLocked: true,
      rejectionReason: '',
      submittedByUserId: 'demo_user_op4',
      verifiedByUserId: 'demo_user_panitia',
      submittedAt: now,
      verifiedAt: now,
      isDemo: true,
      updatedAt: now,
      details: makeDetails('demo_tps_04', 158, 144, 108),
    },
    {
      id: 'demo_tps_05',
      tpsId: 'demo_tps_05',
      operatorUserId: 'demo_user_op5',
      jumlahDpt: 505,
      pemilihHadir: 440,
      suaraSah: 428,
      suaraTidakSah: 12,
      suratSuaraTidakDigunakan: 65,
      catatanPetugas: 'Mohon verifikasi panitia desa (Form C-Hasil terlampir).',
      buktiFotoUrl: '/src/assets/images/c1_form_sample_1796859094548.jpg',
      status: 'menunggu_verifikasi',
      isLocked: false,
      rejectionReason: '',
      submittedByUserId: 'demo_user_op5',
      verifiedByUserId: null,
      submittedAt: now,
      verifiedAt: null,
      isDemo: true,
      updatedAt: now,
      details: makeDetails('demo_tps_05', 165, 159, 104),
    },
  ];

  const voterStatistics: VoterStatistic[] = tps.map((t) => {
    const vr = voteResults.find((r) => r.tpsId === t.id);
    const male = Math.floor(t.jumlahDpt * 0.49);
    return {
      id: `vstat_${t.id}`,
      tpsId: t.id,
      dptLakiLaki: male,
      dptPerempuan: t.jumlahDpt - male,
      totalDpt: t.jumlahDpt,
      pemilihHadir: vr ? vr.pemilihHadir : 0,
      suratSuaraTidakDigunakan: vr ? vr.suratSuaraTidakDigunakan : t.jumlahDpt,
      isDemo: true,
    };
  });

  const verificationLogs: VerificationLog[] = [
    {
      id: 'demo_vlog_1',
      voteResultId: 'demo_tps_01',
      tpsId: 'demo_tps_01',
      action: 'approve',
      actorUserId: 'demo_user_panitia',
      actorName: 'Siti Aminah, S.Sos (DEMO)',
      actorRole: 'admin_panitia',
      reason: 'Data sesuai dengan Formulir C-Hasil TPS 01.',
      isDemo: true,
      createdAt: now,
    },
    {
      id: 'demo_vlog_2',
      voteResultId: 'demo_tps_02',
      tpsId: 'demo_tps_02',
      action: 'approve',
      actorUserId: 'demo_user_panitia',
      actorName: 'Siti Aminah, S.Sos (DEMO)',
      actorRole: 'admin_panitia',
      reason: 'Formulir C-Hasil jelas dan sah.',
      isDemo: true,
      createdAt: now,
    },
    {
      id: 'demo_vlog_3',
      voteResultId: 'demo_tps_05',
      tpsId: 'demo_tps_05',
      action: 'submit',
      actorUserId: 'demo_user_op5',
      actorName: 'Fajar Nugroho (Operator TPS 05 DEMO)',
      actorRole: 'operator_tps',
      reason: 'Pengiriman hasil TPS 05 untuk verifikasi panitia.',
      isDemo: true,
      createdAt: now,
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: 'demo_alog_1',
      userId: 'demo_user_panitia',
      username: 'demo.panitia',
      role: 'admin_panitia',
      action: 'VERIFY_TPS',
      module: 'Verifikasi',
      detail: 'Menyetujui dan mengunci hasil TPS 01 s.d. TPS 04 (Data DEMO)',
      isDemo: true,
      createdAt: now,
    },
  ];

  return {
    users: demoUsers,
    candidates,
    tps,
    operators,
    voterStatistics,
    voteResults,
    verificationLogs,
    activityLogs,
  };
}

function createInitialDb(): DatabaseState {
  const now = new Date().toISOString();
  const demo = createDemoSeedData();

  return {
    roles: [
      { id: 'super_admin', name: 'Super Admin', description: 'Kendali penuh sistem, pengguna, backup, dan konfigurasi.' },
      { id: 'admin_panitia', name: 'Admin Panitia', description: 'Pengelolaan identitas desa, calon, TPS, verifikasi hasil, dan laporan.' },
      { id: 'operator_tps', name: 'Operator TPS', description: 'Penginputan hasil suara dan unggah formulir C-Hasil TPS yang ditugaskan.' },
      { id: 'publik', name: 'Publik', description: 'Akses baca-saja dashboard quick count publik.' },
    ],
    desa: {
      id: 'desa_main',
      namaDesa: 'Desa Sukamaju',
      kecamatan: 'Sukaraja',
      kabupaten: 'Bogor',
      provinsi: 'Jawa Barat',
      kodeDesa: '32.01.04.2001',
      logoUrl: '/src/assets/images/pilkades_emblem_1796859090588.jpg',
    },
    pilkades: {
      id: 'pilkades_2027',
      tahun: 2027,
      tanggalPemilihan: '2027-06-16',
      periode: '2027 – 2033',
      namaKetuaPanitia: 'H. Bambang Sutrisno, S.IP.',
      informasiPelaksanaan:
        'Pemilihan Kepala Desa Serentak Tahun 2027 Desa Sukamaju dilaksanakan secara langsung, umum, bebas, rahasia, jujur, dan adil mulai pukul 07.00 s.d. 13.00 WIB.',
      bannerUrl: '/src/assets/images/pilkades_hero_banner_1796859091170.jpg',
      status: 'berlangsung',
    },
    appSettings: {
      id: 'app_main',
      appTitle: 'QUICK COUNT PILKADES 2027',
      subtitle: 'Sistem Informasi Penghitungan Cepat Pemilihan Kepala Desa',
      logoUrl: '/src/assets/images/pilkades_emblem_1796859090588.jpg',
      primaryColor: '#0F2544',
      accentColor: '#C81E1E',
      isQuickCountPublished: true,
      activeDatasetMode: 'demo',
      updatedAt: now,
    },
    ...demo,
  };
}

let dbCache: DatabaseState | null = null;

export function loadDb(): DatabaseState {
  if (dbCache) return dbCache;
  ensureDataDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      dbCache = JSON.parse(raw) as DatabaseState;
      return dbCache;
    } catch {
      dbCache = createInitialDb();
      saveDb(dbCache);
      return dbCache;
    }
  }
  dbCache = createInitialDb();
  saveDb(dbCache);
  return dbCache;
}

export function saveDb(nextState: DatabaseState): void {
  ensureDataDirs();
  dbCache = nextState;
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(nextState, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

export function recordActivity(
  db: DatabaseState,
  user: Pick<UserRecord, 'id' | 'username' | 'role'>,
  action: string,
  module: string,
  detail: string,
  isDemo: boolean,
): void {
  const entry: ActivityLog = {
    id: `alog_${crypto.randomUUID()}`,
    userId: user.id,
    username: user.username,
    role: user.role,
    action,
    module,
    detail,
    isDemo,
    createdAt: new Date().toISOString(),
  };
  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > 500) {
    db.activityLogs = db.activityLogs.slice(0, 500);
  }
}

export function computeQuickCountSummary(
  db: DatabaseState,
  mode: DatasetMode,
  includeInternalOperatorInfo = false,
): QuickCountSummary {
  const isDemo = mode === 'demo';
  const candidates = db.candidates
    .filter((c) => c.isDemo === isDemo && c.status === 'aktif')
    .sort((a, b) => a.nomorUrut - b.nomorUrut);
  const tpsItems = db.tps
    .filter((t) => t.isDemo === isDemo)
    .sort((a, b) => a.nomorTps.localeCompare(b.nomorTps, undefined, { numeric: true }));
  const results = db.voteResults.filter((r) => r.isDemo === isDemo);

  const verifiedResults = results.filter((r) => r.status === 'terverifikasi');
  const verifiedResultByTps = new Map<string, VoteResult>();
  for (const r of verifiedResults) {
    verifiedResultByTps.set(r.tpsId, r);
  }

  const allResultByTps = new Map<string, VoteResult>();
  for (const r of results) {
    allResultByTps.set(r.tpsId, r);
  }

  const totalDpt = tpsItems.reduce((sum, t) => sum + t.jumlahDpt, 0);
  const totalTps = tpsItems.length;
  const verifiedTpsCount = tpsItems.filter((t) => t.status === 'terverifikasi').length;
  const pendingTpsCount = totalTps - verifiedTpsCount;
  const progressPercentage = totalTps > 0 ? Number(((verifiedTpsCount / totalTps) * 100).toFixed(1)) : 0;

  let totalSuaraSah = 0;
  let totalSuaraTidakSah = 0;
  let totalPemilihHadir = 0;
  let verifiedDptTotal = 0;

  const candidateVoteMap = new Map<string, number>();
  for (const c of candidates) {
    candidateVoteMap.set(c.id, 0);
  }

  for (const vr of verifiedResults) {
    totalSuaraSah += vr.suaraSah;
    totalSuaraTidakSah += vr.suaraTidakSah;
    totalPemilihHadir += vr.pemilihHadir;
    verifiedDptTotal += vr.jumlahDpt;
    for (const d of vr.details) {
      candidateVoteMap.set(d.candidateId, (candidateVoteMap.get(d.candidateId) || 0) + d.jumlahSuara);
    }
  }

  const totalSuaraMasuk = totalSuaraSah + totalSuaraTidakSah;
  const participationPercentage =
    verifiedDptTotal > 0 ? Number(((totalPemilihHadir / verifiedDptTotal) * 100).toFixed(1)) : 0;

  const rankingsRaw: CandidateVoteAggregate[] = candidates.map((c) => {
    const totalVotes = candidateVoteMap.get(c.id) || 0;
    const percentage = totalSuaraSah > 0 ? Number(((totalVotes / totalSuaraSah) * 100).toFixed(2)) : 0;
    return {
      candidateId: c.id,
      nomorUrut: c.nomorUrut,
      namaCalon: c.namaCalon,
      fotoUrl: c.fotoUrl,
      status: c.status,
      totalVotes,
      percentage,
      rank: 0,
    };
  });

  const sortedForRank = [...rankingsRaw].sort((a, b) => b.totalVotes - a.totalVotes || a.nomorUrut - b.nomorUrut);
  sortedForRank.forEach((item, index) => {
    item.rank = index + 1;
  });

  const tpsList = tpsItems.map((t) => {
    const vr = includeInternalOperatorInfo ? allResultByTps.get(t.id) : verifiedResultByTps.get(t.id);
    const opUser = includeInternalOperatorInfo ? db.users.find((u) => u.id === t.operatorId) : undefined;
    return {
      id: t.id,
      nomorTps: t.nomorTps,
      namaTps: t.namaTps,
      dusun: t.dusun,
      jumlahDpt: t.jumlahDpt,
      status: t.status,
      isLocked: t.isLocked,
      pemilihHadir: vr ? vr.pemilihHadir : 0,
      suaraSah: vr ? vr.suaraSah : 0,
      suaraTidakSah: vr ? vr.suaraTidakSah : 0,
      updatedAt: vr ? vr.updatedAt : t.updatedAt,
      ...(includeInternalOperatorInfo && opUser
        ? { operatorName: opUser.fullName, operatorUsername: opUser.username }
        : {}),
    };
  });

  const timestamps = [
    db.appSettings.updatedAt,
    ...verifiedResults.map((v) => v.verifiedAt || v.updatedAt),
  ].filter(Boolean);
  const lastUpdatedAt = timestamps.sort().reverse()[0] || new Date().toISOString();

  return {
    datasetMode: mode,
    isPublished: db.appSettings.isQuickCountPublished,
    desa: db.desa,
    pilkades: db.pilkades,
    appSettings: db.appSettings,
    totalDpt,
    totalTps,
    verifiedTpsCount,
    pendingTpsCount,
    progressPercentage,
    totalCandidates: candidates.length,
    totalSuaraMasuk,
    totalSuaraSah,
    totalSuaraTidakSah,
    totalPemilihHadir,
    participationPercentage,
    candidateRankings: sortedForRank,
    tpsList,
    lastUpdatedAt,
  };
}
