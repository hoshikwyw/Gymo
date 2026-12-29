import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route } from 'react-router-dom';
import Community from '../shared/Community';
import Leaderboard from '../shared/Leaderboard';
import Notifications from '../shared/Notifications';
import MemberMe from './MemberMe';
import Today from './Today';
import Progress from './Progress';
import MemberFeedback from './MemberFeedback';
import { dumbbell, feed, person, trendUp } from '../../lib/icons';

export default function MemberTabs() {
  const { t } = useTranslation();
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/member/today" element={<Today />} />
        <Route path="/member/progress" element={<Progress />} />
        <Route path="/member/community" element={<Community />} />
        <Route path="/member/community/leaderboard" element={<Leaderboard />} />
        <Route path="/member/notifications" element={<Notifications />} />
        <Route path="/member/me" element={<MemberMe />} />
        <Route path="/member/me/feedback" element={<MemberFeedback />} />
        <Route path="/member" element={<Navigate to="/member/today" replace />} />
      </IonRouterOutlet>
      <IonTabBar slot="bottom">
        <IonTabButton tab="today" href="/member/today">
          <IonIcon icon={dumbbell} />
          <IonLabel>{t('tabs.today')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="progress" href="/member/progress">
          <IonIcon icon={trendUp} />
          <IonLabel>{t('tabs.progress')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="community" href="/member/community">
          <IonIcon icon={feed} />
          <IonLabel>{t('tabs.community')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="me" href="/member/me">
          <IonIcon icon={person} />
          <IonLabel>{t('tabs.me')}</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
}
