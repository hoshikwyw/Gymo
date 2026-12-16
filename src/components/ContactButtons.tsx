import { IonButton, IonIcon } from '@ionic/react';
import { callOutline, chatbubbleEllipsesOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { telLink, viberLink } from '../lib/phone';

/** One-tap Call and Viber buttons for reminding a member to renew. */
/** `onDark`: white buttons for use on a dark or coloured card. */
/** `children`: more buttons for the same row (the dashboard adds "Remind"). */
export default function ContactButtons({
  phone, size = 'small', onDark = false, children,
}: { phone: string; size?: 'small' | 'default'; onDark?: boolean; children?: React.ReactNode }) {
  const { t } = useTranslation();
  // Stop the click from also opening the list row the buttons sit in.
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div className="row contact-buttons" onClick={stop}>
      <IonButton size={size} fill="outline" color={onDark ? 'light' : undefined} href={telLink(phone)}>
        <IonIcon slot="start" icon={callOutline} />
        {t('common.call')}
      </IonButton>
      <IonButton size={size} fill="outline" color={onDark ? 'light' : 'tertiary'} href={viberLink(phone)}>
        <IonIcon slot="start" icon={chatbubbleEllipsesOutline} />
        {t('common.viber')}
      </IonButton>
      {children}
    </div>
  );
}
