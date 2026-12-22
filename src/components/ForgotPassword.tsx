import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import ContactButtons from './ContactButtons';
import { IconTile } from './Tiles';
import { useSupportPhone } from '../data/queries';
import { person, personAdd, key } from '../lib/icons';

/**
 * Who gives you a one-time code: logins are phone + password with no email or SMS, so a person
 * who knows you resets it. Members ask the front desk, staff ask the owner, owners ask Gymo.
 */
export default function ForgotPassword({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: phone } = useSupportPhone();
  const rows = [
    { key: 'member', icon: person, tone: 'blue' as const },
    { key: 'staff', icon: personAdd, tone: 'purple' as const },
    { key: 'owner', icon: key, tone: 'orange' as const },
  ];

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} initialBreakpoint={0.85} breakpoints={[0, 0.85, 1]} expandToScroll={false}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{t('forgot.title')}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <p className="forgot-intro">{t('forgot.intro')}</p>
        <div className="forgot-rows">
          {rows.map((r) => (
            <div key={r.key} className="forgot-row">
              <IconTile icon={r.icon} tone={r.tone} />
              <div>
                <h3>{t(`forgot.${r.key}`)}</h3>
                <p>{t(`forgot.${r.key}Hint`)}</p>
                {r.key === 'owner' && (phone ? (
                  <>
                    <p className="txn-no forgot-phone">{phone}</p>
                    <ContactButtons phone={phone} />
                  </>
                ) : (
                  <p className="muted">{t('forgot.noSupport')}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
      </IonContent>
    </IonModal>
  );
}
