import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { flameOutline, peopleCircleOutline, personOutline, trendingUpOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { Navigate, Route } from 'react-router-dom';
import Placeholder from '../../components/Placeholder';
import MemberMe from './MemberMe';
import Today from './Today';
import Progress from './Progress';

export default function MemberTabs() {
  const { t } = useTranslation();
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/member/today" element={<Today />} />
        <Route path="/member/progress" element={<Progress />} />
        <Route path="/member/community" element={<Placeholder title={t('tabs.community')} />} />
        <Route path="/member/me" element={<MemberMe />} />
        <Route path="/member" element={<Navigate to="/member/today" replace />} />
      </IonRouterOutlet>
      <IonTabBar slot="bottom">
        <IonTabButton tab="today" href="/member/today">
          <IonIcon icon={flameOutline} />
          <IonLabel>{t('tabs.today')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="progress" href="/member/progress">
          <IonIcon icon={trendingUpOutline} />
          <IonLabel>{t('tabs.progress')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="community" href="/member/community">
          <IonIcon icon={peopleCircleOutline} />
          <IonLabel>{t('tabs.community')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="me" href="/member/me">
          <IonIcon icon={personOutline} />
          <IonLabel>{t('tabs.me')}</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
}
