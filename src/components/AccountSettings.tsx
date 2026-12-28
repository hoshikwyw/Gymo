import { IonItem, IonLabel, IonList, useIonAlert } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import LanguageToggle from './LanguageToggle';
import SoundToggle from './SoundToggle';
import { PushToggle } from './Push';
import ThemeToggle from './ThemeToggle';
import TextSizeToggle from './TextSizeToggle';
import { ChangePasswordItem } from './PasswordForm';
import { DeleteAccountItem } from './DeleteAccount';
import { IconTile, SectionHead, type Tone } from './Tiles';
import type { ReactNode } from 'react';
import { backend } from '../data/api';
import { contrast, feed, globe, info, signOut, speaker, textSize as textSizeIcon } from '../lib/icons';
import { appEnv, appVersion } from '../lib/monitoring';
import { useLogout } from '../lib/logout';
import { useMyOutbox } from '../lib/outbox';
import { useSession } from '../store/session';

/**
 * A setting with its switch beside it; with large text there is no room, so the switch goes under the name.
 */
function SettingRow({ icon, tone, title, hint, control }: { icon: string; tone: Tone; title: string; hint?: string; control: ReactNode }) {
  const big = (useSession((s) => s.textSize) ?? 'normal') !== 'normal';
  return (
    <IonItem className={big ? 'setting-stacked' : undefined}>
      <IconTile slot="start" icon={icon} tone={tone} />
      <IonLabel className={big ? 'ion-text-wrap' : undefined}>
        <h3>{title}</h3>
        {hint && <p>{hint}</p>}
        {big && <div className="setting-control">{control}</div>}
      </IonLabel>
      {!big && <div slot="end">{control}</div>}
    </IonItem>
  );
}

/** Language, appearance and sound switches, password and log out, shared by the owner "More" tab and the member "Me" tab. */
export default function AccountSettings() {
  const { t } = useTranslation();
  const logout = useLogout();
  const theme = useSession((s) => s.theme);
  const textSize = useSession((s) => s.textSize) ?? 'normal';
  const [presentAlert] = useIonAlert();
  const waiting = useMyOutbox().filter((i) => !i.failed).length;

  // Front-desk actions saved offline stay on this phone and send when the same person logs in again.
  const askLogout = () => (waiting === 0 ? logout() : presentAlert({
    header: t('offline.logoutTitle'),
    message: t('offline.logoutAsk', { count: waiting }),
    buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('common.logout'), role: 'destructive', handler: logout }],
  }));

  return (
    <>
      <SectionHead title={t('common.settings')} />
      <IonList inset className="settings-list">
        <SettingRow icon={globe} tone="blue" title={t('common.language')} control={<LanguageToggle />} />
        <SettingRow icon={textSizeIcon} tone="orange" title={t('textSize.title')} hint={t(`textSize.${textSize}`)} control={<TextSizeToggle />} />
        <SettingRow icon={contrast} tone="purple" title={t('theme.title')} hint={t(`theme.${theme}`)} control={<ThemeToggle />} />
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
        <IonItem button detail={false} onClick={askLogout}>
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
