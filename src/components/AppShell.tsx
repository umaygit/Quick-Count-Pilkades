import { useState } from 'react';
import {
  Award,
  Building2,
  CheckSquare,
  Cloud,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Settings,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { getRoleLabel, safeImageUrl } from '../lib/formatters';
import type { DatasetMode, DesaIdentity, RoleId, UserRecord } from '../types/pilkades';

export type NavSection =
  | 'dashboard'
  | 'input-suara'
  | 'verifikasi'
  | 'calon'
  | 'tps'
  | 'identitas'
  | 'laporan'
  | 'pengguna'
  | 'pengaturan';

interface NavItem {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  roles: RoleId[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard, roles: ['super_admin', 'admin_panitia', 'operator_tps'] },
  { id: 'input-suara', label: 'Input Suara TPS', icon: Vote, roles: ['super_admin', 'admin_panitia', 'operator_tps'] },
  { id: 'verifikasi', label: 'Verifikasi Hasil TPS', icon: CheckSquare, roles: ['super_admin', 'admin_panitia'] },
  { id: 'calon', label: 'Calon Kepala Desa', icon: Award, roles: ['super_admin', 'admin_panitia'] },
  { id: 'tps', label: 'Manajemen TPS', icon: MapPin, roles: ['super_admin', 'admin_panitia'] },
  { id: 'identitas', label: 'Identitas Pilkades', icon: Building2, roles: ['super_admin', 'admin_panitia'] },
  { id: 'laporan', label: 'Laporan & Export', icon: FileSpreadsheet, roles: ['super_admin', 'admin_panitia'] },
  { id: 'pengguna', label: 'Manajemen Pengguna', icon: Users, roles: ['super_admin', 'admin_panitia'] },
  { id: 'pengaturan', label: 'Pengaturan Sistem', icon: Settings, roles: ['super_admin', 'admin_panitia'] },
];

export function AppShell({
  user,
  desa,
  datasetMode,
  activeNav,
  firebaseEmail,
  onSelectNav,
  onOpenPublic,
  onConnectFirebase,
  onLogout,
  children,
}: {
  user: UserRecord;
  desa: DesaIdentity | null;
  datasetMode: DatasetMode;
  activeNav: NavSection;
  firebaseEmail: string | null;
  onSelectNav: (nav: NavSection) => void;
  onOpenPublic: () => void;
  onConnectFirebase: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentTitle = visibleItems.find((i) => i.id === activeNav)?.label || 'Dashboard';

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0F2544] text-white">
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={safeImageUrl(desa?.logoUrl)}
            alt="Logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-contain bg-white p-1 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wide text-white truncate">
              PILKADES 2027
            </p>
            <p className="text-[11px] text-slate-300 truncate">
              {desa?.namaDesa || 'Quick Count'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-300 hover:text-white"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectNav(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                active
                  ? 'bg-[#C81E1E] text-white'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-white/10">
          <button
            type="button"
            onClick={onOpenPublic}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors text-left"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span className="truncate">Portal Quick Count Publik</span>
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="text-xs">
          <p className="font-semibold text-white truncate">{user.fullName}</p>
          <p className="text-slate-300 mt-0.5">
            {getRoleLabel(user.role)} · @{user.username}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Keluar Sistem
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 no-print">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-50">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded border whitespace-nowrap ${
                datasetMode === 'demo'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {datasetMode === 'demo' ? 'Mode DEMO' : 'Mode LIVE Resmi'}
            </span>

            {firebaseEmail ? (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-600">
                <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                Cloud Sync Aktif
              </span>
            ) : (
              <button
                type="button"
                onClick={onConnectFirebase}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5 text-[#0F2544]" />
                Hubungkan Cloud
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
