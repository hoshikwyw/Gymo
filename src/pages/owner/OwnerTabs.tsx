import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { barbellOutline, ellipsisHorizontalOutline, homeOutline, peopleOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { Navigate, Route } from 'react-router-dom';
import Placeholder from '../../components/Placeholder';
import OwnerMore from './OwnerMore';
import Dashboard from './Dashboard';
import Members from './Members';
import MemberDetail from './MemberDetail';

export default function OwnerTabs() {
  const { t } = useTranslation();
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/owner/dashboard" element={<Dashboard />} />
        <Route path="/owner/members" element={<Members />} />
        <Route path="/owner/members/:id" element={<MemberDetail />} />
        <Route path="/owner/workouts" element={<Placeholder title={t('tabs.workouts')} />} />
        <Route path="/owner/more" element={<OwnerMore />} />
        <Route path="/owner" element={<Navigate to="/owner/dashboard" replace />} />
      </IonRouterOutlet>
      <IonTabBar slot="bottom">
        <IonTabButton tab="dashboard" href="/owner/dashboard">
          <IonIcon icon={homeOutline} />
          <IonLabel>{t('tabs.dashboard')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="members" href="/owner/members">
          <IonIcon icon={peopleOutline} />
          <IonLabel>{t('tabs.members')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="workouts" href="/owner/workouts">
          <IonIcon icon={barbellOutline} />
          <IonLabel>{t('tabs.workouts')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="more" href="/owner/more">
          <IonIcon icon={ellipsisHorizontalOutline} />
          <IonLabel>{t('tabs.more')}</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
}
