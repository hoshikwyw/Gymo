import { IonButton, IonContent, IonIcon, IonItem, IonLabel, IonList, IonPage } from '@ionic/react';
import { IconTile } from '../../components/Tiles';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccountSettings from '../../components/AccountSettings';
import { PaymentList } from '../../components/PaymentProof';
import ProfileModal from '../../components/ProfileModal';
import ContactButtons from '../../components/ContactButtons';
import StatusBadge from '../../components/StatusBadge';
import { PausedNote } from '../../components/MembershipPause';
import RenewInApp from '../../components/RenewInApp';
import { PtMine } from '../../components/PersonalTraining';
import { ReferralCard } from '../../components/Referrals';
import { GymHoursLine } from '../../components/Timetable';
import { useGym, useMe, useMyCheckIns, usePayments, useWorkoutLogs } from '../../data/queries';
import { formatDate, membershipText } from '../../lib/dates';
import { AvatarButton } from '../../components/AvatarPicker';
import { edit, star } from '../../lib/icons';
import { latestTypeId, useTypeName } from '../../lib/membershipTypes';
import { MemberOwedNote } from '../../components/Owed';
import { MilestonesCard } from '../../components/Celebrations';
import { MyLockerNote } from '../../components/Lockers';
import { MyFamilyCard } from '../../components/Families';
import { BadgeShelf } from '../../components/Challenges';

/** Member "Me" tab: profile, membership and payments, stats, gym contact, settings. */
export default function MemberMe() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: me } = useMe();
  const { data: gym } = useGym();
  const { data: payments = [] } = usePayments(me?.id);
  const { data: logs = [] } = useWorkoutLogs();
  const { data: checkIns = [] } = useMyCheckIns();
  const [editing, setEditing] = useState(false);
  const typeName = useTypeName();
  const myType = typeName(latestTypeId(payments));

  return (
    <IonPage>
      <TabHeader title={t('tabs.me')} />
      <IonContent fullscreen>
        <LargeTitle title={t('tabs.me')} plain />
        {me && (
          <>
            {/* iOS profile header: big avatar, name, details, then the edit action. */}
            <div className="profile-head">
              <AvatarButton person={me} />
              <h2>{me.name}</h2>
              <p className="muted">
                {me.phone}
                {me.heightCm && ` · ${me.heightCm} ${t('common.cm')}`}
              </p>
              <IonButton fill="outline" size="small" onClick={() => setEditing(true)}>
                <IonIcon slot="start" icon={edit} />
                {t('me.editProfile')}
              </IonButton>
            </div>

            <div className="stats">
              <div className="stat">
                <div className="stat-value">{logs.length}</div>
                <div className="stat-label">{t('me.workoutsDone')}</div>
              </div>
              <div className="stat">
                <div className="stat-value">{checkIns.length}</div>
                <div className="stat-label">{t('me.visits')}</div>
              </div>
            </div>

            <div className="card">
              <div className="row">
                <p className="card-title" style={{ margin: 0 }}>{t('members.membership')}</p>
                {myType && <span className="type-tag">{myType}</span>}
                <span className="spacer" />
                <StatusBadge end={me.membershipEnd} pausedUntil={me.pausedUntil} />
              </div>
              <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 700, marginTop: 8 }}>{membershipText(t, me.membershipEnd)}</div>
              {me.membershipEnd && (
                <div className="muted">{t('members.endsOn', { date: formatDate(me.membershipEnd, lang) })}</div>
              )}
              <PausedNote member={me} />
              <RenewInApp />
            </div>
            <MemberOwedNote payments={payments} />
            <MyLockerNote member={me} />
            <MyFamilyCard member={me} />
            <MilestonesCard visits={checkIns.length} />
            <BadgeShelf me={me} />

            <PtMine memberId={me.id} />
            <ReferralCard />

            <h2 className="section-title">{t('me.myPayments')}</h2>
            {payments.length === 0 ? (
              <div className="empty">{t('members.noPayments')}</div>
            ) : (
              <PaymentList payments={payments} />
            )}

            {gym && (
              <div className="card">
                <p className="card-title">{t('me.gym')}</p>
                <div style={{ fontWeight: 700, fontSize: 'var(--fs-h3)' }}>{gym.name}</div>
                <div className="muted">{gym.address}</div>
                <div style={{ marginTop: 10 }}>
                  <ContactButtons phone={gym.phone} />
                </div>
                <GymHoursLine />
              </div>
            )}

            <IonList inset>
              <IonItem routerLink="/member/me/feedback" detail data-testid="feedback-link">
                <IconTile slot="start" icon={star} tone="amber" />
                <IonLabel className="ion-text-wrap">
                  <h3>{t('feedback.meLink')}</h3>
                  <p>{t('feedback.meHint')}</p>
                </IonLabel>
              </IonItem>
            </IonList>

            <ProfileModal me={me} isOpen={editing} onClose={() => setEditing(false)} />
          </>
        )}
        <AccountSettings />
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}
