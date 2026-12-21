import { IonIcon, IonSegment, IonSegmentButton } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { contrast, moon, sun } from '../lib/icons';
import { toast } from '../lib/notify';
import type { ThemePreference } from '../lib/theme';
import { useSession } from '../store/session';

const OPTIONS: [ThemePreference, string][] = [['auto', contrast], ['light', sun], ['dark', moon]];

/**
 * Automatic / Light / Dark, as icons. Automatic follows the phone's own setting.
 * Show the name of the chosen one next to it.
 */
export default function ThemeToggle() {
  const { t } = useTranslation();
  const { theme, setTheme } = useSession();
  return (
    <IonSegment
      aria-label={t('theme.title')}
      value={theme}
      onIonChange={(e) => {
        const next = e.detail.value as ThemePreference;
        if (next === theme) return;
        setTheme(next);
        toast.success(t('toast.themeChanged'));
      }}
    >
      {OPTIONS.map(([o, icon]) => (
        <IonSegmentButton key={o} value={o} aria-label={t(`theme.${o}`)}>
          <IonIcon icon={icon} aria-hidden="true" />
        </IonSegmentButton>
      ))}
    </IonSegment>
  );
}
