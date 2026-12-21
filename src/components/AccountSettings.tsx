import { IonButton } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import LanguageToggle from './LanguageToggle';
import SoundToggle from './SoundToggle';
import ThemeToggle from './ThemeToggle';
import { ChangePasswordButton } from './PasswordForm';
import { backend } from '../data/api';
import { useLogout } from '../lib/logout';

/** Language, appearance and sound switches, password and log out, shared by the owner "More" tab and the member "Me" tab. */
export default function AccountSettings() {
  const { t } = useTranslation();
  const logout = useLogout();

  return (
    <div className="card stack">
      <p className="card-title">{t('common.language')}</p>
      <LanguageToggle />
      <p className="card-title">{t('theme.title')}</p>
      <ThemeToggle />
      <SoundToggle />
      {/* The offline demo keeps no passwords. */}
      {backend === 'supabase' && <ChangePasswordButton />}
      <IonButton color="danger" fill="outline" expand="block" onClick={logout}>
        {t('common.logout')}
      </IonButton>
    </div>
  );
}
