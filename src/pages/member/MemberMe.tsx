import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import AccountSettings from '../../components/AccountSettings';
import { useGym, useMe } from '../../data/queries';

/** Member "Me" tab. Profile editing and membership card are added in Part 4. */
export default function MemberMe() {
  const { t } = useTranslation();
  const { data: me } = useMe();
  const { data: gym } = useGym();
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{t('tabs.me')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        {me && (
          <div className="hero">
            <div style={{ fontSize: 20, fontWeight: 700 }}>{me.name}</div>
            <div style={{ opacity: 0.9 }}>{gym?.name}</div>
          </div>
        )}
        <AccountSettings />
      </IonContent>
    </IonPage>
  );
}
