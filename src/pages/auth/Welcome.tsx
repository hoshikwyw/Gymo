import {
  IonAvatar, IonBadge, IonButton, IonContent, IonInput, IonItem, IonLabel, IonList, IonPage,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LanguageToggle from '../../components/LanguageToggle';
import { api } from '../../data/api';
import { useDemoUsers } from '../../data/queries';
import type { User } from '../../data/types';
import { toast, useAction } from '../../lib/notify';
import { useSession } from '../../store/session';
import i18n from '../../i18n';

export default function Welcome() {
  const { t } = useTranslation();
  const login = useSession((s) => s.login);
  const { data: users = [] } = useDemoUsers();
  const { run, busy } = useAction();
  const [form, setForm] = useState({ code: '', name: '', phone: '' });

  // Logging in changes the role, which remounts the router (see App.tsx); /welcome then redirects home.
  const enter = (user: User) => {
    window.history.replaceState(null, '', user.role === 'owner' ? '/owner/dashboard' : '/member/today');
    login(user);
  };

  const demoLogin = (user: User) => {
    toast.success(i18n.t('toast.welcome', { name: user.name }));
    enter(user);
  };

  const join = async () => {
    if (!form.code.trim() || !form.name.trim() || !form.phone.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const user = await run(
      async () => {
        const u = await api.joinGym(form);
        const gym = await api.getGym(u.gymId);
        return { u, gym };
      },
      { loading: 'toast.working', success: ({ gym }) => i18n.t('toast.joined', { gym: gym.name }) },
    );
    if (user) enter(user.u);
  };

  const owners = users.filter((u) => u.role === 'owner');
  const members = users.filter((u) => u.role === 'member').slice(0, 4);

  return (
    <IonPage>
      <IonContent fullscreen className="ion-padding-vertical">
        <div style={{ textAlign: 'center', padding: '32px 16px 8px' }}>
          <div className="gymo-logo">
            <img src="/favicon.svg" alt="" />
            Gymo
          </div>
          <p className="muted" style={{ marginTop: 8 }}>{t('app.slogan')}</p>
        </div>

        <div className="pad">
          <LanguageToggle />
        </div>

        <h2 className="section-title">{t('auth.joinTitle')}</h2>
        <p className="muted pad" style={{ marginTop: 0 }}>{t('auth.joinHint')}</p>
        <div className="card">
          <IonInput
            label={t('auth.code')}
            labelPlacement="stacked"
            placeholder="POWER1"
            value={form.code}
            autocapitalize="characters"
            onIonInput={(e) => setForm({ ...form, code: String(e.detail.value ?? '') })}
          />
          <IonInput
            label={t('auth.name')}
            labelPlacement="stacked"
            value={form.name}
            onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })}
          />
          <IonInput
            label={t('auth.phone')}
            labelPlacement="stacked"
            type="tel"
            inputmode="tel"
            placeholder="09 xxx xxx xxx"
            value={form.phone}
            onIonInput={(e) => setForm({ ...form, phone: String(e.detail.value ?? '') })}
          />
          <IonButton expand="block" className="ion-margin-top" disabled={busy} onClick={join}>
            {t('auth.join')}
          </IonButton>
        </div>

        <h2 className="section-title">{t('auth.demoTitle')}</h2>
        <p className="muted pad" style={{ marginTop: 0 }}>{t('auth.demoHint')}</p>
        <IonList inset>
          {[...owners, ...members].map((u) => (
            <IonItem key={u.id} button detail onClick={() => demoLogin(u)}>
              <IonAvatar slot="start" className="initials">{u.name.slice(0, 1)}</IonAvatar>
              <IonLabel>
                <h3>{u.name}</h3>
                <p>{u.phone}</p>
              </IonLabel>
              <IonBadge slot="end" color={u.role === 'owner' ? 'secondary' : 'primary'}>
                {u.role === 'owner' ? t('auth.owner') : t('auth.member')}
              </IonBadge>
            </IonItem>
          ))}
        </IonList>

        <div className="ion-text-center">
          <IonButton
            fill="clear"
            size="small"
            color="medium"
            disabled={busy}
            onClick={() => run(api.resetDemo, { success: 'toast.demoReset' })}
          >
            {t('auth.resetDemo')}
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  );
}
