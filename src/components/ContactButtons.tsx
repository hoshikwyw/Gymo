import { IonButton, IonIcon } from '@ionic/react';
import { callOutline, chatbubbleEllipsesOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { telLink, viberLink } from '../lib/phone';

/** One-tap Call and Viber buttons for reminding a member to renew. */
export default function ContactButtons({ phone, size = 'small' }: { phone: string; size?: 'small' | 'default' }) {
  const { t } = useTranslation();
  // Stop the click from also opening the list row the buttons sit in.
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div className="row contact-buttons" onClick={stop}>
      <IonButton size={size} fill="outline" href={telLink(phone)}>
        <IonIcon slot="start" icon={callOutline} />
        {t('common.call')}
      </IonButton>
      <IonButton size={size} fill="outline" color="tertiary" href={viberLink(phone)}>
        <IonIcon slot="start" icon={chatbubbleEllipsesOutline} />
        {t('common.viber')}
      </IonButton>
    </div>
  );
}
