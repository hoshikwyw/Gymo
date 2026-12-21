import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonInputPasswordToggle, IonItem, IonLabel, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconTile } from './Tiles';
import { api } from '../data/api';
import { useMe } from '../data/queries';
import { toast, useAction } from '../lib/notify';
import { useSession } from '../store/session';
import { useLogout } from '../lib/logout';
import { eye, eyeOff, key } from '../lib/icons';

/** One new-password field with a show/hide toggle; calls onDone after the password is saved. */
function PasswordForm({ onDone }: { onDone?: () => void }) {
  const { t } = useTranslation();
  const userId = useSession((s) => s.userId);
  const { run, busy } = useAction();
  const [password, setPassword] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return void toast.warning(t('errors.weakPassword'));
    const saved = await run(() => api.changePassword(userId!, password), { success: 'toast.passwordChanged' });
    if (saved) {
      setPassword('');
      onDone?.();
    }
  };

  return (
    <form className="card" onSubmit={submit} noValidate>
      <IonInput
        label={t('password.new')} labelPlacement="stacked" type="password" autocomplete="new-password"
        helperText={t('auth.passwordHint')} value={password} onIonInput={(e) => setPassword(String(e.detail.value ?? ''))}
      >
        <IonInputPasswordToggle slot="end" showIcon={eye} hideIcon={eyeOff} />
      </IonInput>
      <IonButton type="submit" expand="block" className="ion-margin-top" disabled={busy}>
        {t('password.save')}
      </IonButton>
    </form>
  );
}

/** "Change password" row for the settings list; opens a sheet with the form. */
export function ChangePasswordItem() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IonItem button detail onClick={() => setOpen(true)}>
        <IconTile slot="start" icon={key} tone="amber" />
        <IonLabel><h3>{t('password.change')}</h3></IonLabel>
      </IonItem>
      <IonModal isOpen={open} onDidDismiss={() => setOpen(false)} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
        <IonHeader>
          <IonToolbar>
            <IonTitle>{t('password.change')}</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setOpen(false)}>{t('common.cancel')}</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent>
          <PasswordForm onDone={() => setOpen(false)} />
        </IonContent>
      </IonModal>
    </>
  );
}

/**
 * After the front desk reset someone's password they log in with a one-time code; this full-screen
 * sheet stays until they choose their own password (or log out). The server keeps the same rule:
 * the flag only clears once the password really changed.
 */
export function PasswordGate() {
  const { t } = useTranslation();
  const { data: me } = useMe();
  const logout = useLogout();
  const open = !!me?.mustChangePassword;
  return (
    <IonModal isOpen={open} canDismiss={!open} className="password-gate" aria-labelledby="gate-title">
      <IonContent className="ion-padding">
        <div className="gate-body">
          <IonIcon icon={key} color="primary" className="gate-icon" aria-hidden="true" />
          <h1 id="gate-title">{t('password.forcedTitle')}</h1>
          <p className="muted">{t('password.forcedHint')}</p>
          <PasswordForm />
          <IonButton fill="clear" color="medium" expand="block" onClick={logout}>
            {t('common.logout')}
          </IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
