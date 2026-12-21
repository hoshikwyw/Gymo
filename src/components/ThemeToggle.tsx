import { IonLabel, IonSegment, IonSegmentButton } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { toast } from '../lib/notify';
import type { ThemePreference } from '../lib/theme';
import { useSession } from '../store/session';

const OPTIONS: ThemePreference[] = ['auto', 'light', 'dark'];

/** Automatic / Light / Dark. Automatic follows the phone's own setting. */
export default function ThemeToggle() {
  const { t } = useTranslation();
  const { theme, setTheme } = useSession();
  return (
    <IonSegment
      value={theme}
      onIonChange={(e) => {
        const next = e.detail.value as ThemePreference;
        if (next === theme) return;
        setTheme(next);
        toast.success(t('toast.themeChanged'));
      }}
    >
      {OPTIONS.map((o) => (
        <IonSegmentButton key={o} value={o}>
          <IonLabel>{t(`theme.${o}`)}</IonLabel>
        </IonSegmentButton>
      ))}
    </IonSegment>
  );
}
