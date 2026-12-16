import { IonApp, IonRouterOutlet, IonSpinner, useIonRouter } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api } from './data/api';
import { useLiveUpdates } from './data/live';
import { PasswordGate } from './components/PasswordForm';
import { handleAndroidBack, hideSplash } from './native';
import { useSession } from './store/session';

// Each role's screens load on demand: a member's phone never downloads the owner screens.
const Welcome = lazy(() => import('./pages/auth/Welcome'));
const OwnerTabs = lazy(() => import('./pages/owner/OwnerTabs'));
const MemberTabs = lazy(() => import('./pages/member/MemberTabs'));

const Loading = () => (
  <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
    <IonSpinner color="primary" />
  </div>
);

/** Sends each user to the screens for their role. */
function Home() {
  const role = useSession((s) => s.role);
  if (role === 'owner') return <Navigate to="/owner/dashboard" replace />;
  if (role === 'member') return <Navigate to="/member/today" replace />;
  return <Navigate to="/welcome" replace />;
}

/** Blocks a role's screens unless that role is logged in. */
function RequireRole({ role, children }: { role: 'owner' | 'member'; children: React.ReactNode }) {
  const current = useSession((s) => s.role);
  return current === role ? <Suspense fallback={<Loading />}>{children}</Suspense> : <Navigate to="/" replace />;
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
              <RequireRole role="owner">
                <OwnerTabs />
              </RequireRole>
            }
          />
          <Route
            path="/member/*"
            element={
              <RequireRole role="member">
                <MemberTabs />
              </RequireRole>
            }
          />
          <Route path="/" element={<Home />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );
}
