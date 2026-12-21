import { IonButton, IonIcon } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { telLink, viberLink } from '../lib/phone';
import { call, chat } from '../lib/icons';

/** One-tap Call and Viber buttons for reminding a member to renew. */
/** `onDark`: white buttons for use on a dark or coloured card. */
/** `plain`: a gray Viber button, where another button in the row is the main one. */
/** `children`: more buttons for the same row (the dashboard adds "Remind"). */
export default function ContactButtons({
  phone, size = 'small', onDark = false, plain = false, children,
}: { phone: string; size?: 'small' | 'default'; onDark?: boolean; plain?: boolean; children?: React.ReactNode }) {
  const { t } = useTranslation();
  // Stop the click from also opening the list row the buttons sit in.
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div className="row contact-buttons" onClick={stop}>
      <IonButton size={size} fill="outline" color={onDark ? 'light' : undefined} href={telLink(phone)}>
        <IonIcon slot="start" icon={call} />
        {t('common.call')}
      </IonButton>
      <IonButton size={size} fill="outline" color={onDark ? 'light' : plain ? undefined : 'tertiary'} href={viberLink(phone)}>
        <IonIcon slot="start" icon={chat} />
        {t('common.viber')}
      </IonButton>
      {children}
    </div>
  );
}
