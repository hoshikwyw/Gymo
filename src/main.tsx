import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setupIonicReact } from '@ionic/react';
import { QueryClient } from '@tanstack/react-query';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Toaster, toast } from '@yusufceng1z/ding-react';

import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';
import './theme/variables.css';
import './theme/app.css';
import './theme/ios.css';

import './i18n';
import App from './App';
import EnvBadge from './components/EnvBadge';
import { CrashGuard } from './components/Mascot';
import { AppError } from './data/api';
import { chevronLeft } from './lib/icons';
import { setupMonitoring } from './lib/monitoring';
import { setupSound } from './lib/sound';
import { setupTheme, useIsDark } from './lib/theme';
import { setupPlatform } from './native';
import { useSession } from './store/session';

// People who turn on "reduce motion" in their phone settings get no page slide or sheet animations.
setupIonicReact({
  mode: 'ios',
  animated: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  backButtonIcon: chevronLeft,
});

// Ding toasts give feedback on every action: a message and a soft tone (src/lib/sound.ts).
toast.configure({ position: 'top-center' });
setupSound();

function Toasts() {
  return <Toaster position="top-center" theme={useIsDark() ? 'dark' : 'light'} />;
}

const CACHE_AGE = 3 * 24 * 60 * 60 * 1000;
const KEPT_OFFLINE = new Set([
  'members', 'user', 'gym', 'gymUsers', 'branches', 'classes', 'classSpots', 'classBookings', 'ptPackages', 'ptPacks',
  'ptSessions', 'checkIns', 'payments', 'pauses', 'plans', 'plan', 'reminders', 'staff', 'products',
  'membershipTypes', 'dayPasses', 'celebrations', 'lockers', 'lockerRentals', 'families', 'equipment',
  'notifications', 'closures', 'leads', 'feedback', 'challenges', 'badges', 'guestPasses', 'discounts', 'activity', 'missing', 'sharedAccounts',
]);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retry network hiccups once, but not app errors like "not found": they will not fix themselves.
      retry: (count, error) => !(error instanceof AppError) && count < 1,
      refetchOnWindowFocus: false,
      // Kept for the saved copy below, so the front desk can still look members up offline.
      gcTime: CACHE_AGE,
    },
  },
});

/**
 * A copy of what the front desk looks at (members, plans, classes…) is kept on the phone for three
 * days, so the app opens and works with no connection. It is tied to who is logged in: another
 * login never sees it, and logging out clears it.
 */
const persister = createSyncStoragePersister({ storage: window.localStorage, key: 'gymo-cache' });
const persistOptions = {
  persister,
  maxAge: CACHE_AGE,
  buster: useSession.getState().userId ?? 'none',
  dehydrateOptions: {
    shouldDehydrateQuery: (q: { state: { status: string }; queryKey: readonly unknown[] }) =>
      q.state.status === 'success' && KEPT_OFFLINE.has(String(q.queryKey[0])),
  },
};

setupTheme();
void setupPlatform();
void setupMonitoring();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
      // The saved copy shows at once; when online it is then refreshed, as it may be out of date.
      onSuccess={() => { if (navigator.onLine) void queryClient.invalidateQueries(); }}
    >
      <CrashGuard>
        <App />
      </CrashGuard>
      <Toasts />
      <EnvBadge />
    </PersistQueryClientProvider>
  </StrictMode>,
);
