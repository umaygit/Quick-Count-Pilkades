import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  computeQuickCountSummary,
  createDemoSeedData,
  ensureDataDirs,
  hashPassword,
  loadDb,
  MEDIA_DIR,
  recordActivity,
  saveDb,
  stripPassword,
  verifyPassword,
} from './server/store.ts';
import type { StoredUser } from './server/store.ts';
import type {
  Candidate,
  DatasetMode,
  RoleId,
  TpsRecord,
  VerificationLog,
  VoteResult,
  VoteResultDetail,
} from './src/types/pilkades.ts';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  userId: string;
  role: RoleId;
  isDemo: boolean;
  exp: number;
  jti: string;
}

const revokedJtis = new Set<string>();
const sseClients = new Set<Response>();

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (revokedJtis.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function broadcastSync(datasetMode: DatasetMode, reason: string): void {
  const payload = JSON.stringify({
    type: 'sync',
    datasetMode,
    reason,
    timestamp: new Date().toISOString(),
  });
  for (const res of sseClients) {
    try {
      res.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authSession?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan atau telah berakhir.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const session = verifyToken(token);
  if (!session) {
    res.status(401).json({ error: 'Token sesi tidak valid atau kedaluwarsa.' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || !user.isActive) {
    res.status(401).json({ error: 'Akun pengguna tidak aktif atau tidak ditemukan.' });
    return;
  }
  req.authUser = user;
  req.authSession = session;
  next();
}

function requireRoles(...allowed: RoleId[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !allowed.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}

function getActiveMode(req: Request, dbMode: DatasetMode): DatasetMode {
  const q = req.query.mode;
  if (q === 'demo' || q === 'live') return q;
  return dbMode;
}

function isNonNegInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 1_000_000;
}

function sanitizeShortText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer(): Promise<void> {
  ensureDataDirs();
  loadDb();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Real-time SSE endpoint
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // Auth status & bootstrap check
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDb();
    const hasLiveSuperAdmin = db.users.some((u) => !u.isDemo && u.role === 'super_admin' && u.isActive);
    res.json({
      needsLiveAdminBootstrap: !hasLiveSuperAdmin && !process.env.ADMIN_PASSCODE,
      activeDatasetMode: db.appSettings.activeDatasetMode,
      isQuickCountPublished: db.appSettings.isQuickCountPublished,
      desa: db.desa,
      pilkades: db.pilkades,
      appSettings: db.appSettings,
    });
  });

  // First-run Live Super Admin Claim
  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const db = loadDb();
    const hasLiveSuperAdmin = db.users.some((u) => !u.isDemo && u.role === 'super_admin' && u.isActive);
    if (hasLiveSuperAdmin) {
      res.status(409).json({ error: 'Akun Super Admin resmi sudah terdaftar. Silakan login.' });
      return;
    }
    const username = sanitizeShortText(req.body?.username, 40).toLowerCase();
    const fullName = sanitizeShortText(req.body?.fullName, 100);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      res.status(400).json({ error: 'Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau hubung).' });
      return;
    }
    if (!fullName) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      return;
    }
    const now = new Date().toISOString();
    const adminUser: StoredUser = {
      id: `live_sa_${crypto.randomUUID()}`,
      username,
      fullName,
      role: 'super_admin',
      assignedTpsId: null,
      isActive: true,
      passwordHash: hashPassword(password),
      isDemo: false,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    db.users.push(adminUser);
    recordActivity(db, adminUser, 'BOOTSTRAP_ADMIN', 'Autentikasi', `Aktivasi akun Super Admin resmi: ${username}`, false);
    saveDb(db);

    const token = signToken({
      userId: adminUser.id,
      role: adminUser.role,
      isDemo: false,
      exp: Date.now() + 12 * 60 * 60 * 1000,
      jti: crypto.randomUUID(),
    });
    res.status(201).json({ token, user: stripPassword(adminUser), datasetMode: db.appSettings.activeDatasetMode });
  });

  // Login with username & password
  app.post('/api/auth/login', (req, res) => {
    const db = loadDb();
    const username = sanitizeShortText(req.body?.username, 60).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }

    // Support optional ADMIN_PASSCODE env override if configured
    const envPasscode = process.env.ADMIN_PASSCODE;
    if (envPasscode && username === 'superadmin' && password === envPasscode) {
      let sa = db.users.find((u) => !u.isDemo && u.username === 'superadmin');
      const now = new Date().toISOString();
      if (!sa) {
        sa = {
          id: 'live_env_superadmin',
          username: 'superadmin',
          fullName: 'Super Admin Pilkades 2027',
          role: 'super_admin',
          assignedTpsId: null,
          isActive: true,
          passwordHash: hashPassword(envPasscode),
          isDemo: false,
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now,
        };
        db.users.push(sa);
      } else {
        sa.lastLoginAt = now;
      }
      recordActivity(db, sa, 'LOGIN', 'Autentikasi', 'Login Super Admin berhasil', false);
      saveDb(db);
      const token = signToken({
        userId: sa.id,
        role: sa.role,
        isDemo: false,
        exp: Date.now() + 12 * 60 * 60 * 1000,
        jti: crypto.randomUUID(),
      });
      res.json({ token, user: stripPassword(sa), datasetMode: db.appSettings.activeDatasetMode });
      return;
    }

    const user = db.users.find((u) => u.username.toLowerCase() === username && u.passwordHash);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Username atau kata sandi salah.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'Akun Anda dinonaktifkan. Hubungi Super Admin.' });
      return;
    }

    user.lastLoginAt = new Date().toISOString();
    recordActivity(db, user, 'LOGIN', 'Autentikasi', `Login berhasil (${user.role})`, user.isDemo);
    saveDb(db);

    const token = signToken({
      userId: user.id,
      role: user.role,
      isDemo: user.isDemo,
      exp: Date.now() + 12 * 60 * 60 * 1000,
      jti: crypto.randomUUID(),
    });
    res.json({
      token,
      user: stripPassword(user),
      datasetMode: user.isDemo ? 'demo' : db.appSettings.activeDatasetMode,
    });
  });

  // Explicit DEMO Simulation login (no hardcoded password, isolated DEMO dataset)
  app.post('/api/auth/demo-login', (req, res) => {
    const db = loadDb();
    const demoUserId = sanitizeShortText(req.body?.demoUserId, 64);
    const demoUser = db.users.find((u) => u.isDemo && u.id === demoUserId && u.isActive);
    if (!demoUser) {
      res.status(404).json({ error: 'Akun simulasi DEMO tidak ditemukan.' });
      return;
    }
    demoUser.lastLoginAt = new Date().toISOString();
    recordActivity(db, demoUser, 'LOGIN_DEMO', 'Autentikasi', `Masuk mode simulasi DEMO sebagai ${demoUser.role}`, true);
    saveDb(db);

    const token = signToken({
      userId: demoUser.id,
      role: demoUser.role,
      isDemo: true,
      exp: Date.now() + 12 * 60 * 60 * 1000,
      jti: crypto.randomUUID(),
    });
    res.json({
      token,
      user: stripPassword(demoUser),
      datasetMode: 'demo' as DatasetMode,
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    if (req.authSession) {
      revokedJtis.add(req.authSession.jti);
    }
    if (req.authUser) {
      recordActivity(db, req.authUser, 'LOGOUT', 'Autentikasi', 'Logout dari sistem', req.authUser.isDemo);
      saveDb(db);
    }
    res.json({ success: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    res.json({
      user: stripPassword(user),
      datasetMode: user.isDemo ? 'demo' : db.appSettings.activeDatasetMode,
    });
  });

  // Public Quick Count API (No Auth, Strictly Sanitized, Verified Only)
  app.get('/api/public/quick-count', (req, res) => {
    const db = loadDb();
    const mode = getActiveMode(req, db.appSettings.activeDatasetMode);
    const summary = computeQuickCountSummary(db, mode, false);
    if (!db.appSettings.isQuickCountPublished) {
      res.json({
        ...summary,
        candidateRankings: [],
        tpsList: [],
        totalSuaraMasuk: 0,
        totalSuaraSah: 0,
        totalSuaraTidakSah: 0,
        totalPemilihHadir: 0,
      });
      return;
    }
    res.json(summary);
  });

  // Media upload & serving (strict confinement)
  app.post('/api/media', requireAuth, (req: AuthedRequest, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Format gambar tidak valid. Gunakan JPEG, PNG, atau WebP.' });
      return;
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran gambar maksimal 2 MB.' });
      return;
    }
    ensureDataDirs();
    const filename = `img_${crypto.randomUUID()}.${ext}`;
    const resolved = path.resolve(MEDIA_DIR, filename);
    if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
      res.status(400).json({ error: 'Path berkas tidak valid.' });
      return;
    }
    fs.writeFileSync(resolved, buf);
    res.status(201).json({ url: `/api/media/${filename}` });
  });

  app.get('/api/media/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_\-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Nama berkas tidak valid.' });
      return;
    }
    const resolved = path.resolve(MEDIA_DIR, filename);
    if (!resolved.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Internal Dashboard Summary
  app.get('/api/dashboard/summary', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const isAdmin = user.role === 'super_admin' || user.role === 'admin_panitia';
    const summary = computeQuickCountSummary(db, mode, isAdmin);
    res.json(summary);
  });

  // Pilkades & Desa Identity
  app.get('/api/pilkades/identity', requireAuth, (_req, res) => {
    const db = loadDb();
    res.json({ desa: db.desa, pilkades: db.pilkades });
  });

  app.put('/api/pilkades/identity', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const d = req.body?.desa || {};
    const p = req.body?.pilkades || {};

    const namaDesa = sanitizeShortText(d.namaDesa, 100);
    const kecamatan = sanitizeShortText(d.kecamatan, 100);
    const kabupaten = sanitizeShortText(d.kabupaten, 100);
    const provinsi = sanitizeShortText(d.provinsi, 100);
    if (!namaDesa || !kecamatan || !kabupaten || !provinsi) {
      res.status(400).json({ error: 'Nama desa, kecamatan, kabupaten, dan provinsi wajib diisi.' });
      return;
    }

    db.desa = {
      ...db.desa,
      namaDesa,
      kecamatan,
      kabupaten,
      provinsi,
      kodeDesa: sanitizeShortText(d.kodeDesa, 40) || db.desa.kodeDesa,
      logoUrl: sanitizeShortText(d.logoUrl, 512) || db.desa.logoUrl,
    };

    const tahunNum = Number(p.tahun);
    db.pilkades = {
      ...db.pilkades,
      tahun: Number.isInteger(tahunNum) && tahunNum >= 2024 && tahunNum <= 2100 ? tahunNum : db.pilkades.tahun,
      tanggalPemilihan: sanitizeShortText(p.tanggalPemilihan, 32) || db.pilkades.tanggalPemilihan,
      periode: sanitizeShortText(p.periode, 32) || db.pilkades.periode,
      namaKetuaPanitia: sanitizeShortText(p.namaKetuaPanitia, 100) || db.pilkades.namaKetuaPanitia,
      informasiPelaksanaan: sanitizeShortText(p.informasiPelaksanaan, 1000),
      bannerUrl: sanitizeShortText(p.bannerUrl, 512) || db.pilkades.bannerUrl,
      status: ['persiapan', 'berlangsung', 'selesai'].includes(p.status) ? p.status : db.pilkades.status,
    };

    recordActivity(db, user, 'UPDATE_IDENTITY', 'Identitas Pilkades', `Memperbarui identitas ${db.desa.namaDesa}`, user.isDemo);
    saveDb(db);
    broadcastSync(user.isDemo ? 'demo' : db.appSettings.activeDatasetMode, 'identity_updated');
    res.json({ desa: db.desa, pilkades: db.pilkades });
  });

  // Candidates CRUD
  app.get('/api/candidates', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const list = db.candidates
      .filter((c) => c.isDemo === (mode === 'demo'))
      .sort((a, b) => a.nomorUrut - b.nomorUrut);
    res.json({ candidates: list });
  });

  app.post('/api/candidates', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const isDemo = mode === 'demo';
    const nomorUrut = Number(req.body?.nomorUrut);
    const namaCalon = sanitizeShortText(req.body?.namaCalon, 120);
    if (!Number.isInteger(nomorUrut) || nomorUrut < 1 || nomorUrut > 99) {
      res.status(400).json({ error: 'Nomor urut harus bilangan bulat antara 1 dan 99.' });
      return;
    }
    if (!namaCalon) {
      res.status(400).json({ error: 'Nama calon kepala desa wajib diisi.' });
      return;
    }
    if (db.candidates.some((c) => c.isDemo === isDemo && c.nomorUrut === nomorUrut)) {
      res.status(409).json({ error: `Nomor urut ${nomorUrut} sudah digunakan oleh calon lain.` });
      return;
    }
    const now = new Date().toISOString();
    const candidate: Candidate = {
      id: `${isDemo ? 'demo' : 'live'}_cand_${crypto.randomUUID().slice(0, 8)}`,
      nomorUrut,
      namaCalon,
      fotoUrl: sanitizeShortText(req.body?.fotoUrl, 512) || '/src/assets/images/candidate_portrait_1_1796859093154.jpg',
      tempatLahir: sanitizeShortText(req.body?.tempatLahir, 80),
      tanggalLahir: sanitizeShortText(req.body?.tanggalLahir, 32),
      alamat: sanitizeShortText(req.body?.alamat, 240),
      visi: sanitizeShortText(req.body?.visi, 600),
      misi: sanitizeShortText(req.body?.misi, 1500),
      status: req.body?.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      isDemo,
      createdAt: now,
      updatedAt: now,
    };
    db.candidates.push(candidate);
    recordActivity(db, user, 'CREATE_CANDIDATE', 'Calon Kepala Desa', `Menambah calon #${nomorUrut} ${namaCalon}`, isDemo);
    saveDb(db);
    broadcastSync(mode, 'candidate_created');
    res.status(201).json({ candidate });
  });

  app.put('/api/candidates/:id', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const idx = db.candidates.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data calon tidak ditemukan.' });
      return;
    }
    const existing = db.candidates[idx];
    const nomorUrut = Number(req.body?.nomorUrut ?? existing.nomorUrut);
    const namaCalon = sanitizeShortText(req.body?.namaCalon ?? existing.namaCalon, 120);
    if (!Number.isInteger(nomorUrut) || nomorUrut < 1 || nomorUrut > 99 || !namaCalon) {
      res.status(400).json({ error: 'Nomor urut dan nama calon harus valid.' });
      return;
    }
    if (db.candidates.some((c) => c.id !== existing.id && c.isDemo === existing.isDemo && c.nomorUrut === nomorUrut)) {
      res.status(409).json({ error: `Nomor urut ${nomorUrut} sudah dipakai calon lain.` });
      return;
    }
    const updated: Candidate = {
      ...existing,
      nomorUrut,
      namaCalon,
      fotoUrl: sanitizeShortText(req.body?.fotoUrl, 512) || existing.fotoUrl,
      tempatLahir: sanitizeShortText(req.body?.tempatLahir, 80),
      tanggalLahir: sanitizeShortText(req.body?.tanggalLahir, 32),
      alamat: sanitizeShortText(req.body?.alamat, 240),
      visi: sanitizeShortText(req.body?.visi, 600),
      misi: sanitizeShortText(req.body?.misi, 1500),
      status: req.body?.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      updatedAt: new Date().toISOString(),
    };
    db.candidates[idx] = updated;
    recordActivity(db, user, 'UPDATE_CANDIDATE', 'Calon Kepala Desa', `Memperbarui calon #${nomorUrut} ${namaCalon}`, existing.isDemo);
    saveDb(db);
    broadcastSync(existing.isDemo ? 'demo' : 'live', 'candidate_updated');
    res.json({ candidate: updated });
  });

  app.delete('/api/candidates/:id', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const idx = db.candidates.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Calon tidak ditemukan.' });
      return;
    }
    const removed = db.candidates[idx];
    db.candidates.splice(idx, 1);
    recordActivity(db, user, 'DELETE_CANDIDATE', 'Calon Kepala Desa', `Menghapus calon #${removed.nomorUrut} ${removed.namaCalon}`, removed.isDemo);
    saveDb(db);
    broadcastSync(removed.isDemo ? 'demo' : 'live', 'candidate_deleted');
    res.json({ success: true });
  });

  // TPS & Operator CRUD
  app.get('/api/tps', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const isDemo = mode === 'demo';

    let list = db.tps
      .filter((t) => t.isDemo === isDemo)
      .sort((a, b) => a.nomorTps.localeCompare(b.nomorTps, undefined, { numeric: true }));

    // Operator TPS hanya bisa mengakses TPS miliknya!
    if (user.role === 'operator_tps') {
      list = list.filter((t) => t.id === user.assignedTpsId);
    }

    const enriched = list.map((t) => {
      const opUser = db.users.find((u) => u.id === t.operatorId);
      const opProf = db.operators.find((o) => o.tpsId === t.id && o.isDemo === isDemo);
      return {
        ...t,
        operatorName: opUser?.fullName || opProf?.namaPetugas || '-',
        operatorUsername: opUser?.username || '-',
        operatorPhone: opProf?.noHp || opUser?.phone || '',
      };
    });
    res.json({ tps: enriched });
  });

  app.post('/api/tps', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const isDemo = mode === 'demo';

    const nomorTps = sanitizeShortText(req.body?.nomorTps, 20);
    const namaTps = sanitizeShortText(req.body?.namaTps, 120);
    const dusun = sanitizeShortText(req.body?.dusun, 100);
    const jumlahDpt = Number(req.body?.jumlahDpt);
    if (!nomorTps || !namaTps || !dusun || !isNonNegInt(jumlahDpt) || jumlahDpt <= 0) {
      res.status(400).json({ error: 'Nomor TPS, nama lokasi, dusun, dan jumlah DPT (>0) wajib diisi.' });
      return;
    }
    if (db.tps.some((t) => t.isDemo === isDemo && t.nomorTps.toLowerCase() === nomorTps.toLowerCase())) {
      res.status(409).json({ error: `TPS ${nomorTps} sudah terdaftar.` });
      return;
    }

    const now = new Date().toISOString();
    const tpsId = `${isDemo ? 'demo' : 'live'}_tps_${crypto.randomUUID().slice(0, 8)}`;
    let operatorId: string | null = sanitizeShortText(req.body?.operatorId, 64) || null;

    // Optional inline operator account creation
    const opUsername = sanitizeShortText(req.body?.operatorUsername, 40).toLowerCase();
    const opFullName = sanitizeShortText(req.body?.operatorName, 100);
    const opPassword = typeof req.body?.operatorPassword === 'string' ? req.body.operatorPassword : '';
    const opPhone = sanitizeShortText(req.body?.operatorPhone, 32);

    if (!operatorId && opUsername && opFullName) {
      if (db.users.some((u) => u.username.toLowerCase() === opUsername)) {
        res.status(409).json({ error: `Username operator '${opUsername}' sudah dipakai.` });
        return;
      }
      if (!isDemo && opPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi operator minimal 6 karakter.' });
        return;
      }
      const newOpUser: StoredUser = {
        id: `${isDemo ? 'demo' : 'live'}_op_${crypto.randomUUID().slice(0, 8)}`,
        username: opUsername,
        fullName: opFullName,
        role: 'operator_tps',
        assignedTpsId: tpsId,
        isActive: true,
        phone: opPhone,
        passwordHash: opPassword ? hashPassword(opPassword) : '',
        isDemo,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(newOpUser);
      operatorId = newOpUser.id;
      db.operators.push({
        id: `op_prof_${crypto.randomUUID().slice(0, 8)}`,
        userId: newOpUser.id,
        tpsId,
        namaPetugas: opFullName,
        noHp: opPhone,
        assignedAt: now,
        isDemo,
      });
    } else if (operatorId) {
      const targetOp = db.users.find((u) => u.id === operatorId);
      if (targetOp) {
        targetOp.assignedTpsId = tpsId;
        targetOp.updatedAt = now;
      }
    }

    const newTps: TpsRecord = {
      id: tpsId,
      nomorTps,
      namaTps,
      dusun,
      jumlahDpt,
      operatorId,
      status: 'belum_input',
      isLocked: false,
      isDemo,
      createdAt: now,
      updatedAt: now,
    };
    db.tps.push(newTps);

    const male = Math.floor(jumlahDpt * 0.49);
    db.voterStatistics.push({
      id: `vstat_${tpsId}`,
      tpsId,
      dptLakiLaki: male,
      dptPerempuan: jumlahDpt - male,
      totalDpt: jumlahDpt,
      pemilihHadir: 0,
      suratSuaraTidakDigunakan: jumlahDpt,
      isDemo,
    });

    recordActivity(db, user, 'CREATE_TPS', 'Manajemen TPS', `Menambah TPS ${nomorTps} (${namaTps}) DPT: ${jumlahDpt}`, isDemo);
    saveDb(db);
    broadcastSync(mode, 'tps_created');
    res.status(201).json({ tps: newTps });
  });

  app.put('/api/tps/:id', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const idx = db.tps.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'TPS tidak ditemukan.' });
      return;
    }
    const existing = db.tps[idx];
    const nomorTps = sanitizeShortText(req.body?.nomorTps ?? existing.nomorTps, 20);
    const namaTps = sanitizeShortText(req.body?.namaTps ?? existing.namaTps, 120);
    const dusun = sanitizeShortText(req.body?.dusun ?? existing.dusun, 100);
    const jumlahDpt = Number(req.body?.jumlahDpt ?? existing.jumlahDpt);
    if (!nomorTps || !namaTps || !dusun || !isNonNegInt(jumlahDpt) || jumlahDpt <= 0) {
      res.status(400).json({ error: 'Data TPS tidak valid.' });
      return;
    }
    if (db.tps.some((t) => t.id !== existing.id && t.isDemo === existing.isDemo && t.nomorTps.toLowerCase() === nomorTps.toLowerCase())) {
      res.status(409).json({ error: `Nomor TPS ${nomorTps} sudah digunakan.` });
      return;
    }

    const now = new Date().toISOString();
    let operatorId = req.body?.operatorId !== undefined ? sanitizeShortText(req.body.operatorId, 64) || null : existing.operatorId;
    if (operatorId && operatorId !== existing.operatorId) {
      const prevOp = db.users.find((u) => u.id === existing.operatorId);
      if (prevOp && prevOp.assignedTpsId === existing.id) {
        prevOp.assignedTpsId = null;
      }
      const nextOp = db.users.find((u) => u.id === operatorId);
      if (nextOp) {
        nextOp.assignedTpsId = existing.id;
        nextOp.updatedAt = now;
      }
    }

    const updated: TpsRecord = {
      ...existing,
      nomorTps,
      namaTps,
      dusun,
      jumlahDpt,
      operatorId,
      updatedAt: now,
    };
    db.tps[idx] = updated;
    recordActivity(db, user, 'UPDATE_TPS', 'Manajemen TPS', `Memperbarui TPS ${nomorTps} (${namaTps})`, existing.isDemo);
    saveDb(db);
    broadcastSync(existing.isDemo ? 'demo' : 'live', 'tps_updated');
    res.json({ tps: updated });
  });

  app.delete('/api/tps/:id', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const idx = db.tps.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'TPS tidak ditemukan.' });
      return;
    }
    const removed = db.tps[idx];
    db.tps.splice(idx, 1);
    db.voteResults = db.voteResults.filter((r) => r.tpsId !== removed.id);
    db.voterStatistics = db.voterStatistics.filter((s) => s.tpsId !== removed.id);
    for (const u of db.users) {
      if (u.assignedTpsId === removed.id) u.assignedTpsId = null;
    }
    recordActivity(db, user, 'DELETE_TPS', 'Manajemen TPS', `Menghapus TPS ${removed.nomorTps} (${removed.namaTps})`, removed.isDemo);
    saveDb(db);
    broadcastSync(removed.isDemo ? 'demo' : 'live', 'tps_deleted');
    res.json({ success: true });
  });

  // Vote Results (Scoped by Role!)
  app.get('/api/vote-results', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const isDemo = mode === 'demo';

    let results = db.voteResults.filter((r) => r.isDemo === isDemo);
    if (user.role === 'operator_tps') {
      results = results.filter((r) => r.tpsId === user.assignedTpsId);
    }
    res.json({ voteResults: results });
  });

  app.post('/api/vote-results/:tpsId', requireAuth, requireRoles('super_admin', 'admin_panitia', 'operator_tps'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const tpsId = req.params.tpsId;
    const tps = db.tps.find((t) => t.id === tpsId);
    if (!tps) {
      res.status(404).json({ error: 'TPS tidak ditemukan.' });
      return;
    }

    // Strict RBAC: Operator TPS can only submit for assigned TPS
    if (user.role === 'operator_tps' && user.assignedTpsId !== tpsId) {
      res.status(403).json({ error: 'Akses ditolak: Anda hanya dapat menginput hasil untuk TPS yang ditugaskan.' });
      return;
    }

    const existingResult = db.voteResults.find((r) => r.tpsId === tpsId);
    if (existingResult && (existingResult.isLocked || existingResult.status === 'terverifikasi') && user.role === 'operator_tps') {
      res.status(423).json({ error: 'Data hasil TPS sudah diverifikasi dan dikunci oleh Panitia. Hubungi Admin jika butuh pembukaan kunci.' });
      return;
    }

    const action = req.body?.action === 'submit' ? 'submit' : 'draft';
    const pemilihHadir = Number(req.body?.pemilihHadir);
    const suaraSah = Number(req.body?.suaraSah);
    const suaraTidakSah = Number(req.body?.suaraTidakSah);
    const suratSuaraTidakDigunakan = Number(req.body?.suratSuaraTidakDigunakan);
    const catatanPetugas = sanitizeShortText(req.body?.catatanPetugas, 500);
    const buktiFotoUrl = sanitizeShortText(req.body?.buktiFotoUrl, 512);
    const rawDetails = Array.isArray(req.body?.details) ? req.body.details : [];

    // Comprehensive backend validation
    if (
      !isNonNegInt(pemilihHadir) ||
      !isNonNegInt(suaraSah) ||
      !isNonNegInt(suaraTidakSah) ||
      !isNonNegInt(suratSuaraTidakDigunakan)
    ) {
      res.status(400).json({ error: 'Semua angka suara dan pemilih hadir harus berupa bilangan bulat non-negatif.' });
      return;
    }
    if (pemilihHadir > tps.jumlahDpt) {
      res.status(400).json({ error: `Jumlah pemilih hadir (${pemilihHadir}) tidak boleh melebihi DPT (${tps.jumlahDpt}).` });
      return;
    }
    if (suaraSah + suaraTidakSah !== pemilihHadir) {
      res.status(400).json({
        error: `Total suara sah (${suaraSah}) + suara tidak sah (${suaraTidakSah}) harus sama dengan jumlah pemilih hadir (${pemilihHadir}).`,
      });
      return;
    }

    const activeCandidates = db.candidates.filter((c) => c.isDemo === tps.isDemo && c.status === 'aktif');
    const details: VoteResultDetail[] = [];
    let sumCandidateVotes = 0;

    for (const c of activeCandidates) {
      const found = rawDetails.find((d: { candidateId?: string }) => d.candidateId === c.id);
      const jumlahSuara = Number(found?.jumlahSuara ?? 0);
      if (!isNonNegInt(jumlahSuara)) {
        res.status(400).json({ error: `Perolehan suara calon ${c.namaCalon} tidak boleh negatif atau desimal.` });
        return;
      }
      sumCandidateVotes += jumlahSuara;
      details.push({
        id: `${tpsId}_${c.id}`,
        voteResultId: tpsId,
        tpsId,
        candidateId: c.id,
        nomorUrut: c.nomorUrut,
        jumlahSuara,
        isDemo: tps.isDemo,
      });
    }

    if (sumCandidateVotes !== suaraSah) {
      res.status(400).json({
        error: `Total perolehan seluruh calon (${sumCandidateVotes}) harus sama dengan jumlah suara sah (${suaraSah}).`,
      });
      return;
    }
    if (sumCandidateVotes + suaraTidakSah !== suaraSah + suaraTidakSah) {
      res.status(400).json({ error: 'Total suara calon + tidak sah tidak konsisten.' });
      return;
    }

    if (action === 'submit' && !buktiFotoUrl) {
      res.status(400).json({ error: 'Foto Formulir C-Hasil / bukti rekapitulasi wajib diunggah sebelum mengirim hasil TPS.' });
      return;
    }

    const now = new Date().toISOString();
    const nextStatus = action === 'submit' ? 'menunggu_verifikasi' : 'draft';
    const prevSnapshot = existingResult ? JSON.stringify({ suaraSah: existingResult.suaraSah, suaraTidakSah: existingResult.suaraTidakSah, status: existingResult.status }) : undefined;

    const savedResult: VoteResult = {
      id: tpsId, // 1-to-1 keyed by TPS ID to prevent duplicates
      tpsId,
      operatorUserId: tps.operatorId || user.id,
      jumlahDpt: tps.jumlahDpt,
      pemilihHadir,
      suaraSah,
      suaraTidakSah,
      suratSuaraTidakDigunakan,
      catatanPetugas,
      buktiFotoUrl,
      status: nextStatus,
      isLocked: false,
      rejectionReason: '',
      submittedByUserId: user.id,
      verifiedByUserId: null,
      submittedAt: action === 'submit' ? now : existingResult?.submittedAt || null,
      verifiedAt: null,
      isDemo: tps.isDemo,
      updatedAt: now,
      details,
    };

    const existingIdx = db.voteResults.findIndex((r) => r.tpsId === tpsId);
    if (existingIdx >= 0) {
      db.voteResults[existingIdx] = savedResult;
    } else {
      db.voteResults.push(savedResult);
    }

    // Sync TPS status atomically
    tps.status = nextStatus;
    tps.isLocked = false;
    tps.updatedAt = now;

    // Sync voter statistics
    const statIdx = db.voterStatistics.findIndex((s) => s.tpsId === tpsId);
    if (statIdx >= 0) {
      db.voterStatistics[statIdx].pemilihHadir = pemilihHadir;
      db.voterStatistics[statIdx].suratSuaraTidakDigunakan = suratSuaraTidakDigunakan;
    }

    if (action === 'submit') {
      db.verificationLogs.unshift({
        id: `vlog_${crypto.randomUUID()}`,
        voteResultId: tpsId,
        tpsId,
        action: 'submit',
        actorUserId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        reason: catatanPetugas || 'Pengiriman hasil penghitungan suara TPS.',
        previousSnapshot: prevSnapshot,
        newSnapshot: JSON.stringify({ pemilihHadir, suaraSah, suaraTidakSah, status: nextStatus }),
        isDemo: tps.isDemo,
        createdAt: now,
      });
    }

    recordActivity(
      db,
      user,
      action === 'submit' ? 'SUBMIT_VOTE_RESULT' : 'SAVE_DRAFT_RESULT',
      'Input Suara TPS',
      `${action === 'submit' ? 'Mengirim' : 'Menyimpan draft'} hasil TPS ${tps.nomorTps} (Sah: ${suaraSah}, Tidak Sah: ${suaraTidakSah})`,
      tps.isDemo,
    );
    saveDb(db);
    broadcastSync(tps.isDemo ? 'demo' : 'live', 'vote_result_saved');
    res.json({ voteResult: savedResult, tps });
  });

  // Verification Actions & History
  app.get('/api/verifications/logs', requireAuth, requireRoles('super_admin', 'admin_panitia', 'operator_tps'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    let logs = db.verificationLogs.filter((l) => l.isDemo === (mode === 'demo'));
    if (user.role === 'operator_tps') {
      logs = logs.filter((l) => l.tpsId === user.assignedTpsId);
    }
    res.json({ logs });
  });

  app.post('/api/verifications/:tpsId/action', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const tpsId = req.params.tpsId;
    const tps = db.tps.find((t) => t.id === tpsId);
    const vr = db.voteResults.find((r) => r.tpsId === tpsId);
    if (!tps || !vr) {
      res.status(404).json({ error: 'Data hasil TPS tidak ditemukan.' });
      return;
    }

    const action = req.body?.action as 'approve' | 'reject' | 'request_revision' | 'unlock' | 'lock';
    const reason = sanitizeShortText(req.body?.reason, 400);
    if (!['approve', 'reject', 'request_revision', 'unlock', 'lock'].includes(action)) {
      res.status(400).json({ error: 'Aksi verifikasi tidak dikenali.' });
      return;
    }
    if ((action === 'reject' || action === 'request_revision' || action === 'unlock') && !reason) {
      res.status(400).json({ error: 'Alasan atau catatan perbaikan wajib diisi.' });
      return;
    }

    const now = new Date().toISOString();
    const prevSnapshot = JSON.stringify({ status: vr.status, isLocked: vr.isLocked });

    if (action === 'approve') {
      vr.status = 'terverifikasi';
      vr.isLocked = true;
      vr.verifiedByUserId = user.id;
      vr.verifiedAt = now;
      vr.rejectionReason = '';
      tps.status = 'terverifikasi';
      tps.isLocked = true;
    } else if (action === 'reject') {
      vr.status = 'ditolak';
      vr.isLocked = false;
      vr.rejectionReason = reason;
      tps.status = 'perlu_perbaikan';
      tps.isLocked = false;
    } else if (action === 'request_revision') {
      vr.status = 'perlu_perbaikan';
      vr.isLocked = false;
      vr.rejectionReason = reason;
      tps.status = 'perlu_perbaikan';
      tps.isLocked = false;
    } else if (action === 'unlock') {
      vr.isLocked = false;
      vr.status = 'perlu_perbaikan';
      vr.rejectionReason = reason;
      tps.status = 'perlu_perbaikan';
      tps.isLocked = false;
    } else if (action === 'lock') {
      vr.isLocked = true;
      tps.isLocked = true;
    }

    vr.updatedAt = now;
    tps.updatedAt = now;

    const logEntry: VerificationLog = {
      id: `vlog_${crypto.randomUUID()}`,
      voteResultId: vr.id,
      tpsId: tps.id,
      action,
      actorUserId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason: reason || (action === 'approve' ? 'Disetujui dan dikunci oleh Panitia.' : 'Tindakan verifikasi.'),
      previousSnapshot: prevSnapshot,
      newSnapshot: JSON.stringify({ status: vr.status, isLocked: vr.isLocked }),
      isDemo: tps.isDemo,
      createdAt: now,
    };
    db.verificationLogs.unshift(logEntry);

    recordActivity(db, user, `VERIFY_${action.toUpperCase()}`, 'Verifikasi TPS', `${action} TPS ${tps.nomorTps}: ${logEntry.reason}`, tps.isDemo);
    saveDb(db);
    broadcastSync(tps.isDemo ? 'demo' : 'live', `verification_${action}`);
    res.json({ voteResult: vr, tps, log: logEntry });
  });

  // Users & RBAC Management
  app.get('/api/users', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const list = db.users
      .filter((u) => u.isDemo === (mode === 'demo'))
      .map(stripPassword);
    res.json({ users: list });
  });

  app.post('/api/users', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const mode: DatasetMode = actor.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const isDemo = mode === 'demo';

    const username = sanitizeShortText(req.body?.username, 40).toLowerCase();
    const fullName = sanitizeShortText(req.body?.fullName, 100);
    const role = req.body?.role as RoleId;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const assignedTpsId = sanitizeShortText(req.body?.assignedTpsId, 64) || null;
    const phone = sanitizeShortText(req.body?.phone, 32);
    const email = sanitizeShortText(req.body?.email, 160);

    if (!/^[a-z0-9_.-]{3,40}$/.test(username) || !fullName) {
      res.status(400).json({ error: 'Username (3-40 huruf/angka) dan nama lengkap wajib diisi.' });
      return;
    }
    if (!['super_admin', 'admin_panitia', 'operator_tps', 'publik'].includes(role)) {
      res.status(400).json({ error: 'Role tidak valid.' });
      return;
    }
    if (role === 'super_admin' && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat membuat akun Super Admin.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: `Username '${username}' sudah digunakan.` });
      return;
    }

    const now = new Date().toISOString();
    const newUser: StoredUser = {
      id: `${isDemo ? 'demo' : 'live'}_u_${crypto.randomUUID().slice(0, 8)}`,
      username,
      fullName,
      role,
      assignedTpsId: role === 'operator_tps' ? assignedTpsId : null,
      isActive: true,
      email,
      phone,
      passwordHash: hashPassword(password),
      isDemo,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    db.users.push(newUser);

    if (role === 'operator_tps' && assignedTpsId) {
      const tps = db.tps.find((t) => t.id === assignedTpsId);
      if (tps) tps.operatorId = newUser.id;
    }

    recordActivity(db, actor, 'CREATE_USER', 'Manajemen Pengguna', `Menambah akun ${username} (${role})`, isDemo);
    saveDb(db);
    res.status(201).json({ user: stripPassword(newUser) });
  });

  app.put('/api/users/:id', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const existing = db.users[idx];
    if (existing.role === 'super_admin' && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah akun Super Admin.' });
      return;
    }
    const role = (req.body?.role as RoleId) || existing.role;
    if (role === 'super_admin' && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menetapkan role Super Admin.' });
      return;
    }

    const fullName = sanitizeShortText(req.body?.fullName ?? existing.fullName, 100);
    const assignedTpsId = role === 'operator_tps' ? (sanitizeShortText(req.body?.assignedTpsId, 64) || null) : null;
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing.isActive;
    const now = new Date().toISOString();

    if (existing.id === actor.id && !isActive) {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
      return;
    }

    db.users[idx] = {
      ...existing,
      fullName: fullName || existing.fullName,
      role,
      assignedTpsId,
      isActive,
      email: sanitizeShortText(req.body?.email ?? existing.email ?? '', 160),
      phone: sanitizeShortText(req.body?.phone ?? existing.phone ?? '', 32),
      updatedAt: now,
    };

    // Sync TPS operator link
    for (const t of db.tps) {
      if (t.operatorId === existing.id && t.id !== assignedTpsId) {
        t.operatorId = null;
      }
      if (assignedTpsId && t.id === assignedTpsId) {
        t.operatorId = existing.id;
      }
    }

    recordActivity(db, actor, 'UPDATE_USER', 'Manajemen Pengguna', `Memperbarui akun ${existing.username} (Aktif: ${isActive})`, existing.isDemo);
    saveDb(db);
    res.json({ user: stripPassword(db.users[idx]) });
  });

  app.post('/api/users/:id/reset-password', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    if (target.role === 'super_admin' && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mereset sandi Super Admin.' });
      return;
    }
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    target.passwordHash = hashPassword(newPassword);
    target.updatedAt = new Date().toISOString();
    recordActivity(db, actor, 'RESET_PASSWORD', 'Manajemen Pengguna', `Mereset kata sandi akun ${target.username}`, target.isDemo);
    saveDb(db);
    res.json({ success: true });
  });

  app.delete('/api/users/:id', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const target = db.users[idx];
    if (target.id === actor.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' });
      return;
    }
    if (target.role === 'super_admin' && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus Super Admin.' });
      return;
    }
    db.users.splice(idx, 1);
    for (const t of db.tps) {
      if (t.operatorId === target.id) t.operatorId = null;
    }
    recordActivity(db, actor, 'DELETE_USER', 'Manajemen Pengguna', `Menghapus akun ${target.username}`, target.isDemo);
    saveDb(db);
    res.json({ success: true });
  });

  // System Settings, Audit Logs, Backup & Restore
  app.get('/api/settings', requireAuth, (_req, res) => {
    const db = loadDb();
    res.json({ appSettings: db.appSettings });
  });

  app.put('/api/settings', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const s = req.body || {};

    if (s.activeDatasetMode && s.activeDatasetMode !== db.appSettings.activeDatasetMode && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengganti mode dataset DEMO/LIVE.' });
      return;
    }

    db.appSettings = {
      ...db.appSettings,
      appTitle: sanitizeShortText(s.appTitle ?? db.appSettings.appTitle, 80) || db.appSettings.appTitle,
      subtitle: sanitizeShortText(s.subtitle ?? db.appSettings.subtitle, 160),
      logoUrl: sanitizeShortText(s.logoUrl ?? db.appSettings.logoUrl, 512) || db.appSettings.logoUrl,
      primaryColor: /^#[0-9A-Fa-f]{6}$/.test(s.primaryColor) ? s.primaryColor : db.appSettings.primaryColor,
      accentColor: /^#[0-9A-Fa-f]{6}$/.test(s.accentColor) ? s.accentColor : db.appSettings.accentColor,
      isQuickCountPublished: typeof s.isQuickCountPublished === 'boolean' ? s.isQuickCountPublished : db.appSettings.isQuickCountPublished,
      activeDatasetMode: s.activeDatasetMode === 'live' || s.activeDatasetMode === 'demo' ? s.activeDatasetMode : db.appSettings.activeDatasetMode,
      updatedAt: new Date().toISOString(),
    };

    recordActivity(
      db,
      actor,
      'UPDATE_SETTINGS',
      'Pengaturan Sistem',
      `Publikasi: ${db.appSettings.isQuickCountPublished ? 'Aktif' : 'Nonaktif'}, Mode: ${db.appSettings.activeDatasetMode.toUpperCase()}`,
      actor.isDemo,
    );
    saveDb(db);
    broadcastSync(db.appSettings.activeDatasetMode, 'settings_updated');
    res.json({ appSettings: db.appSettings });
  });

  app.get('/api/activity-logs', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authUser!;
    const mode: DatasetMode = user.isDemo ? 'demo' : getActiveMode(req, db.appSettings.activeDatasetMode);
    const logs = db.activityLogs.filter((l) => l.isDemo === (mode === 'demo')).slice(0, 200);
    res.json({ logs });
  });

  app.get('/api/system/backup', requireAuth, requireRoles('super_admin'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const safeBackup = {
      exportedAt: new Date().toISOString(),
      version: '1.0',
      desa: db.desa,
      pilkades: db.pilkades,
      appSettings: db.appSettings,
      candidates: db.candidates,
      tps: db.tps,
      operators: db.operators,
      voterStatistics: db.voterStatistics,
      voteResults: db.voteResults,
      verificationLogs: db.verificationLogs,
      activityLogs: db.activityLogs,
      users: db.users.map(stripPassword),
    };
    recordActivity(db, req.authUser!, 'BACKUP_DATA', 'Pengaturan Sistem', 'Mengunduh cadangan database JSON', req.authUser!.isDemo);
    saveDb(db);
    res.json(safeBackup);
  });

  app.post('/api/system/restore', requireAuth, requireRoles('super_admin'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const payload = req.body;
    if (!payload || !payload.desa || !payload.pilkades || !Array.isArray(payload.candidates) || !Array.isArray(payload.tps)) {
      res.status(400).json({ error: 'Format berkas restore tidak valid.' });
      return;
    }
    db.desa = payload.desa;
    db.pilkades = payload.pilkades;
    if (payload.appSettings) db.appSettings = payload.appSettings;
    db.candidates = payload.candidates;
    db.tps = payload.tps;
    if (Array.isArray(payload.operators)) db.operators = payload.operators;
    if (Array.isArray(payload.voterStatistics)) db.voterStatistics = payload.voterStatistics;
    if (Array.isArray(payload.voteResults)) db.voteResults = payload.voteResults;
    if (Array.isArray(payload.verificationLogs)) db.verificationLogs = payload.verificationLogs;
    recordActivity(db, req.authUser!, 'RESTORE_DATA', 'Pengaturan Sistem', 'Memulihkan data dari berkas cadangan JSON', req.authUser!.isDemo);
    saveDb(db);
    broadcastSync(db.appSettings.activeDatasetMode, 'system_restored');
    res.json({ success: true });
  });

  app.post('/api/system/reset-demo', requireAuth, requireRoles('super_admin', 'admin_panitia'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const demo = createDemoSeedData();
    db.users = [...db.users.filter((u) => !u.isDemo), ...demo.users];
    db.candidates = [...db.candidates.filter((c) => !c.isDemo), ...demo.candidates];
    db.tps = [...db.tps.filter((t) => !t.isDemo), ...demo.tps];
    db.operators = [...db.operators.filter((o) => !o.isDemo), ...demo.operators];
    db.voterStatistics = [...db.voterStatistics.filter((s) => !s.isDemo), ...demo.voterStatistics];
    db.voteResults = [...db.voteResults.filter((v) => !v.isDemo), ...demo.voteResults];
    db.verificationLogs = [...db.verificationLogs.filter((l) => !l.isDemo), ...demo.verificationLogs];
    db.activityLogs = [...db.activityLogs.filter((l) => !l.isDemo), ...demo.activityLogs];
    recordActivity(db, req.authUser!, 'RESET_DEMO', 'Pengaturan Sistem', 'Mengatur ulang seluruh data simulasi DEMO', true);
    saveDb(db);
    broadcastSync('demo', 'demo_reset');
    res.json({ success: true });
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QUICK COUNT PILKADES 2027 running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
