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
import { useIsOwner } from '../../store/session';

/** Owner-only screens: front-desk staff opening one by link land on the dashboard. */
function OwnerOnly({ children }: { children: React.ReactNode }) {
  return useIsOwner() ? children : <Navigate to="/owner/dashboard" replace />;
}

export default function OwnerTabs() {
  const { t } = useTranslation();
  const isOwner = useIsOwner();
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/owner/dashboard" element={<Dashboard />} />
        <Route path="/owner/dashboard/report" element={<OwnerOnly><Reports /></OwnerOnly>} />
        <Route path="/owner/members" element={<Members />} />
        <Route path="/owner/members/:id" element={<MemberDetail />} />
        <Route path="/owner/workouts" element={<OwnerOnly><Workouts /></OwnerOnly>} />
        <Route path="/owner/workouts/plan/:id" element={<OwnerOnly><PlanEditor /></OwnerOnly>} />
        <Route path="/owner/community" element={<Community />} />
        <Route path="/owner/more" element={<OwnerMore />} />
        <Route path="/owner/more/checkin-qr" element={<CheckInQr />} />
        <Route path="/owner/more/export" element={<OwnerOnly><ExportData /></OwnerOnly>} />
        <Route path="/owner/more/timetable" element={<OwnerOnly><TimetableEditor /></OwnerOnly>} />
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
        {isOwner && (
          <IonTabButton tab="workouts" href="/owner/workouts">
            <IonIcon icon={barbellOutline} />
            <IonLabel>{t('tabs.workouts')}</IonLabel>
          </IonTabButton>
        )}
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
