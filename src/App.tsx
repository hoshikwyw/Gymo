import { IonApp, IonRouterOutlet } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Navigate, Route } from 'react-router-dom';
import { useSession } from './store/session';
import Welcome from './pages/auth/Welcome';
import OwnerTabs from './pages/owner/OwnerTabs';
import MemberTabs from './pages/member/MemberTabs';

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
  return current === role ? <>{children}</> : <Navigate to="/" replace />;
}

export default function App() {
  const role = useSession((s) => s.role);
  return (
    <IonApp>
      {/* Keyed by role: logging in or out remounts the router, so the previous
          role's tab stack never stays mounted (it breaks the new role's tabs). */}
      <IonReactRouter key={role ?? 'guest'}>
        <IonRouterOutlet>
          <Route path="/welcome" element={role ? <Home /> : <Welcome />} />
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
