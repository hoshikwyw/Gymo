import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import AccountSettings from '../../components/AccountSettings';
import { useGym } from '../../data/queries';

/** Owner "More" tab. Gym settings and announcements are added in Part 3. */
export default function OwnerMore() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{t('tabs.more')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        {gym && (
          <div className="hero">
            <div style={{ fontSize: 20, fontWeight: 700 }}>{gym.name}</div>
            <div style={{ opacity: 0.9 }}>{gym.address}</div>
          </div>
        )}
        <AccountSettings />
      </IonContent>
    </IonPage>
  );
}
