import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route } from 'react-router-dom';
import OwnerMore from './OwnerMore';
import Dashboard from './Dashboard';
import Members from './Members';
import MemberDetail from './MemberDetail';
import Workouts from './Workouts';
import PlanEditor from './PlanEditor';
import Community from '../shared/Community';
import Leaderboard from '../shared/Leaderboard';
import Notifications from '../shared/Notifications';
import CheckInQr from './CheckInQr';
import ExportData from './ExportData';
import ImportMembers from './ImportMembers';
import WalletPayments from './WalletPayments';
import TimetableEditor from './TimetableEditor';
import Reports from './Reports';
import Expenses from './Expenses';
import CashDrawer from './CashDrawer';
import Shop from './Shop';
import WinBack from './WinBack';
import Missing from './Missing';
import SharedAccounts from './SharedAccounts';
import StaffHours from './StaffHours';
import DayPasses from './DayPasses';
import MoneyOwed from './MoneyOwed';
import Celebrations from './Celebrations';
import Lockers from './Lockers';
import Equipment from './Equipment';
import Closures from './Closures';
import ChallengesPage from './Challenges';
import GuestsPage from './Guests';
import DiscountsPage from './Discounts';
import ActivityPage from './Activity';
import Leads from './Leads';
import FeedbackInbox from './FeedbackInbox';
import Subscription from './Subscription';
import Branches from './Branches';
import { useIsOwner } from '../../store/session';
import { useOutboxSync } from '../../lib/outbox';
import { dumbbell, feed, home, more, people } from '../../lib/icons';

/** Owner-only screens: front-desk staff opening one by link land on the dashboard. */
function OwnerOnly({ children }: { children: React.ReactNode }) {
  return useIsOwner() ? children : <Navigate to="/owner/dashboard" replace />;
}

export default function OwnerTabs() {
  const { t } = useTranslation();
  const isOwner = useIsOwner();
  // Sends what the front desk saved while offline once the phone is back online.
  useOutboxSync();
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/owner/dashboard" element={<Dashboard />} />
        <Route path="/owner/dashboard/report" element={<OwnerOnly><Reports /></OwnerOnly>} />
        <Route path="/owner/dashboard/expenses" element={<OwnerOnly><Expenses /></OwnerOnly>} />
        <Route path="/owner/dashboard/cash" element={<CashDrawer />} />
        <Route path="/owner/dashboard/shop" element={<Shop />} />
        <Route path="/owner/dashboard/winback" element={<WinBack />} />
        <Route path="/owner/dashboard/missing" element={<Missing />} />
        <Route path="/owner/dashboard/sharing" element={<SharedAccounts />} />
        <Route path="/owner/dashboard/passes" element={<DayPasses />} />
        <Route path="/owner/dashboard/owed" element={<MoneyOwed />} />
        <Route path="/owner/dashboard/celebrate" element={<Celebrations />} />
        <Route path="/owner/dashboard/lockers" element={<Lockers />} />
        <Route path="/owner/dashboard/equipment" element={<Equipment />} />
        <Route path="/owner/dashboard/closures" element={<Closures />} />
        <Route path="/owner/dashboard/challenges" element={<ChallengesPage />} />
        <Route path="/owner/dashboard/guests" element={<GuestsPage />} />
        <Route path="/owner/dashboard/discounts" element={<DiscountsPage />} />
        <Route path="/owner/dashboard/activity" element={<OwnerOnly><ActivityPage /></OwnerOnly>} />
        <Route path="/owner/dashboard/leads" element={<Leads />} />
        <Route path="/owner/dashboard/feedback" element={<FeedbackInbox />} />
        <Route path="/owner/dashboard/staff" element={<OwnerOnly><StaffHours /></OwnerOnly>} />
        <Route path="/owner/members" element={<Members />} />
        <Route path="/owner/members/:id" element={<MemberDetail />} />
        <Route path="/owner/workouts" element={<OwnerOnly><Workouts /></OwnerOnly>} />
        <Route path="/owner/workouts/plan/:id" element={<OwnerOnly><PlanEditor /></OwnerOnly>} />
        <Route path="/owner/community" element={<Community />} />
        <Route path="/owner/community/leaderboard" element={<Leaderboard />} />
        <Route path="/owner/notifications" element={<Notifications />} />
        <Route path="/owner/more" element={<OwnerMore />} />
        <Route path="/owner/more/checkin-qr" element={<CheckInQr />} />
        <Route path="/owner/more/export" element={<OwnerOnly><ExportData /></OwnerOnly>} />
        <Route path="/owner/more/import" element={<OwnerOnly><ImportMembers /></OwnerOnly>} />
        <Route path="/owner/more/payments" element={<OwnerOnly><WalletPayments /></OwnerOnly>} />
        <Route path="/owner/more/subscription" element={<OwnerOnly><Subscription /></OwnerOnly>} />
        <Route path="/owner/more/branches" element={<OwnerOnly><Branches /></OwnerOnly>} />
        <Route path="/owner/more/timetable" element={<OwnerOnly><TimetableEditor /></OwnerOnly>} />
        <Route path="/owner" element={<Navigate to="/owner/dashboard" replace />} />
      </IonRouterOutlet>
      <IonTabBar slot="bottom">
        <IonTabButton tab="dashboard" href="/owner/dashboard">
          <IonIcon icon={home} />
          <IonLabel>{t('tabs.dashboard')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="members" href="/owner/members">
          <IonIcon icon={people} />
          <IonLabel>{t('tabs.members')}</IonLabel>
        </IonTabButton>
        {isOwner && (
          <IonTabButton tab="workouts" href="/owner/workouts">
            <IonIcon icon={dumbbell} />
            <IonLabel>{t('tabs.workouts')}</IonLabel>
          </IonTabButton>
        )}
        <IonTabButton tab="community" href="/owner/community">
          <IonIcon icon={feed} />
          <IonLabel>{t('tabs.community')}</IonLabel>
        </IonTabButton>
        <IonTabButton tab="more" href="/owner/more">
          <IonIcon icon={more} />
          <IonLabel>{t('tabs.more')}</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
}
