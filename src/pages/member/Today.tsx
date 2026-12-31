import {
  IonButton, IonCheckbox, IonContent, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage, IonProgressBar, IonRefresher, IonRefresherContent, useIonAlert,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import SubscriptionBanner from '../../components/SubscriptionBanner';
import { PushPrompt } from '../../components/Push';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import CheckInPass from '../../components/CheckInPass';
import CheckInScanner from '../../components/CheckInScanner';
import ContactButtons from '../../components/ContactButtons';
import RenewInApp from '../../components/RenewInApp';
import { EmptyState, ErrorState, LoadingState, Mascot } from '../../components/Mascot';
import StatusBadge from '../../components/StatusBadge';
import { TodayAtGym } from '../../components/Timetable';
import { BirthdayCard } from '../../components/Celebrations';
import { OutOfOrderCard } from '../../components/Equipment';
import { ClosureCard } from '../../components/Closures';
import BusyCard from '../../components/BusyCard';
import { ChallengeCards } from '../../components/Challenges';
import { GuestCard } from '../../components/Guests';
import { LeaderboardPlaceCard } from '../../components/Leaderboard';
import { api } from '../../data/api';
import {
  useAnnouncements, useExercises, useGym, useGymPayTo, useMe, useMyCheckIns, usePlan, useWorkoutLogs,
} from '../../data/queries';
import type { WorkoutPlan } from '../../data/types';
import {
  STREAK_VISITS, formatDate, formatDay, membershipStatus, membershipText, thisWeekKeys, timeAgo, todayKey, weekStreak,
  formatWeekdayDate,
} from '../../lib/dates';
import { formatKg, isWeighted, liftStats, newBests, parseKg } from '../../lib/lifts';
import { deviceId } from '../../lib/device';
import { toast, useAction } from '../../lib/notify';
import { arrowRight, check, checkCircle, dumbbell, flame, megaphone, playCircle, scan } from '../../lib/icons';

export default function Today() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const meQuery = useMe();
  const checkInsQuery = useMyCheckIns();
  const me = meQuery.data;
  const checkIns = checkInsQuery.data ?? [];
  const { data: gym } = useGym();
  const { data: announcements = [] } = useAnnouncements();
  const { run, busy } = useAction();

  const status = membershipStatus(me?.membershipEnd, me?.pausedUntil);
  const canTrain = status === 'active' || status === 'expiring';
  const paused = status === 'paused';
  const { data: payTo = [] } = useGymPayTo();
  // Workouts are for paid-up members; the server refuses the others too.
  const planQuery = usePlan(canTrain ? me?.planId ?? undefined : undefined);
  const plan = planQuery.data;
  // The card and streak wait for the member and their visits, so a slow phone never shows an empty page.
  const needed = [meQuery, checkInsQuery];
  const loading = needed.some((q) => q.isPending);
  // A failed refresh keeps showing what was there; only a first load that failed shows the error.
  const failed = needed.some((q) => q.isError && q.data === undefined);
  const retry = () => needed.forEach((q) => void q.refetch());
  const today = todayKey();
  const todayVisit = checkIns.find((c) => todayKey(new Date(c.at)) === today);
  const checkedInToday = !!todayVisit;
  // This week, Monday first: one dot per day, filled on days with a check-in.
  const visitedDays = new Set(checkIns.map((c) => todayKey(new Date(c.at))));
  const week = thisWeekKeys();
  const visitsThisWeek = week.filter((d) => visitedDays.has(d)).length;
  const streak = weekStreak(checkIns.map((c) => c.at));
  const visitsToKeep = Math.max(0, STREAK_VISITS - streak.thisWeek);

  const [scanning, setScanning] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const checkIn = async (code: string) =>
    (await run(() => api.checkIn(me!.id, code, deviceId()), { loading: 'toast.working', success: 'toast.checkedIn' })) !== undefined;

  return (
    <IonPage>
      <TabHeader title={gym?.name ?? 'Gymo'} />
      <IonContent fullscreen>
        <LargeTitle title={gym?.name ?? 'Gymo'} above={formatWeekdayDate(new Date(), i18n.language)} />
        <SubscriptionBanner who="member" />
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <PushPrompt who="member" />

        {loading ? (
          <LoadingState />
        ) : failed ? (
          <ErrorState onRetry={retry} />
        ) : me && (
          <>
          <BirthdayCard me={me} gym={gym} />
          <div className={`hero${canTrain ? '' : paused ? ' hero-paused' : ' hero-expired'}`}>
            <div className="hero-top">
              <div className="hero-greeting">{t('today.hello', { name: me.name })}</div>
              <StatusBadge end={me.membershipEnd} pausedUntil={me.pausedUntil} />
            </div>
            <div className="big-number" style={{ marginTop: 12, fontSize: canTrain ? undefined : 'var(--fs-h1)' }}>
              {canTrain ? membershipText(t, me.membershipEnd) : paused ? t('pause.pausedTitle') : t('today.noMembership')}
            </div>
            <div style={{ opacity: 0.9 }}>
              {canTrain && t('members.endsOn', { date: formatDate(me.membershipEnd!, i18n.language) })}
              {paused && t('pause.memberHint', {
                date: formatDay(me.pausedUntil!, i18n.language), end: formatDate(me.membershipEnd!, i18n.language),
              })}
              {!canTrain && !paused && t(payTo.length ? 'today.renewHintApp' : 'today.renewHint')}
            </div>
            {/* This week, Monday first: day initial over a dot that fills on days with a visit. */}
            <div className="week">
              <div className="week-days" aria-hidden="true">
                {week.map((d, i) => (
                  <span key={d} className={`wk-day${visitedDays.has(d) ? ' on' : ''}${d === today ? ' today' : ''}`}>
                    <small>{t('today.weekLetters').split(',')[i]}</small>
                    <i>{visitedDays.has(d) && <IonIcon icon={check} />}</i>
                  </span>
                ))}
              </div>
              <span className="week-count">{t('today.visitsWeek', { count: visitsThisWeek })}</span>
            </div>
            {canTrain && (
              <div className="streak">
                <IonIcon icon={flame} aria-hidden="true" />
                <span>
                  {streak.weeks > 0 && <strong>{t('today.streak', { count: streak.weeks })}</strong>}
                  {streak.weeks > 0 && visitsToKeep > 0 && ' · '}
                  {visitsToKeep > 0 && (streak.weeks > 0 ? t('today.streakKeep', { count: visitsToKeep }) : t('today.streakStart'))}
                </span>
              </div>
            )}

            {canTrain && checkedInToday && (
              <button type="button" className="checked-in-pill" data-testid="show-pass" onClick={() => setShowPass(true)}>
                <IonIcon icon={checkCircle} aria-hidden="true" />
                <span>{t('today.checkedIn')}<small>{t('today.pass')}</small></span>
              </button>
            )}
            {canTrain && !checkedInToday && (
              <IonButton expand="block" color="light" className="ion-margin-top" disabled={busy} onClick={() => setScanning(true)}>
                <IonIcon slot="start" icon={scan} />
                {t('today.checkIn')}
              </IonButton>
            )}
            {!canTrain && !paused && gym && (
              <div className="ion-margin-top">
                <div style={{ fontWeight: 600, marginBottom: 6 }}>{t('today.callGym')}</div>
                <ContactButtons phone={gym.phone} onDark />
              </div>
            )}
          </div>
          <ClosureCard member />
          <ChallengeCards me={me} />
          <GuestCard me={me} />
          <BusyCard />
          <OutOfOrderCard me={me} />
          <LeaderboardPlaceCard />

          {/* Ending soon or ended: renew from here, without a trip to the counter. */}
          {(status === 'expiring' || status === 'expired' || status === 'none') && (
            <RenewInApp card />
          )}

          <h2 className="section-title">{t('today.workout')}</h2>
          {!canTrain && <EmptyState pose="coach">{t(paused ? 'today.lockedPaused' : 'today.lockedExpired')}</EmptyState>}
          {/* No plan given, or the plan was deleted (the lookup then finds nothing). */}
          {canTrain && (!me.planId || plan === null) && <EmptyState pose="coach">{t('today.noPlan')}</EmptyState>}
          {canTrain && me.planId && (
            plan ? <WorkoutCard memberId={me.id} plan={plan} dayIndex={(me.planDay ?? 0) % plan.days.length} />
            : planQuery.isError ? <ErrorState onRetry={() => void planQuery.refetch()} />
            : plan === undefined && <LoadingState />
          )}
          </>
        )}

        <TodayAtGym />

        {announcements.length > 0 && (
          <>
            <h2 className="section-title">{t('today.announcements')}</h2>
            <IonList inset>
              {announcements.slice(0, 3).map((a) => (
                <IonItem key={a.id}>
                  <IonLabel className="ion-text-wrap">
                    <h3><IonIcon className="inline-icon" icon={megaphone} aria-hidden="true" />{a.title}</h3>
                    <p>{a.body}</p>
                    <IonNote style={{ fontSize: 'var(--fs-caption)' }}>{timeAgo(a.createdAt)}</IonNote>
                  </IonLabel>
                </IonItem>
              ))}
            </IonList>
          </>
        )}
        <div style={{ height: 24 }} />
        <CheckInScanner isOpen={scanning} onClose={() => setScanning(false)} onCode={checkIn} />
        {me && <CheckInPass me={me} gymName={gym?.name} checkIn={todayVisit} isOpen={showPass} onClose={() => setShowPass(false)} />}
      </IonContent>
    </IonPage>
  );
}

/** Kept in the phone per member, plan day and date, so ticks and weights survive closing the app. */
function useStored<T>(key: string, empty: T) {
  const load = (k: string): T => JSON.parse(localStorage.getItem(k) ?? 'null') ?? empty;
  const [state, setState] = useState(() => ({ key, value: load(key) }));
  // A new key (a new day or plan day) starts from what is saved under it.
  const value = state.key === key ? state.value : load(key);
  const update = (next: T) => {
    setState({ key, value: next });
    localStorage.setItem(key, JSON.stringify(next));
  };
  const clear = () => {
    setState({ key, value: empty });
    localStorage.removeItem(key);
  };
  return [value, update, clear] as const;
}

function WorkoutCard({ memberId, plan, dayIndex }: { memberId: string; plan: WorkoutPlan; dayIndex: number }) {
  const { t } = useTranslation();
  const { data: exercises = [] } = useExercises();
  const { data: logs = [] } = useWorkoutLogs();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [another, setAnother] = useState(false);
  const day = plan.days[dayIndex];
  const storeKey = `${memberId}:${plan.id}:${dayIndex}:${todayKey()}`;
  const [checked, setChecked, clearChecked] = useStored<number[]>(`gymo-checklist:${storeKey}`, []);
  const [weights, setWeights, clearWeights] = useStored<Record<string, number>>(`gymo-weights:${storeKey}`, {});
  const stats = liftStats(logs);

  const doneToday = logs.some((l) => todayKey(new Date(l.doneAt)) === todayKey());
  if (doneToday && !another) {
    return (
      <div className="card done-card">
        <Mascot pose="lift" height={148} />
        <div style={{ fontWeight: 700, fontSize: 'var(--fs-h3)' }}>{t('today.doneToday')}</div>
        <div className="muted">{t('today.nextUp', { title: day.title })}</div>
        <IonButton fill="clear" size="small" onClick={() => setAnother(true)}>{t('today.startAnother')}<IonIcon slot="end" icon={arrowRight} aria-hidden="true" /></IonButton>
      </div>
    );
  }

  const toggle = (i: number, on: boolean) => setChecked(on ? [...new Set([...checked, i])] : checked.filter((x) => x !== i));

  /** Asks for the kg lifted, filled in with today's or last time's weight so repeating it is one tap. */
  const askWeight = (i: number, exerciseId: string, name: string) => {
    const s = stats.get(exerciseId);
    const current = weights[exerciseId] ?? s?.last;
    void presentAlert({
      header: name,
      message: s ? t('today.lastBest', { last: formatKg(s.last), best: formatKg(s.best) }) : t('today.firstWeight'),
      inputs: [{
        name: 'kg', type: 'number', value: current !== undefined ? formatKg(current) : '', placeholder: 'kg',
        attributes: { inputmode: 'decimal', step: '0.5', min: '0', 'aria-label': t('today.weightKg') },
      }],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        ...(weights[exerciseId] !== undefined
          ? [{
              text: t('today.clearWeight'), role: 'destructive',
              handler: () => {
                const { [exerciseId]: _removed, ...rest } = weights;
                setWeights(rest);
              },
            }]
          : []),
        {
          text: t('common.save'),
          handler: (data: { kg: string }) => {
            const kg = parseKg(data.kg ?? '');
            if (kg === undefined) {
              toast.warning(t('errors.weightRange'));
              return false;
            }
            setWeights({ ...weights, [exerciseId]: kg });
            if (!checked.includes(i)) toggle(i, true);
            return true;
          },
        },
      ],
    });
  };

  const finish = async () => {
    if (checked.length === 0) {
      toast.warning(t('today.pickOne'));
      return;
    }
    const completed = checked.map((i) => day.items[i]?.exerciseId).filter(Boolean);
    // Only weights of exercises still ticked.
    const lifted = Object.fromEntries(Object.entries(weights).filter(([id]) => completed.includes(id)));
    const bests = newBests(stats, lifted)
      .map(([id, kg]) => `${exercises.find((e) => e.id === id)?.name ?? ''} ${formatKg(kg)} kg`);
    const ok = await run(() => api.finishWorkout(memberId, completed, lifted), {
      loading: 'toast.saving',
      success: () => (bests.length ? t('toast.newBest', { lifts: bests.join(', ') }) : t('toast.workoutDone')),
    });
    if (ok) {
      clearChecked();
      clearWeights();
      setAnother(false);
    }
  };

  return (
    <div className="card" style={{ paddingBottom: 12 }}>
      <div className="row">
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-h3)' }}>{day.title}</div>
          <div className="muted" style={{ fontSize: 'var(--fs-caption)' }}>{plan.name}</div>
        </div>
        <span className="spacer" />
        <div className="muted" style={{ fontSize: 'var(--fs-caption)' }}>
          {t('today.progress', { done: checked.length, total: day.items.length })}
        </div>
      </div>
      <IonProgressBar className="workout-progress" value={day.items.length ? checked.length / day.items.length : 0} />
      <IonList lines="full" style={{ background: 'transparent' }}>
        {day.items.map((item, i) => {
          const ex = exercises.find((e) => e.id === item.exerciseId);
          const isOn = checked.includes(i);
          const s = stats.get(item.exerciseId);
          const kg = weights[item.exerciseId];
          const best = kg !== undefined && s !== undefined && kg > s.best;
          return (
            <IonItem key={i} lines={i === day.items.length - 1 ? 'none' : 'full'} style={{ '--padding-start': '0px' }}>
              <IonCheckbox
                slot="start"
                checked={isOn}
                aria-label={ex?.name}
                onIonChange={(e) => toggle(i, e.detail.checked)}
              />
              <IonLabel className={isOn ? 'done' : ''}>
                <h3>{ex?.name ?? '—'}</h3>
                <p>
                  {t('today.setsReps', { sets: item.sets, reps: item.reps })}
                  {ex?.nameMy ? ` · ${ex.nameMy}` : ''}
                </p>
                {s && <p className="lift-last">{t('today.lastBest', { last: formatKg(s.last), best: formatKg(s.best) })}</p>}
              </IonLabel>
              {ex?.videoUrl && (
                <IonButton slot="end" fill="clear" href={ex.videoUrl} target="_blank" aria-label={t('workouts.watchVideo')}>
                  <IonIcon slot="icon-only" icon={playCircle} />
                </IonButton>
              )}
              {isWeighted(ex) && (
                <IonButton
                  slot="end" size="small" className="kg-button" fill={kg !== undefined ? 'solid' : 'outline'}
                  color={best ? 'success' : 'primary'}
                  aria-label={kg !== undefined ? t('today.weightSet', { name: ex!.name, kg: formatKg(kg) }) : t('today.addWeight', { name: ex!.name })}
                  onClick={() => askWeight(i, item.exerciseId, ex!.name)}
                >
                  {kg !== undefined ? `${formatKg(kg)} kg` : <><IonIcon slot="start" icon={dumbbell} aria-hidden="true" />kg</>}
                </IonButton>
              )}
            </IonItem>
          );
        })}
      </IonList>
      <IonButton expand="block" className="ion-margin-top" disabled={busy} onClick={finish}>
        {t('today.finish')}
      </IonButton>
    </div>
  );
}
