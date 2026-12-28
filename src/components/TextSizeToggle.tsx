import { IonSegment, IonSegmentButton } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { toast } from '../lib/notify';
import { TEXT_SIZES, type TextSize } from '../lib/theme';
import { useSession } from '../store/session';

/** Standard / Large / Largest text, shown as a small, middle and big "A". The setting is kept on this phone. */
export default function TextSizeToggle() {
  const { t } = useTranslation();
  const { textSize, setTextSize } = useSession();
  return (
    <IonSegment
      className="text-size-toggle"
      aria-label={t('textSize.title')}
      value={textSize ?? 'normal'}
      onIonChange={(e) => {
        const next = e.detail.value as TextSize;
        if (next === textSize) return;
        setTextSize(next);
        toast.success(t('textSize.changed'));
      }}
    >
      {TEXT_SIZES.map((s) => (
        <IonSegmentButton key={s} value={s} aria-label={t(`textSize.${s}`)}>
          <span className={`text-size-a ${s}`} aria-hidden="true">A</span>
        </IonSegmentButton>
      ))}
    </IonSegment>
  );
}
