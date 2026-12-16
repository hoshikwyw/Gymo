import { IonButton } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import LanguageToggle from './LanguageToggle';
import { api } from '../data/api';
import { useSession } from '../store/session';
import { toast } from '../lib/notify';

/** Language switch and log out, shared by the owner "More" tab and the member "Me" tab. */
export default function AccountSettings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const logout = useSession((s) => s.logout);

  return (
    <div className="card stack">
      <p className="card-title">{t('common.language')}</p>
      <LanguageToggle />
      <IonButton
        color="danger"
        fill="outline"
        expand="block"
        onClick={() => {
          // Set the URL first: logging out remounts the router, which reads it (see App.tsx).
          window.history.replaceState(null, '', '/welcome');
          logout();
          qc.clear();
          void api.logout();
          toast.info(t('toast.loggedOut'));
        }}
      >
        {t('common.logout')}
      </IonButton>
    </div>
  );
}
