import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CheckIn, User } from '../data/types';
import UserAvatar from './UserAvatar';

const clock = (d: Date, lang: string, seconds = false) =>
  d.toLocaleTimeString(lang === 'my' ? 'my-MM' : 'en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }) });

/**
 * Today's check-in, to show the front desk: the member's photo and name, when they checked in, and a
 * clock that ticks every second with a moving band, so a screenshot sent by a friend gives itself away.
 */
export default function CheckInPass({ me, gymName, checkIn, isOpen, onClose }: {
  me: User; gymName?: string; checkIn?: CheckIn; isOpen: boolean; onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{t('today.passTitle')}</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="checkin-pass" data-testid="checkin-pass">
          <div className="checkin-pass-band" aria-hidden="true" />
          <UserAvatar id={me.id} avatar={me.avatar} size={120} />
          <h2>{me.name}</h2>
          {gymName && <p className="checkin-pass-gym">{gymName}</p>}
          {checkIn && <p className="checkin-pass-at">{t('today.passAt', { time: clock(new Date(checkIn.at), i18n.language) })}</p>}
          <div className="checkin-pass-clock" aria-label={clock(now, i18n.language)}>{clock(now, i18n.language, true)}</div>
        </div>
        <p className="muted" style={{ textAlign: 'center' }}>{t('today.passHint')}</p>
      </IonContent>
    </IonModal>
  );
}
