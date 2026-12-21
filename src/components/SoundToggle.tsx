import { IonToggle } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { toast } from '../lib/notify';
import { useSession } from '../store/session';

/** Turns the tone of the toasts on or off. The toast after turning it on plays the tone, as a preview. */
export default function SoundToggle() {
  const { t } = useTranslation();
  const { sound, setSound } = useSession();
  return (
    <IonToggle
      className="sound-toggle"
      checked={sound}
      justify="space-between"
      onIonChange={(e) => {
        const next = e.detail.checked;
        if (next === sound) return;
        setSound(next);
        toast.success(t(next ? 'sound.on' : 'sound.off'));
      }}
    >
      <h3>{t('sound.title')}</h3>
      <p>{t('sound.hint')}</p>
    </IonToggle>
  );
}
