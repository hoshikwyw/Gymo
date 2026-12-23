import {
  IonApp, IonButton, IonContent, IonIcon, IonInput, IonInputPasswordToggle, IonPage, IonRouterOutlet,
} from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Toaster } from '@yusufceng1z/ding-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Logo } from '@gymo/components/Brand';
import LanguageToggle from '@gymo/components/LanguageToggle';
import { ErrorState, LoadingState } from '@gymo/components/Mascot';
import { AppError, api } from '@gymo/data/api';
import { call, eye, eyeOff, key } from '@gymo/lib/icons';
import { useIsDark } from '@gymo/lib/theme';
import { toast, useAction } from '@gymo/lib/notify';
import { useSession } from '@gymo/store/session';
import { adminApi } from './adminApi';
import AdminConsole from './pages/AdminConsole';
import { useIsGymoAdmin } from './queries';

/**
 * The Gymo team's own web app. Separate from the gym app, at its own address: gym owners,
 * staff and members never download it. Anyone who is not a Gymo admin is logged straight out.
 */
export default function AdminApp() {
  return (
    <IonApp>
      <AuthSync />
      <IonReactRouter>
        <IonRouterOutlet>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Guard />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );
}

/** Action toasts, in the light or dark look the app is in. */
export function Toasts() {
  return <Toaster position="top-center" theme={useIsDark() ? 'dark' : 'light'} />;
}

/** Logs out here too when the server session ends (expired, or logged out somewhere else). */
function AuthSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const signOut = () => {
      if (!useSession.getState().userId) return;
      useSession.getState().logout();
      qc.clear();
    };
    void api.restore().then((user) => { if (user === null) signOut(); }, () => {});
    return api.onSignedOut(signOut);
  }, [qc]);
  return null;
}

function useLogout() {
  const qc = useQueryClient();
  return async () => {
    try {
      await api.logout();
    } finally {
      useSession.getState().logout();
      qc.clear();
    }
  };
}

/** The console, for Gymo admins only. The server checks every call as well. */
function Guard() {
  const userId = useSession((s) => s.userId);
  const { data: isAdmin, isPending, isError, refetch } = useIsGymoAdmin();
  const { t } = useTranslation();
  const logout = useLogout();
  const out = () => void logout().then(() => toast.success(t('toast.loggedOut')));
  // Someone who is not on the team: log them out without showing anything.
  useEffect(() => {
    if (userId && isAdmin === false) void logout();
  }, [userId, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!userId) return <Navigate to="/login" replace />;
  if (isError) return <IonPage><IonContent><ErrorState onRetry={() => void refetch()} /></IonContent></IonPage>;
  if (isPending || !isAdmin) return <IonPage><IonContent><LoadingState /></IonContent></IonPage>;
  return <AdminConsole onLogout={out} />;
}

function LoginPage() {
  const { t, i18n } = useTranslation();
  const userId = useSession((s) => s.userId);
  const login = useSession((s) => s.login);
  const { run, busy } = useAction();
  const [form, setForm] = useState({ phone: '', password: '' });
  const set = (key: keyof typeof form) => (e: CustomEvent) => setForm((f) => ({ ...f, [key]: String(e.detail.value ?? '') }));

  if (userId) return <Navigate to="/" replace />;

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (!form.phone.trim() || !form.password) return void toast.warning(t('errors.required'));
    const user = await run(
      async () => {
        const u = await api.login(form.phone, form.password);
        // Ask the server before showing anything. Only team members stay logged in.
        let admin = false;
        try {
          admin = await adminApi.isGymoAdmin(u.id);
        } finally {
          if (!admin) await api.logout();
        }
        if (!admin) throw new AppError('admin.login.notAdmin');
        return u;
      },
      { loading: 'toast.working', success: (u) => i18n.t('toast.welcome', { name: u.name }) },
    );
    if (user) login(user);
  };

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className="admin-login">
          <div className="admin-login-bar">
            <h1><Logo size={26} /></h1>
            <LanguageToggle />
          </div>
          <h2>{t('admin.login.title')}</h2>
          <p className="muted">{t('admin.login.hint')}</p>
          <form className="auth-form" onSubmit={submit} noValidate>
            <div className="form-group">
              <IonInput
                label={t('auth.phone')} labelPlacement="stacked" type="tel" inputmode="tel" autocomplete="tel"
                placeholder="09 xxx xxx xxx" value={form.phone} onIonInput={set('phone')}
              >
                <IonIcon slot="start" icon={call} aria-hidden="true" />
              </IonInput>
              <IonInput
                label={t('auth.password')} labelPlacement="stacked" type="password" autocomplete="current-password"
                value={form.password} onIonInput={set('password')}
              >
                <IonIcon slot="start" icon={key} aria-hidden="true" />
                <IonInputPasswordToggle slot="end" showIcon={eye} hideIcon={eyeOff} />
              </IonInput>
            </div>
            <IonButton type="submit" expand="block" disabled={busy}>{t('admin.login.submit')}</IonButton>
          </form>
        </div>
      </IonContent>
    </IonPage>
  );
}
