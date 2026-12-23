import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setupIonicReact } from '@ionic/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@yusufceng1z/ding-react';

import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';
import '@gymo/theme/variables.css';
import '@gymo/theme/app.css';
import '@gymo/theme/ios.css';
import './admin.css';

import i18n from '@gymo/i18n';
import EnvBadge from '@gymo/components/EnvBadge';
import { CrashGuard } from '@gymo/components/Mascot';
import { AppError } from '@gymo/data/api';
import { addToDemoSeed } from '@gymo/data/mockApi';
import { chevronLeft } from '@gymo/lib/icons';
import { setupSound } from '@gymo/lib/sound';
import { setupTheme } from '@gymo/lib/theme';
import AdminApp, { Toasts } from './AdminApp';
import { addOtherGyms } from './demoGyms';
import en from './i18n/en';
import my from './i18n/my';

// The admin text lives only in this app, under "admin.".
i18n.addResourceBundle('en', 'translation', { admin: en }, true, true);
i18n.addResourceBundle('my', 'translation', { admin: my }, true, true);

// The offline demo shows nine more gyms, so the console has something to look after. The same test as
// src/data/supabase.ts, written on the build settings so a live build leaves the demo gyms out.
if (!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)) addToDemoSeed(addOtherGyms);

setupIonicReact({
  mode: 'ios',
  animated: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  backButtonIcon: chevronLeft,
});

toast.configure({ position: 'top-center' });
setupSound();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof AppError) && count < 1,
      refetchOnWindowFocus: false,
    },
  },
});

setupTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <CrashGuard>
        <AdminApp />
      </CrashGuard>
      <Toasts />
      <EnvBadge />
    </QueryClientProvider>
  </StrictMode>,
);
