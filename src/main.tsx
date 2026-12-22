import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setupIonicReact } from '@ionic/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retry network hiccups once, but not app errors like "not found": they will not fix themselves.
      retry: (count, error) => !(error instanceof AppError) && count < 1,
      refetchOnWindowFocus: false,
    },
  },
});

setupTheme();
void setupPlatform();
void setupMonitoring();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <CrashGuard>
        <App />
      </CrashGuard>
      <Toasts />
      <EnvBadge />
    </QueryClientProvider>
  </StrictMode>,
);
