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
      <p className="card-title">{t('sound.title')}</p>
      <p className="muted">{t('sound.hint')}</p>
    </IonToggle>
  );
}
