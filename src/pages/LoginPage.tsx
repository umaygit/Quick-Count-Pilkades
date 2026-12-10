import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { safeImageUrl } from '../lib/formatters';
import { signInFirebaseGoogle } from '../firebase';
import type { AuthSession, DesaIdentity, PilkadesConfig } from '../types/pilkades';

interface AuthStatusResponse {
  needsLiveAdminBootstrap: boolean;
  activeDatasetMode: 'demo' | 'live';
  desa: DesaIdentity;
  pilkades: PilkadesConfig;
}

const DEMO_ROLES = [
  {
    id: 'demo_user_superadmin',
    title: 'Super Admin (DEMO)',
    username: 'demo.superadmin',
    desc: 'Akses penuh: konfigurasi sistem, pengguna, backup, dan seluruh modul.',
  },
  {
    id: 'demo_user_panitia',
    title: 'Admin Panitia (DEMO)',
    username: 'demo.panitia',
    desc: 'Kelola calon, TPS, verifikasi formulir C-Hasil, dan export laporan.',
  },
  {
    id: 'demo_user_op5',
    title: 'Operator TPS 05 (DEMO)',
    username: 'demo.tps05',
    desc: 'Terkunci khusus TPS 05 (Status: Menunggu Verifikasi).',
  },
  {
    id: 'demo_user_op6',
    title: 'Operator TPS 06 (DEMO)',
    username: 'demo.tps06',
    desc: 'Terkunci khusus TPS 06 (Status: Belum Input, siap uji kirim suara).',
  },
];

export function LoginPage({
  onLoginSuccess,
  onBackPublic,
}: {
  onLoginSuccess: (session: AuthSession, firebaseMsg?: string) => void;
  onBackPublic: () => void;
}) {
  const [statusInfo, setStatusInfo] = useState<AuthStatusResponse | null>(null);
  const [tab, setTab] = useState<'login' | 'demo' | 'bootstrap'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Bootstrap form state
  const [bootFullName, setBootFullName] = useState('');
  const [bootUsername, setBootUsername] = useState('superadmin');
  const [bootPassword, setBootPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<AuthStatusResponse>('/api/auth/status')
      .then((res) => {
        setStatusInfo(res);
      })
      .catch(() => {});
  }, []);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthSession>('/api/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      onLoginSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoUserId: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthSession>('/api/auth/demo-login', {
        method: 'POST',
        body: { demoUserId },
      });
      onLoginSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk mode simulasi DEMO.');
    } finally {
      setLoading(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthSession>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: {
          fullName: bootFullName,
          username: bootUsername,
          password: bootPassword,
        },
      });
      onLoginSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal aktivasi Super Admin.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleConnect = async () => {
    setError(null);
    setLoading(true);
    try {
      const fbUser = await signInFirebaseGoogle();
      // Also sign into demo or notify user to pair with account
      const res = await apiRequest<AuthSession>('/api/auth/demo-login', {
        method: 'POST',
        body: { demoUserId: 'demo_user_superadmin' },
      });
      onLoginSuccess(res, `Terhubung ke Cloud Firestore sebagai ${fbUser.email}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan akun Google Firebase.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
      {/* Left Institutional Brand Column */}
      <div className="lg:w-5/12 bg-[#0F2544] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 space-y-6">
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Dashboard Publik
          </button>

          <div className="flex items-center gap-4 pt-4">
            <img
              src={safeImageUrl(statusInfo?.desa.logoUrl)}
              alt="Logo Pilkades 2027"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-contain bg-white p-1.5 border border-white/20"
            />
            <div>
              <p className="text-xs text-red-300 font-semibold tracking-wide">
                SISTEM PENGHITUNGAN CEPAT
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight">
                QUICK COUNT PILKADES 2027
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-200 leading-relaxed max-w-md">
            Portal terpadu Panitia Pemilihan Kepala Desa{' '}
            {statusInfo?.desa.namaDesa || 'Desa Sukamaju'} untuk pengelolaan DPT,
            pengiriman Formulir C-Hasil dari TPS, verifikasi berjenjang, dan
            publikasi perolehan suara secara real-time.
          </p>
        </div>

        <div className="relative z-10 mt-10 space-y-3 border-t border-white/15 pt-6 text-xs text-slate-200">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Hak akses berbasis peran (Super Admin, Admin Panitia, Operator TPS)</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Operator TPS terisolasi hanya pada TPS yang ditugaskan</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Pemisahan ketat data Simulasi DEMO dan Pemilihan Resmi</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 sm:p-8 shadow-sm">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">Masuk Sistem Panitia</h2>
            <p className="text-sm text-slate-500 mt-1">
              Gunakan akun resmi Anda atau coba Simulasi DEMO untuk pengujian.
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'login' ? 'bg-white text-[#0F2544] shadow-sm' : 'text-slate-600'
              }`}
            >
              Login Akun
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('demo');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'demo' ? 'bg-white text-[#C81E1E] shadow-sm' : 'text-slate-600'
              }`}
            >
              Simulasi DEMO
            </button>
            {statusInfo?.needsLiveAdminBootstrap && (
              <button
                type="button"
                onClick={() => {
                  setTab('bootstrap');
                  setError(null);
                }}
                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  tab === 'bootstrap' ? 'bg-white text-[#0F2544] shadow-sm' : 'text-slate-600'
                }`}
              >
                Aktivasi Admin
              </button>
            )}
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
              {error}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username petugas atau admin"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/25 focus:border-[#0F2544]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/25 focus:border-[#0F2544]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Tampilkan sandi"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0F2544] hover:bg-[#173663] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {loading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
              </button>

              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-2 text-slate-400">atau sinkronisasi cloud</span>
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleConnect}
                className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4 text-[#0F2544]" />
                Masuk dengan Google (Firebase Cloud)
              </button>

              {statusInfo?.needsLiveAdminBootstrap && (
                <p className="text-xs text-slate-500 text-center pt-1">
                  Belum ada akun Admin Resmi? Pilih tab{' '}
                  <button
                    type="button"
                    onClick={() => setTab('bootstrap')}
                    className="text-[#C81E1E] font-semibold underline"
                  >
                    Aktivasi Admin
                  </button>{' '}
                  atau gunakan tab <span className="font-semibold">Simulasi DEMO</span>.
                </p>
              )}
            </form>
          )}

          {tab === 'demo' && (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Mode ini menggunakan <strong>data simulasi DEMO</strong> yang terpisah dari data pemilihan resmi.
              </div>
              {DEMO_ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(item.id)}
                  className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-[#0F2544] hover:bg-slate-50 transition-colors flex items-start gap-3 disabled:opacity-60"
                >
                  <UserCheck className="w-5 h-5 text-[#0F2544] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">@{item.username}</p>
                    <p className="text-xs text-slate-600 mt-1">{item.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {tab === 'bootstrap' && statusInfo?.needsLiveAdminBootstrap && (
            <form onSubmit={handleBootstrap} className="space-y-4">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                Pengaturan awal: daftarkan akun <strong>Super Admin Resmi</strong> pertama. Setelah didaftarkan, menu aktivasi ini akan terkunci otomatis.
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lengkap Ketua / Super Admin
                </label>
                <input
                  type="text"
                  required
                  value={bootFullName}
                  onChange={(e) => setBootFullName(e.target.value)}
                  placeholder="Contoh: H. Bambang Sutrisno"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username Super Admin
                </label>
                <input
                  type="text"
                  required
                  value={bootUsername}
                  onChange={(e) => setBootUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Sandi Baru (min. 8 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={bootPassword}
                  onChange={(e) => setBootPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/25"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#C81E1E] hover:bg-red-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {loading ? 'Menyimpan...' : 'Aktifkan Akun Super Admin'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
