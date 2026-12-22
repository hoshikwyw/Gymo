import { IonApp, IonRouterOutlet, useIonRouter } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api } from './data/api';
import { useLiveUpdates } from './data/live';
import { LoadingState } from './components/Mascot';
import { PasswordGate } from './components/PasswordForm';
import { handleAndroidBack, hideSplash } from './native';
import type { Role } from './data/types';
import { homePath, useSession } from './store/session';

// Each role's screens load on demand: a member's phone never downloads the owner screens.
const Welcome = lazy(() => import('./pages/auth/Welcome'));
const OwnerTabs = lazy(() => import('./pages/owner/OwnerTabs'));
const MemberTabs = lazy(() => import('./pages/member/MemberTabs'));
const AdminConsole = lazy(() => import('./pages/admin/AdminConsole'));
const LegalPage = lazy(() => import('./pages/legal/LegalPage'));

const Loading = () => (
  <div className="full-screen-state"><LoadingState /></div>
);

/** Sends each user to the screens for their role. */
function Home() {
  const role = useSession((s) => s.role);
  return <Navigate to={role ? homePath(role) : '/welcome'} replace />;
}

/** Blocks a set of screens unless one of these roles is logged in. */
function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const current = useSession((s) => s.role);
  return current && roles.includes(current)
    ? <Suspense fallback={<Loading />}>{children}</Suspense>
    : <Navigate to="/" replace />;
}

/** Native-only behaviour that needs the router: Android back button, hiding the splash screen. */
function NativeBridge() {
  const router = useIonRouter();
  useEffect(() => handleAndroidBack(() => router.canGoBack()), [router]);
  useEffect(() => hideSplash(), []);
  return null;
}

/**
 * Keeps the saved role in step with the server session. Logs out when the session is gone
 * (expired, or the member was removed or unlinked), and refreshes the role if it changed.
 * Offline, nothing changes: the app keeps working with what it has.
 */
function AuthSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const signOut = () => {
      if (!useSession.getState().role) return;
      window.history.replaceState(null, '', '/welcome');
      useSession.getState().logout();
      qc.clear();
    };
    void api.restore().then((user) => {
      const s = useSession.getState();
      if (user === null) signOut();
      else if (user && (user.id !== s.userId || user.role !== s.role || user.gymId !== s.gymId)) s.login(user);
    }, () => {});
    return api.onSignedOut(signOut);
  }, [qc]);
  return null;
}

/** Listens for other people's changes while someone is logged in. */
function LiveUpdates() {
  useLiveUpdates();
  return null;
}

export default function App() {
  const role = useSession((s) => s.role);
  return (
    <IonApp>
      <AuthSync />
      <LiveUpdates />
      {role && <PasswordGate />}
      {/* Keyed by role: logging in or out remounts the router, so the previous
          role's tab stack never stays mounted (it breaks the new role's tabs). */}
      <IonReactRouter key={role ?? 'guest'}>
        <NativeBridge />
        <IonRouterOutlet>
          <Route
            path="/welcome"
            element={
              role ? (
                <Home />
              ) : (
                <Suspense fallback={<Loading />}>
                  <Welcome />
                </Suspense>
              )
            }
          />
          <Route
            path="/owner/*"
            element={
              <RequireRole roles={['owner', 'staff']}>
                <OwnerTabs />
              </RequireRole>
            }
          />
          <Route
            path="/member/*"
            element={
              <RequireRole roles={['member']}>
                <MemberTabs />
              </RequireRole>
            }
          />
          {/* Gymo team only: the console checks with the server and sends anyone else home. */}
          <Route
            path="/admin"
            element={
              <RequireRole roles={['owner', 'staff', 'member']}>
                <AdminConsole />
              </RequireRole>
            }
          />
          {/* Open to everyone, logged in or not: the app stores link to them. */}
          {(['privacy', 'terms', 'delete-account'] as const).map((path) => (
            <Route
              key={path}
              path={`/${path}`}
              element={
                <Suspense fallback={<Loading />}>
                  <LegalPage page={path === 'delete-account' ? 'deleteAccount' : path} />
                </Suspense>
              }
            />
          ))}
          <Route path="/" element={<Home />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );
}
