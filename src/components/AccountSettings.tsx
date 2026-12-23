import { IonItem, IonLabel, IonList } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import LanguageToggle from './LanguageToggle';
import SoundToggle from './SoundToggle';
import { PushToggle } from './Push';
import ThemeToggle from './ThemeToggle';
import { ChangePasswordItem } from './PasswordForm';
import { DeleteAccountItem } from './DeleteAccount';
import { IconTile, SectionHead } from './Tiles';
import { backend } from '../data/api';
import { contrast, feed, globe, info, signOut, speaker } from '../lib/icons';
import { appEnv, appVersion } from '../lib/monitoring';
import { useLogout } from '../lib/logout';
import { useSession } from '../store/session';

/** Language, appearance and sound switches, password and log out, shared by the owner "More" tab and the member "Me" tab. */
export default function AccountSettings() {
  const { t } = useTranslation();
  const logout = useLogout();
  const theme = useSession((s) => s.theme);

  return (
    <>
      <SectionHead title={t('common.settings')} />
      <IonList inset className="settings-list">
        <IonItem>
          <IconTile slot="start" icon={globe} tone="blue" />
          <IonLabel><h3>{t('common.language')}</h3></IonLabel>
          <div slot="end"><LanguageToggle /></div>
        </IonItem>
        <IonItem>
          <IconTile slot="start" icon={contrast} tone="purple" />
          <IonLabel>
            <h3>{t('theme.title')}</h3>
            <p>{t(`theme.${theme}`)}</p>
          </IonLabel>
          <div slot="end"><ThemeToggle /></div>
        </IonItem>
        <IonItem>
          <IconTile slot="start" icon={speaker} tone="green" />
          <SoundToggle />
        </IonItem>
        <PushToggle />
        {/* The offline demo keeps no passwords. */}
        {backend === 'supabase' && <ChangePasswordItem />}
      </IonList>
      <IonList inset className="settings-list">
        <IonItem routerLink="/privacy" detail>
          <IconTile slot="start" icon={info} tone="gray" />
          <IonLabel><h3>{t('legal.privacy')}</h3></IonLabel>
        </IonItem>
        <IonItem routerLink="/terms" detail>
          <IconTile slot="start" icon={feed} tone="gray" />
          <IonLabel><h3>{t('legal.terms')}</h3></IonLabel>
        </IonItem>
      </IonList>
      {/* On its own, so it is not tapped by accident. */}
      <IonList inset className="settings-list log-out">
        <IonItem button detail={false} onClick={logout}>
          <IconTile slot="start" icon={signOut} tone="red" />
          <IonLabel><h3>{t('common.logout')}</h3></IonLabel>
        </IonItem>
        <DeleteAccountItem />
      </IonList>
      <p className="app-version">
        {t('account.version', { version: appVersion })}
        {appEnv === 'staging' && ' · TEST'}
      </p>
    </>
  );
}
