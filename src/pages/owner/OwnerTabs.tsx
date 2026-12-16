import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { barbellOutline, chatbubblesOutline, ellipsisHorizontalOutline, homeOutline, peopleOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { Navigate, Route } from 'react-router-dom';
import OwnerMore from './OwnerMore';
import Dashboard from './Dashboard';
import Members from './Members';
import MemberDetail from './MemberDetail';
import Workouts from './Workouts';
import PlanEditor from './PlanEditor';
import Community from '../shared/Community';
import CheckInQr from './CheckInQr';
import ExportData from './ExportData';
import TimetableEditor from './TimetableEditor';
import Reports from './Reports';

export default function OwnerTabs() {
  const { t } = useTranslation();
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/owner/dashboard" element={<Dashboard />} />
        <Route path="/owner/dashboard/report" element={<Reports />} />
        <Route path="/owner/members" element={<Members />} />
        <Route path="/owner/members/:id" element={<MemberDetail />} />
        <Route path="/owner/workouts" element={<Workouts />} />
        <Route path="/owner/workouts/plan/:id" element={<PlanEditor />} />
        <Route path="/owner/community" element={<Community />} />
        <Route path="/owner/more" element={<OwnerMore />} />
        <Route path="/owner/more/checkin-qr" element={<CheckInQr />} />
        <Route path="/owner/more/export" element={<ExportData />} />
        <Route path="/owner/more/timetable" element={<TimetableEditor />} />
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
        <IonTabButton tab="community" href="/owner/community">
          <IonIcon icon={chatbubblesOutline} />
          <IonLabel>{t('tabs.community')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="more" href="/owner/more">
          <IonIcon icon={ellipsisHorizontalOutline} />
          <IonLabel>{t('tabs.more')}</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
}
