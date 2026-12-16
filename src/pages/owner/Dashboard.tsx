import {
  IonAvatar, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { barChartOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import ContactButtons from '../../components/ContactButtons';
import StatusBadge from '../../components/StatusBadge';
import { useCheckIns, useGym, useMe, useMembers, usePayments } from '../../data/queries';
import { daysLeft, formatMMK, isPaused, membershipStatus, membershipText, todayKey } from '../../lib/dates';
import { useIsOwner } from '../../store/session';

/** How far back an expired member still shows in "Renew soon", so owners can chase them. */
const RECENTLY_EXPIRED_DAYS = 14;

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const isOwner = useIsOwner();
  const { data: me } = useMe();
  const { data: gym } = useGym();
  const { data: members = [] } = useMembers();
  const { data: payments = [] } = usePayments();
  const { data: checkIns = [] } = useCheckIns();

  const active = members.filter((m) => ['active', 'expiring'].includes(membershipStatus(m.membershipEnd)));
  const expiring = members.filter((m) => membershipStatus(m.membershipEnd, m.pausedUntil) === 'expiring');
  const renewSoon = members
    .filter((m) => {
      const left = daysLeft(m.membershipEnd);
      return m.membershipEnd && left <= 7 && left >= -RECENTLY_EXPIRED_DAYS;
    })
    .sort((a, b) => daysLeft(a.membershipEnd) - daysLeft(b.membershipEnd));

  const monthPrefix = todayKey().slice(0, 7);
  const income = payments
    .filter((p) => todayKey(new Date(p.paidAt)).startsWith(monthPrefix))
    .reduce((sum, p) => sum + p.amount, 0);

  const today = todayKey();
  const todayCheckIns = checkIns.filter((c) => todayKey(new Date(c.at)) === today);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '—';
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(i18n.language === 'my' ? 'my-MM' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

  const stats = [
    { label: t('dashboard.activeMembers'), value: active.length },
    { label: t('dashboard.checkInsToday'), value: todayCheckIns.length },
    { label: t('dashboard.expiringSoon'), value: expiring.length, warn: expiring.length > 0 },
    // Money is the owner's business: front-desk staff see who is paused instead.
    isOwner
      ? { label: t('dashboard.incomeMonth'), value: formatMMK(income) }
      : { label: t('dashboard.pausedNow'), value: members.filter((m) => isPaused(m.pausedUntil)).length },
  ];

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{gym?.name ?? 'Gymo'}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="hero">
          <div style={{ fontSize: 22, fontWeight: 800 }}>{t('today.hello', { name: me?.name ?? '' })}</div>
          <div style={{ opacity: 0.9 }}>{isOwner ? t('app.slogan') : t('staff.deskHint')}</div>
        </div>

        <div className="stats">
          {stats.map((s) => (
            <div key={s.label} className={`stat${s.warn ? ' warn' : ''}`}>
              <div className="stat-value">{s.value}</div>
              <div className="stat-label">{s.label}</div>
            </div>
          ))}
        </div>

        {isOwner && (
          <IonList inset>
            <IonItem routerLink="/owner/dashboard/report" detail>
              <IonIcon slot="start" icon={barChartOutline} color="primary" aria-hidden="true" />
              <IonLabel>
                <h3>{t('report.title')}</h3>
                <p>{t('report.linkHint')}</p>
              </IonLabel>
            </IonItem>
          </IonList>
        )}

        <h2 className="section-title">{t('dashboard.expiringList')}</h2>
        {renewSoon.length === 0 ? (
          <div className="empty">{t('dashboard.noExpiring')}</div>
        ) : (
          <IonList inset>
            {renewSoon.map((m) => (
              <IonItem key={m.id} routerLink={`/owner/members/${m.id}`} detail={false}>
                <IonAvatar slot="start" className="initials">{m.name.slice(0, 1)}</IonAvatar>
                <IonLabel>
                  <h3>{m.name}</h3>
                  <p>{membershipText(t, m.membershipEnd)}</p>
                  <ContactButtons phone={m.phone} />
                </IonLabel>
                <StatusBadge slot="end" end={m.membershipEnd} pausedUntil={m.pausedUntil} />
              </IonItem>
            ))}
          </IonList>
        )}

        <h2 className="section-title">{t('dashboard.recentCheckIns')}</h2>
        {todayCheckIns.length === 0 ? (
          <div className="empty">{t('dashboard.noCheckIns')}</div>
        ) : (
          <IonList inset>
            {todayCheckIns.flatMap((c) => (c.memberId ? [{ ...c, memberId: c.memberId }] : [])).map((c) => (
              <IonItem key={c.id} routerLink={`/owner/members/${c.memberId}`}>
                <IonAvatar slot="start" className="initials">{nameOf(c.memberId).slice(0, 1)}</IonAvatar>
                <IonLabel>{nameOf(c.memberId)}</IonLabel>
                <IonNote slot="end">{time(c.at)}</IonNote>
              </IonItem>
            ))}
          </IonList>
        )}
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}
