import { useCallback, useEffect, useState } from 'react';
import { AppShell, type NavSection } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer, type ToastMessage } from './components/Toast';
import {
  signInFirebaseGoogle,
  signOutFirebase,
  subscribeFirebaseAuth,
  syncSummaryToFirestore,
} from './firebase';
import { apiRequest } from './lib/api';
import { CandidatesPage } from './pages/CandidatesPage';
import { DashboardPage } from './pages/DashboardPage';
import { IdentityPage } from './pages/IdentityPage';
import { LoginPage } from './pages/LoginPage';
import { PublicQuickCountPage } from './pages/PublicQuickCountPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TpsManagementPage } from './pages/TpsManagementPage';
import { UsersPage } from './pages/UsersPage';
import { VerificationPage } from './pages/VerificationPage';
import { VoteInputPage } from './pages/VoteInputPage';
import type { AuthSession, QuickCountSummary } from './types/pilkades';

type ViewMode = 'public' | 'login' | 'workspace';

export default function App() {
  const [view, setView] = useState<ViewMode>('public');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [summary, setSummary] = useState<QuickCountSummary | null>(null);
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, detail?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((fbUser) => {
      setFirebaseEmail(fbUser?.email || null);
    });
    return () => unsub();
  }, []);

  const fetchSummary = useCallback(async (authToken: string, syncCloud = false) => {
    try {
      const data = await apiRequest<QuickCountSummary>('/api/dashboard/summary', {
        token: authToken,
      });
      setSummary(data);
      if (syncCloud) {
        syncSummaryToFirestore(data).catch(() => {});
      }
    } catch (err) {
      addToast('error', 'Gagal Memuat Ringkasan', err instanceof Error ? err.message : undefined);
    }
  }, [addToast]);

  useEffect(() => {
    if (view !== 'workspace' || !session?.token) return;
    fetchSummary(session.token);

    const evtSource = new EventSource('/api/events');
    evtSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === 'sync') {
          fetchSummary(session.token);
        }
      } catch {
        // ignore ping
      }
    };
    return () => {
      evtSource.close();
    };
  }, [view, session?.token, fetchSummary]);

  const handleLoginSuccess = (newSession: AuthSession, firebaseMsg?: string) => {
    setSession(newSession);
    setActiveNav(newSession.user.role === 'operator_tps' ? 'input-suara' : 'dashboard');
    setView('workspace');
    addToast(
      'success',
      `Selamat Datang, ${newSession.user.fullName}`,
      firebaseMsg || `Masuk sebagai ${newSession.user.role.replace('_', ' ')}`,
    );
  };

  const handleLogout = async () => {
    if (session?.token) {
      await apiRequest('/api/auth/logout', { method: 'POST', token: session.token }).catch(() => {});
    }
    await signOutFirebase().catch(() => {});
    setSession(null);
    setSummary(null);
    setView('login');
    addToast('info', 'Berhasil Keluar', 'Sesi Anda telah diakhiri dengan aman.');
  };

  const handleConnectFirebase = async () => {
    try {
      const fbUser = await signInFirebaseGoogle();
      addToast('success', 'Cloud Firestore Terhubung', `Akun: ${fbUser.email}`);
      if (summary) {
        await syncSummaryToFirestore(summary).catch(() => {});
      }
    } catch (err) {
      addToast(
        'error',
        'Gagal Menghubungkan Google Auth',
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  return (
    <ErrorBoundary>
      {view === 'public' && (
        <PublicQuickCountPage onOpenLogin={() => setView(session ? 'workspace' : 'login')} />
      )}

      {view === 'login' && (
        <LoginPage
          onLoginSuccess={handleLoginSuccess}
          onBackPublic={() => setView('public')}
        />
      )}

      {view === 'workspace' && session && (
        <AppShell
          user={session.user}
          desa={summary?.desa || null}
          datasetMode={summary?.datasetMode || session.datasetMode}
          activeNav={activeNav}
          firebaseEmail={firebaseEmail}
          onSelectNav={setActiveNav}
          onOpenPublic={() => setView('public')}
          onConnectFirebase={handleConnectFirebase}
          onLogout={handleLogout}
        >
          {activeNav === 'dashboard' && (
            <DashboardPage
              summary={summary}
              user={session.user}
              onRefresh={() => fetchSummary(session.token)}
              onGoToInput={() => setActiveNav('input-suara')}
              onGoToVerify={() => setActiveNav('verifikasi')}
            />
          )}

          {activeNav === 'input-suara' && (
            <VoteInputPage
              token={session.token}
              user={session.user}
              onToast={addToast}
              onDataChanged={() => fetchSummary(session.token, true)}
            />
          )}

          {activeNav === 'verifikasi' && (
            <VerificationPage
              token={session.token}
              onToast={addToast}
              onDataChanged={() => fetchSummary(session.token, true)}
            />
          )}

          {activeNav === 'calon' && (
            <CandidatesPage
              token={session.token}
              onToast={addToast}
              onDataChanged={() => fetchSummary(session.token, true)}
            />
          )}

          {activeNav === 'tps' && (
            <TpsManagementPage
              token={session.token}
              onToast={addToast}
              onDataChanged={() => fetchSummary(session.token, true)}
            />
          )}

          {activeNav === 'identitas' && (
            <IdentityPage
              token={session.token}
              onToast={addToast}
              onDataChanged={() => fetchSummary(session.token, true)}
            />
          )}

          {activeNav === 'laporan' && (
            <ReportsPage
              token={session.token}
              summary={summary}
              onToast={addToast}
            />
          )}

          {activeNav === 'pengguna' && (
            <UsersPage
              token={session.token}
              currentUser={session.user}
              onToast={addToast}
            />
          )}

          {activeNav === 'pengaturan' && (
            <SettingsPage
              token={session.token}
              user={session.user}
              summary={summary}
              firebaseEmail={firebaseEmail}
              onConnectFirebase={handleConnectFirebase}
              onToast={addToast}
              onDataChanged={() => fetchSummary(session.token, true)}
            />
          )}
        </AppShell>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ErrorBoundary>
  );
}
