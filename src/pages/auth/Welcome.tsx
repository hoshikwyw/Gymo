import {
  IonBadge, IonButton, IonContent, IonIcon, IonInput, IonInputPasswordToggle, IonItem, IonLabel, IonList, IonPage,
  IonSegment, IonSegmentButton, useIonRouter,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Logo } from '../../components/Brand';
import LanguageToggle from '../../components/LanguageToggle';
import TextSizeToggle from '../../components/TextSizeToggle';
import { Mascot } from '../../components/Mascot';
import { api, backend } from '../../data/api';
import { useDemoUsers } from '../../data/queries';
import type { User } from '../../data/types';
import { toast, useAction } from '../../lib/notify';
import { call, dumbbell, eye, eyeOff, gift, key, person, qr } from '../../lib/icons';
import { isMyanmarMobile } from '../../lib/phone';
import { homePath, useSession } from '../../store/session';
import i18n from '../../i18n';
import UserAvatar from '../../components/UserAvatar';
import ForgotPassword from '../../components/ForgotPassword';

type Mode = 'login' | 'join' | 'create';

const empty = { code: '', gymName: '', name: '', phone: '', password: '', ref: '' };

/** Links can open a tab and fill the gym code: /welcome?mode=create (the website's "Start free"),
 *  /welcome?mode=join&code=POWER1 (a gym's invite link), and a friend's code: …&ref=K7Q2MP. */
const linkParams = () => {
  const q = new URLSearchParams(window.location.search);
  const code = (q.get('code') ?? '').trim().toUpperCase().slice(0, 12);
  const ref = (q.get('ref') ?? '').trim().toUpperCase().slice(0, 6);
  const asked = q.get('mode');
  const mode: Mode = asked === 'create' || asked === 'join' ? asked : code ? 'join' : 'login';
  return { mode, code, ref };
};

export default function Welcome() {
  const { t } = useTranslation();
  const login = useSession((s) => s.login);
  const { data: users = [] } = useDemoUsers();
  const { run, busy } = useAction();
  const [mode, setMode] = useState<Mode>(() => linkParams().mode);
  const [forgot, setForgot] = useState(false);
  const router = useIonRouter();
  const [form, setForm] = useState(() => ({ ...empty, code: linkParams().code, ref: linkParams().ref }));

  const set = (field: keyof typeof empty) => (e: CustomEvent<{ value?: string | null }>) =>
    setForm((f) => ({ ...f, [field]: String(e.detail.value ?? '') }));

  // Logging in changes the role, which remounts the router (see App.tsx); /welcome then redirects home.
  const enter = (user: User) => {
    window.history.replaceState(null, '', homePath(user.role));
    login(user);
  };

  /** Checks the form before anything is sent, so mistakes show at once and no account is half made. */
  const valid = () => {
    const needed = { login: ['phone', 'password'], join: ['code', 'name', 'phone', 'password'], create: ['gymName', 'name', 'phone', 'password'] }[mode];
    if (needed.some((f) => !form[f as keyof typeof empty].trim())) return toast.warning(t('errors.required')), false;
    if (!isMyanmarMobile(form.phone)) return toast.warning(t('errors.phoneInvalid')), false;
    if (mode !== 'login' && form.password.length < 8) return toast.warning(t('errors.weakPassword')), false;
    return true;
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || !valid()) return;
    if (mode === 'login') {
      const user = await run(() => api.login(form.phone, form.password), {
        loading: 'toast.working',
        success: (u) => i18n.t('toast.welcome', { name: u.name }),
      });
      if (user) enter(user);
    } else if (mode === 'join') {
      const res = await run(
        async () => {
          const user = await api.joinGym(form);
          return { user, gym: await api.getGym(user.gymId) };
        },
        { loading: 'toast.working', success: ({ gym }) => i18n.t('toast.joined', { gym: gym.name }) },
      );
      if (res) enter(res.user);
    } else {
      const res = await run(
        async () => {
          const user = await api.createGym(form);
          return { user, gym: await api.getGym(user.gymId) };
        },
        { loading: 'toast.working', success: ({ gym }) => i18n.t('toast.gymCreated', { gym: gym.name, code: gym.joinCode }) },
      );
      if (res) enter(res.user);
    }
  };

  const demoLogin = (user: User) => {
    toast.success(i18n.t('toast.welcome', { name: user.name }));
    enter(user);
  };

  const owners = users.filter((u) => u.role === 'owner');
  const staff = users.filter((u) => u.role === 'staff').slice(0, 1);
  const members = users.filter((u) => u.role === 'member').slice(0, 4);

  return (
    <IonPage>
      <IonContent fullscreen className="welcome">
        <header className="welcome-hero">
          <div className="welcome-inner">
            <div className="welcome-bar">
              <h1><Logo size={26} /></h1>
              <LanguageToggle />
            </div>
            <p className="welcome-slogan">{t('app.slogan')}</p>
            <Mascot pose={mode === 'login' ? 'wave' : 'welcome'} height={176} />
          </div>
        </header>

        <div className="welcome-sheet">
        <div className="welcome-inner">
        {/* Text size first, so anyone can read the rest of the screen. */}
        <div className="pad welcome-text-size">
          <span>{t('textSize.title')}</span>
          <TextSizeToggle />
        </div>
        <div className="pad">
          <IonSegment className="welcome-mode" value={mode} onIonChange={(e) => setMode(e.detail.value as Mode)}>
            <IonSegmentButton value="login"><IonLabel>{t('auth.tabLogin')}</IonLabel></IonSegmentButton>
            <IonSegmentButton value="join"><IonLabel>{t('auth.tabJoin')}</IonLabel></IonSegmentButton>
            <IonSegmentButton value="create"><IonLabel>{t('auth.tabCreate')}</IonLabel></IonSegmentButton>
          </IonSegment>
        </div>

        <h2 className="section-title">
          {t(mode === 'login' ? 'auth.loginTitle' : mode === 'join' ? 'auth.joinTitle' : 'auth.createTitle')}
        </h2>
        <p className="muted pad" style={{ marginTop: 0 }}>
          {t(mode === 'login' ? 'auth.loginHint' : mode === 'join' ? 'auth.joinHint' : 'auth.createHint')}
        </p>

        <form className="auth-form" onSubmit={submit} noValidate>
          {/* iOS inset grouped form: fields in one rounded group with hairlines, button below. */}
          <div className="form-group">
          {mode === 'join' && (
            <IonInput
              label={t('auth.code')} labelPlacement="stacked" placeholder="POWER1" autocapitalize="characters"
              // A code, not a word: no red spelling underline under POWER1.
              // (Ionic already leaves autocorrect and autofill off unless asked.)
              spellcheck={false}
              value={form.code} onIonInput={set('code')}
            >
              <IonIcon slot="start" icon={qr} aria-hidden="true" />
            </IonInput>
          )}
          {mode === 'create' && (
            <IonInput label={t('auth.gymName')} labelPlacement="stacked" value={form.gymName} onIonInput={set('gymName')}>
              <IonIcon slot="start" icon={dumbbell} aria-hidden="true" />
            </IonInput>
          )}
          {mode !== 'login' && (
            <IonInput label={t('auth.name')} labelPlacement="stacked" autocomplete="name" value={form.name} onIonInput={set('name')}>
              <IonIcon slot="start" icon={person} aria-hidden="true" />
            </IonInput>
          )}
          <IonInput
            label={t('auth.phone')} labelPlacement="stacked" type="tel" inputmode="tel" autocomplete="tel"
            placeholder="09 xxx xxx xxx" value={form.phone} onIonInput={set('phone')}
          >
            <IonIcon slot="start" icon={call} aria-hidden="true" />
          </IonInput>
          <IonInput
            label={t('auth.password')} labelPlacement="stacked" type="password"
            autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
            helperText={mode === 'login' ? undefined : t('auth.passwordHint')}
            value={form.password} onIonInput={set('password')}
          >
            <IonIcon slot="start" icon={key} aria-hidden="true" />
            <IonInputPasswordToggle slot="end" showIcon={eye} hideIcon={eyeOff} />
          </IonInput>
          {mode === 'join' && (
            <IonInput
              label={t('referral.friendCode')} labelPlacement="stacked" placeholder="K7Q2MP" autocapitalize="characters"
              spellcheck={false} maxlength={6} helperText={t('referral.friendCodeHint')}
              value={form.ref} onIonInput={set('ref')}
            >
              <IonIcon slot="start" icon={gift} aria-hidden="true" />
            </IonInput>
          )}
          </div>
          <IonButton type="submit" expand="block" disabled={busy}>
            {t(mode === 'login' ? 'auth.login' : mode === 'join' ? 'auth.join' : 'auth.create')}
          </IonButton>
          {mode === 'login' && backend === 'supabase' && (
            <IonButton fill="clear" size="small" className="forgot-link" onClick={() => setForgot(true)}>
              {t('forgot.link')}
            </IonButton>
          )}
        </form>

        {backend === 'demo' && (
          <>
            <h2 className="section-title">{t('auth.demoTitle')}</h2>
            <p className="muted pad" style={{ marginTop: 0 }}>{t('auth.demoHint')}</p>
            <IonList inset>
              {[...owners, ...staff, ...members].map((u) => (
                <IonItem key={u.id} button detail onClick={() => demoLogin(u)}>
                  <UserAvatar slot="start" id={u.id} />
                  <IonLabel>
                    <h3>{u.name}</h3>
                    <p>{u.phone}</p>
                  </IonLabel>
                  <IonBadge slot="end" color={u.role === 'member' ? 'primary' : u.role === 'owner' ? 'secondary' : 'tertiary'}>
                    {t(`auth.${u.role}`)}
                  </IonBadge>
                </IonItem>
              ))}
            </IonList>

            <div className="ion-text-center">
              <IonButton
                fill="clear" size="small" color="medium" disabled={busy}
                onClick={() => run(api.resetDemo, { success: 'toast.demoReset' })}
              >
                {t('auth.resetDemo')}
              </IonButton>
            </div>
          </>
        )}
        <p className="legal-links">
          <a href="/privacy" onClick={(e) => { e.preventDefault(); router.push('/privacy'); }}>{t('legal.privacy')}</a>
          <a href="/terms" onClick={(e) => { e.preventDefault(); router.push('/terms'); }}>{t('legal.terms')}</a>
        </p>
        </div>
        </div>
        <ForgotPassword isOpen={forgot} onClose={() => setForgot(false)} />
      </IonContent>
    </IonPage>
  );
}
