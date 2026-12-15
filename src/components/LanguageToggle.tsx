import { IonSegment, IonSegmentButton, IonLabel } from '@ionic/react';
import { useSession } from '../store/session';
import { toast } from '../lib/notify';
import i18n, { type Lang } from '../i18n';

/** English / Burmese switch. Shown on the welcome screen and in settings. */
export default function LanguageToggle() {
  const { lang, setLang } = useSession();
  return (
    <IonSegment
      value={lang}
      onIonChange={(e) => {
        const next = e.detail.value as Lang;
        if (next === lang) return;
        setLang(next);
        toast.success(i18n.t('toast.languageChanged'));
      }}
    >
      <IonSegmentButton value="en">
        <IonLabel>English</IonLabel>
      </IonSegmentButton>
      <IonSegmentButton value="my">
        <IonLabel>မြန်မာ</IonLabel>
      </IonSegmentButton>
    </IonSegment>
  );
}
