import {
  IonButton, IonContent, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage, IonRefresher, IonRefresherContent,
  IonRouterLink,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import SubscriptionBanner from '../../components/SubscriptionBanner';
import DeskSyncBanner from '../../components/DeskSyncBanner';
import { PushPrompt } from '../../components/Push';
import SetupChecklist from '../../components/SetupChecklist';
import BranchPicker from '../../components/BranchPicker';
import { TodayClasses } from '../../components/ClassRoster';
import StaffClock from '../../components/StaffShifts';
import { PendingRenewals } from '../../components/RenewalRequests';
import { useBranchView } from '../../lib/branches';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import ContactButtons from '../../components/ContactButtons';
import { ErrorState, LoadingState } from '../../components/Mascot';
import ReminderModal from '../../components/ReminderModal';
import StatusBadge from '../../components/StatusBadge';
import { IconTile, Money, StatTile, type Tone } from '../../components/Tiles';
import { useActivity, useCelebrations, useChallenges, useCheckIns, useDiscounts, useGuestPasses, useClosures, useEquipment, useGymFeedback, useLeads, useGym, useGymUsers, useLockerRentals, useLockers, useMe, useMembers, useMissing, usePayments, useReminders, useSharedAccounts } from '../../data/queries';
import { lockerViews } from '../../lib/lockers';
import { activeEquipment, serviceDue } from '../../lib/equipment';
import { ClosureCard } from '../../components/Closures';
import BusyCard from '../../components/BusyCard';
import { formatRange, isOngoing, nextClosure } from '../../lib/closures';
import { runningChallenges } from '../../lib/challenges';
import { openPasses } from '../../lib/guests';
import { runningDiscounts } from '../../lib/discounts';
import { flaggedThisWeek } from '../../lib/activity';
import { dueLeads } from '../../lib/leads';
import { ratingSummary, unanswered } from '../../lib/feedback';
import type { User } from '../../data/types';
import { lastReminder, reminderLine } from '../../lib/reminder';
import { daysLeft, formatMMK, formatWeekdayDate, isPaused, membershipStatus, membershipText, todayKey } from '../../lib/dates';
import { owingMembers } from '../../lib/owed';
import { useIsOwner } from '../../store/session';
import UserAvatar from '../../components/UserAvatar';
import { calendarClosed, eye, medal, personAdd, tag, call, star, gift, locker, wrench, ticket, bag, banknote, bell, megaphone, chart, clock, coin, hourglass, memberCard, pauseCircle, phone, receipt, turnstile } from '../../lib/icons';

/** How far back an expired member still shows in "Renew soon", so owners can chase them. */
const RECENTLY_EXPIRED_DAYS = 14;

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const isOwner = useIsOwner();
  const { data: me } = useMe();
  const { data: gym } = useGym();
  const membersQuery = useMembers();
  const paymentsQuery = usePayments();
  const checkInsQuery = useCheckIns();
  const view = useBranchView();
  // With several branches, Home shows the branch in view: its members (by home branch), and the
  // visits and payments made there. The names of visitors from other branches still show.
  const allMembers = membersQuery.data ?? [];
  const members = allMembers.filter(view.inView);
  const payments = (paymentsQuery.data ?? []).filter(view.inView);
  const checkIns = (checkInsQuery.data ?? []).filter(view.inView);
  const { data: reminders = [] } = useReminders();
  const { data: people = [] } = useGymUsers();
  const [reminding, setReminding] = useState<User | null>(null);

  // The numbers and lists wait for their data: "0 active members" while loading would look real.
  // Staff never see income, so payments only count for owners.
  const needed = isOwner ? [membersQuery, checkInsQuery, paymentsQuery] : [membersQuery, checkInsQuery];
  const loading = needed.some((q) => q.isPending);
  // A failed refresh keeps showing the last numbers; only a first load that failed shows the error.
  const failed = needed.some((q) => q.isError && q.data === undefined);
  const retry = () => needed.forEach((q) => void q.refetch());

  // Members who can train now. Paused members are not active (staff see them in their own "Paused now" tile).
  const active = members.filter((m) => ['active', 'expiring'].includes(membershipStatus(m.membershipEnd, m.pausedUntil)));
  const expiring = members.filter((m) => membershipStatus(m.membershipEnd, m.pausedUntil) === 'expiring');
  // Ended in the last 90 days and not renewed: the win-back list.
  // Birthdays and milestones today not greeted yet, for members in view.
  const { data: celebrations = [] } = useCelebrations();
  const toCelebrate = celebrations.filter((c) => !c.greetedAt && c.onDate <= todayKey() && members.some((m) => m.id === c.memberId)).length;
  // Lockers in view: how many are free, for the Lockers row.
  const { data: lockers = [] } = useLockers();
  const { data: lockerRentals = [] } = useLockerRentals();
  const lockersHere = lockerViews(lockers, lockerRentals).filter((v) => view.inView(v.locker));
  // Machines in view out of order or due a service, for the Equipment row.
  const { data: equipment = [] } = useEquipment();
  // Closed today or within two weeks, for the Closed days row.
  const { data: closures = [] } = useClosures();
  const closure = nextClosure(closures);
  const { data: challenges = [] } = useChallenges();
  const { data: guestPasses = [] } = useGuestPasses();
  const guestsExpected = openPasses(guestPasses).length;
  const { data: discounts = [] } = useDiscounts();
  const { data: activity = [] } = useActivity(todayKey().slice(0, 7), isOwner);
  const toCheck = flaggedThisWeek(activity);
  const discountsRunning = runningDiscounts(discounts).length;
  const running = runningChallenges(challenges, todayKey()).length;
  // Enquiries in view to call today, for the Enquiries row.
  const { data: leads = [] } = useLeads();
  const leadsDue = dueLeads(leads.filter(view.inView)).length;
  // Feedback is the owner's only: what is not answered and the average stars.
  const { data: feedback = [] } = useGymFeedback(isOwner);
  const feedbackOpen = unanswered(feedback).length;
  const rating = ratingSummary(feedback).average;
  const machines = activeEquipment(equipment).filter(view.inView);
  const brokenCount = machines.filter((e) => e.brokenAt).length;
  const dueCount = machines.filter((e) => !e.brokenAt && serviceDue(e)).length;
  // Members in view who still owe for a membership they paid part of.
  const owing = owingMembers(paymentsQuery.data ?? []).filter((o) => members.some((m) => m.id === o.memberId));
  const { data: missing = [] } = useMissing();
  const missingCount = missing.filter((x) => members.some((m) => m.id === x.memberId)).length;
  const { data: shared = [] } = useSharedAccounts();
  const sharedCount = shared.filter((x) => members.some((m) => m.id === x.memberId)).length;
  const lapsedCount = members.filter((m) => !isPaused(m.pausedUntil) && daysLeft(m.membershipEnd) <= -1 && daysLeft(m.membershipEnd) >= -90 && !!m.membershipEnd).length;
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
  const nameOf = (id: string) => allMembers.find((m) => m.id === id)?.name ?? '—';
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(i18n.language === 'my' ? 'my-MM' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

  const stats: { label: string; value: ReactNode; icon: string; tone: Tone }[] = [
    { label: t('dashboard.activeMembers'), value: active.length, icon: memberCard, tone: 'green' },
    { label: t('dashboard.checkInsToday'), value: todayCheckIns.length, icon: turnstile, tone: 'blue' },
    { label: t('dashboard.expiringSoon'), value: expiring.length, icon: hourglass, tone: 'amber' },
    // Money is the owner's business: front-desk staff see who is paused instead.
    isOwner
      ? { label: t('dashboard.incomeMonth'), value: <Money text={formatMMK(income)} />, icon: coin, tone: 'orange' }
      : { label: t('dashboard.pausedNow'), value: members.filter((m) => isPaused(m.pausedUntil)).length, icon: pauseCircle, tone: 'purple' },
  ];

  return (
    <IonPage>
      <TabHeader title={gym?.name ?? 'Gymo'} />
      <IonContent fullscreen>
        <LargeTitle title={gym?.name ?? 'Gymo'} above={formatWeekdayDate(new Date(), i18n.language)} />
        <SubscriptionBanner who={isOwner ? 'owner' : 'staff'} />
        <DeskSyncBanner />
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="hero">
          <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 700 }}>{t('today.hello', { name: me?.name ?? '' })}</div>
          <div style={{ opacity: 0.9 }}>{isOwner ? t('app.slogan') : t('staff.deskHint')}</div>
        </div>

        <BranchPicker />
        <PushPrompt who="desk" />
        {!isOwner && <StaffClock />}
        {isOwner && <SetupChecklist />}
        <ClosureCard />

        {loading ? (
          <LoadingState />
        ) : failed ? (
          <ErrorState onRetry={retry} />
        ) : (
        <>
        <div className="stats">
          {stats.map((s) => (
            <StatTile key={s.label} {...s} />
          ))}
        </div>

        <BusyCard desk />

        <IonList inset>
          <IonItem routerLink="/owner/dashboard/shop" detail>
            <IconTile slot="start" icon={bag} tone="blue" />
            <IonLabel>
              <h3>{t('shop.title')}</h3>
              <p>{t('shop.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/passes" detail>
            <IconTile slot="start" icon={ticket} tone="purple" />
            <IonLabel>
              <h3>{t('dayPass.title')}</h3>
              <p>{t('dayPass.linkHint')}</p>
            </IonLabel>
          </IonItem>
          {(isOwner || lockersHere.length > 0) && (
            <IonItem routerLink="/owner/dashboard/lockers" detail>
              <IconTile slot="start" icon={locker} tone="blue" />
              <IonLabel>
                <h3>{t('lockers.title')}</h3>
                <p>{lockersHere.length > 0
                  ? t('lockers.linkFree', { free: lockersHere.filter((v) => v.state === 'free').length, total: lockersHere.length })
                  : t('lockers.linkHint')}</p>
              </IonLabel>
            </IonItem>
          )}
          <IonItem routerLink="/owner/dashboard/equipment" detail className={brokenCount > 0 ? 'equipment-link broken' : 'equipment-link'}>
            <IconTile slot="start" icon={wrench} tone={brokenCount > 0 ? 'red' : 'blue'} />
            <IonLabel>
              <h3>{t('equipment.title')}</h3>
              <p>{brokenCount + dueCount > 0
                ? [brokenCount > 0 && t('equipment.linkBroken', { count: brokenCount }), dueCount > 0 && t('equipment.linkDue', { count: dueCount })]
                  .filter(Boolean).join(' · ')
                : t('equipment.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/leads" detail>
            <IconTile slot="start" icon={call} tone={leadsDue > 0 ? 'orange' : 'blue'} />
            <IonLabel>
              <h3>{t('leads.title')}</h3>
              <p>{leadsDue > 0 ? t('leads.linkDue', { count: leadsDue }) : t('leads.linkHint')}</p>
            </IonLabel>
          </IonItem>
          {isOwner && (
            <IonItem routerLink="/owner/dashboard/feedback" detail>
              <IconTile slot="start" icon={star} tone={feedbackOpen > 0 ? 'orange' : 'amber'} />
              <IonLabel>
                <h3>{t('feedback.title')}</h3>
                <p>{[rating !== null && `★ ${rating.toFixed(1)}`, feedbackOpen > 0 ? t('feedback.linkOpen', { count: feedbackOpen }) : rating === null && t('feedback.linkHint')]
                  .filter(Boolean).join(' · ')}</p>
              </IonLabel>
            </IonItem>
          )}
          <IonItem routerLink="/owner/dashboard/closures" detail>
            <IconTile slot="start" icon={calendarClosed} tone={closure ? 'red' : 'orange'} />
            <IonLabel>
              <h3>{t('closures.title')}</h3>
              <p>{closure ? (isOngoing(closure) ? t('closures.linkNow') : t('closures.linkNext', { when: formatRange(closure, i18n.language) }))
                : t('closures.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/discounts" detail>
            <IconTile slot="start" icon={tag} tone={discountsRunning > 0 ? 'orange' : 'purple'} />
            <IonLabel>
              <h3>{t('discounts.title')}</h3>
              <p>{discountsRunning > 0 ? t('discounts.linkRunning', { count: discountsRunning }) : t('discounts.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/guests" detail>
            <IconTile slot="start" icon={personAdd} tone={guestsExpected > 0 ? 'orange' : 'blue'} />
            <IonLabel>
              <h3>{t('guests.title')}</h3>
              <p>{guestsExpected > 0 ? t('guests.linkExpected', { count: guestsExpected }) : t('guests.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/challenges" detail>
            <IconTile slot="start" icon={medal} tone={running > 0 ? 'amber' : 'gray'} />
            <IonLabel>
              <h3>{t('challenges.title')}</h3>
              <p>{running > 0 ? t('challenges.linkRunning', { count: running }) : t('challenges.linkHint')}</p>
            </IonLabel>
          </IonItem>
          {isOwner && (
            <IonItem routerLink="/owner/dashboard/activity" detail data-testid="activity-link">
              <IconTile slot="start" icon={eye} tone={toCheck > 0 ? 'amber' : 'gray'} />
              <IonLabel>
                <h3>{t('activity.title')}</h3>
                <p>{toCheck > 0 ? t('activity.linkCheck', { count: toCheck }) : t('activity.linkHint')}</p>
              </IonLabel>
            </IonItem>
          )}
          <IonItem routerLink="/owner/dashboard/cash" detail>
            <IconTile slot="start" icon={banknote} tone="green" />
            <IonLabel>
              <h3>{t('cash.title')}</h3>
              <p>{t(isOwner ? 'cash.linkHintOwner' : 'cash.linkHint')}</p>
            </IonLabel>
          </IonItem>
          {(gym?.allowOwing || owing.length > 0) && (
            <IonItem routerLink="/owner/dashboard/owed" detail>
              <IconTile slot="start" icon={coin} tone="orange" />
              <IonLabel>
                <h3>{t('owed.title')}</h3>
                <p>{owing.length > 0
                  ? `${t('owed.members', { count: owing.length })} · ${formatMMK(owing.reduce((s, o) => s + o.left, 0))}`
                  : t('owed.linkHint')}</p>
              </IonLabel>
            </IonItem>
          )}
          <IonItem routerLink="/owner/dashboard/celebrate" detail>
            <IconTile slot="start" icon={gift} tone="purple" />
            <IonLabel>
              <h3>{t('celebrate.title')}</h3>
              <p>{toCelebrate > 0 ? t('celebrate.linkToday', { count: toCelebrate }) : t('celebrate.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/missing" detail data-testid="missing-link">
            <IconTile slot="start" icon={hourglass} tone={missingCount > 0 ? 'amber' : 'gray'} />
            <IonLabel>
              <h3>{t('missing.title')}</h3>
              <p>{missingCount > 0 ? t('missing.linkCount', { count: missingCount }) : t('missing.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/sharing" detail data-testid="sharing-link">
            <IconTile slot="start" icon={phone} tone={sharedCount > 0 ? 'red' : 'gray'} />
            <IonLabel>
              <h3>{t('sharing.title')}</h3>
              <p>{sharedCount > 0 ? t('sharing.linkCount', { count: sharedCount }) : t('sharing.linkHint')}</p>
            </IonLabel>
          </IonItem>
          <IonItem routerLink="/owner/dashboard/winback" detail>
            <IconTile slot="start" icon={megaphone} tone="red" />
            <IonLabel>
              <h3>{t('winback.title')}</h3>
              <p>{t('winback.linkHint', { count: lapsedCount })}</p>
            </IonLabel>
          </IonItem>
          {isOwner && (
            <>
            <IonItem routerLink="/owner/dashboard/report" detail>
              <IconTile slot="start" icon={chart} tone="orange" />
              <IonLabel>
                <h3>{t('report.title')}</h3>
                <p>{t('report.linkHint')}</p>
              </IonLabel>
            </IonItem>
            <IonItem routerLink="/owner/dashboard/staff" detail>
              <IconTile slot="start" icon={clock} tone="blue" />
              <IonLabel>
                <h3>{t('shift.pageTitle')}</h3>
                <p>{t('shift.linkHint')}</p>
              </IonLabel>
            </IonItem>
            <IonItem routerLink="/owner/dashboard/expenses" detail>
              <IconTile slot="start" icon={receipt} tone="purple" />
              <IonLabel>
                <h3>{t('expenses.title')}</h3>
                <p>{t('expenses.linkHint')}</p>
              </IonLabel>
            </IonItem>
            </>
          )}
        </IonList>

        <PendingRenewals />
        <TodayClasses />

        <h2 className="section-title">{t('dashboard.expiringList')}</h2>
        {renewSoon.length === 0 ? (
          <div className="empty">{t('dashboard.noExpiring')}</div>
        ) : (
          <IonList inset>
            {renewSoon.map((m) => {
              const last = lastReminder(reminders, m.id);
              return (
                <IonItem key={m.id} className="renew-row">
                  <IonLabel className="ion-text-wrap">
                    {/* Who and how long on top, as the link to the member; the three buttons share the
                        full width under it. Only the top is a link, so the buttons are not inside one. */}
                    <IonRouterLink routerLink={`/owner/members/${m.id}`} className="renew-link">
                      <div className="renew-head">
                        <UserAvatar id={m.id} />
                        <div>
                          <h3>{m.name}</h3>
                          <p>{membershipText(t, m.membershipEnd)}</p>
                        </div>
                        <StatusBadge end={m.membershipEnd} pausedUntil={m.pausedUntil} />
                      </div>
                    </IonRouterLink>
                    {last && (
                      <p className="row reminder-last">
                        <IonIcon icon={clock} aria-hidden="true" />
                        {reminderLine(last, people)}
                      </p>
                    )}
                    <ContactButtons phone={m.phone} plain>
                      <IonButton size="small" onClick={() => setReminding(m)}>
                        <IonIcon slot="start" icon={bell} />
                        {t('reminder.remind')}
                      </IonButton>
                    </ContactButtons>
                  </IonLabel>
                </IonItem>
              );
            })}
          </IonList>
        )}

        <h2 className="section-title">{t('dashboard.recentCheckIns')}</h2>
        {todayCheckIns.length === 0 ? (
          <div className="empty">{t('dashboard.noCheckIns')}</div>
        ) : (
          <IonList inset>
            {todayCheckIns.flatMap((c) => (c.memberId ? [{ ...c, memberId: c.memberId }] : [])).map((c) => (
              <IonItem key={c.id} routerLink={`/owner/members/${c.memberId}`}>
                <UserAvatar slot="start" id={c.memberId} />
                <IonLabel>
                  {nameOf(c.memberId)}
                  {c.newPhone && <span className="new-phone-chip" data-testid="new-phone">{t('dashboard.newPhone')}</span>}
                </IonLabel>
                <IonNote slot="end">{time(c.at)}</IonNote>
              </IonItem>
            ))}
          </IonList>
        )}
        </>
        )}
        <div style={{ height: 24 }} />
        <ReminderModal member={reminding} onClose={() => setReminding(null)} />
      </IonContent>
    </IonPage>
  );
}
