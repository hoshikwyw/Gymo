import {
  IonButton, IonCheckbox, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage,
  IonProgressBar, IonRefresher, IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { checkmarkCircle, flame, megaphoneOutline, playCircleOutline, qrCodeOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import CheckInScanner from '../../components/CheckInScanner';
import ContactButtons from '../../components/ContactButtons';
import { EmptyState } from '../../components/Mascot';
import StatusBadge from '../../components/StatusBadge';
import { api } from '../../data/api';
import {
  useAnnouncements, useExercises, useGym, useMe, useMyCheckIns, usePlan, useWorkoutLogs,
} from '../../data/queries';
import type { WorkoutPlan } from '../../data/types';
import {
  STREAK_VISITS, formatDate, membershipStatus, membershipText, thisWeekKeys, timeAgo, todayKey, weekStreak,
} from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';

export default function Today() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: gym } = useGym();
  const { data: checkIns = [] } = useMyCheckIns();
  const { data: announcements = [] } = useAnnouncements();
  const { data: plan } = usePlan(me?.planId ?? undefined);
  const { run, busy } = useAction();

  const status = membershipStatus(me?.membershipEnd);
  const canTrain = status === 'active' || status === 'expiring';
  const today = todayKey();
  const checkedInToday = checkIns.some((c) => todayKey(new Date(c.at)) === today);
  // This week, Monday first: one dot per day, filled on days with a check-in.
  const visitedDays = new Set(checkIns.map((c) => todayKey(new Date(c.at))));
  const week = thisWeekKeys();
  const visitsThisWeek = week.filter((d) => visitedDays.has(d)).length;
  const streak = weekStreak(checkIns.map((c) => c.at));
  const visitsToKeep = Math.max(0, STREAK_VISITS - streak.thisWeek);

  const [scanning, setScanning] = useState(false);
  const checkIn = async (code: string) =>
    (await run(() => api.checkIn(me!.id, code), { loading: 'toast.working', success: 'toast.checkedIn' })) !== undefined;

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

        {me && (
          <div className={`hero${canTrain ? '' : ' hero-expired'}`}>
            <div className="hero-top">
              <div className="hero-greeting">{t('today.hello', { name: me.name })}</div>
              <StatusBadge end={me.membershipEnd} />
            </div>
            <div className="big-number" style={{ marginTop: 12, fontSize: canTrain ? undefined : 24 }}>
              {canTrain ? membershipText(t, me.membershipEnd) : t('today.noMembership')}
            </div>
            <div style={{ opacity: 0.9 }}>
              {canTrain
                ? t('members.endsOn', { date: formatDate(me.membershipEnd!, i18n.language) })
                : t('today.renewHint')}
            </div>
            <div className="week">
              <div className="week-dots" aria-hidden="true">
                {week.map((d) => (
                  <span key={d} className={`${visitedDays.has(d) ? 'on' : ''}${d === today ? ' today' : ''}`} />
                ))}
              </div>
              <span>{t('today.visitsWeek', { count: visitsThisWeek })}</span>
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
              <div className="checked-in-pill">
                <IonIcon icon={checkmarkCircle} />
                {t('today.checkedIn')}
              </div>
            )}
            {canTrain && !checkedInToday && (
              <IonButton expand="block" color="light" className="ion-margin-top" disabled={busy} onClick={() => setScanning(true)}>
                <IonIcon slot="start" icon={qrCodeOutline} />
                {t('today.checkIn')}
              </IonButton>
            )}
            {!canTrain && gym && (
              <div className="ion-margin-top">
                <div style={{ fontWeight: 600, marginBottom: 6 }}>{t('today.callGym')}</div>
                <ContactButtons phone={gym.phone} onDark />
              </div>
            )}
          </div>
        )}

        <h2 className="section-title">{t('today.workout')}</h2>
        {me && !me.planId && <EmptyState>{t('today.noPlan')}</EmptyState>}
        {me && plan && <WorkoutCard memberId={me.id} plan={plan} dayIndex={(me.planDay ?? 0) % plan.days.length} />}

        {announcements.length > 0 && (
          <>
            <h2 className="section-title">{t('today.announcements')}</h2>
            <IonList inset>
              {announcements.slice(0, 3).map((a) => (
                <IonItem key={a.id}>
                  <IonLabel className="ion-text-wrap">
                    <h3><IonIcon className="inline-icon" icon={megaphoneOutline} aria-hidden="true" />{a.title}</h3>
                    <p>{a.body}</p>
                    <IonNote style={{ fontSize: 12 }}>{timeAgo(a.createdAt)}</IonNote>
                  </IonLabel>
                </IonItem>
              ))}
            </IonList>
          </>
        )}
        <div style={{ height: 24 }} />
        <CheckInScanner isOpen={scanning} onClose={() => setScanning(false)} onCode={checkIn} />
      </IonContent>
    </IonPage>
  );
}

/** Ticked items survive closing the app: they are kept per member, plan day and date. */
function useChecklist(key: string) {
  const [checked, setChecked] = useState<number[]>(() => JSON.parse(localStorage.getItem(key) ?? '[]'));
  useEffect(() => setChecked(JSON.parse(localStorage.getItem(key) ?? '[]')), [key]);
  const update = (next: number[]) => {
    setChecked(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  const clear = () => {
    setChecked([]);
    localStorage.removeItem(key);
  };
  return { checked, update, clear };
}

function WorkoutCard({ memberId, plan, dayIndex }: { memberId: string; plan: WorkoutPlan; dayIndex: number }) {
  const { t } = useTranslation();
  const { data: exercises = [] } = useExercises();
  const { data: logs = [] } = useWorkoutLogs();
  const { run, busy } = useAction();
  const [another, setAnother] = useState(false);
  const day = plan.days[dayIndex];
  const { checked, update, clear } = useChecklist(`gymo-checklist:${memberId}:${plan.id}:${dayIndex}:${todayKey()}`);

  const doneToday = logs.some((l) => todayKey(new Date(l.doneAt)) === todayKey());
  if (doneToday && !another) {
    return (
      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 40 }}>🏆</div>
        <div style={{ fontWeight: 700, fontSize: 17 }}>{t('today.doneToday')}</div>
        <div className="muted">{t('today.nextUp', { title: day.title })}</div>
        <IonButton fill="clear" size="small" onClick={() => setAnother(true)}>{t('today.startAnother')}</IonButton>
      </div>
    );
  }

  const toggle = (i: number, on: boolean) => update(on ? [...new Set([...checked, i])] : checked.filter((x) => x !== i));

  const finish = async () => {
    if (checked.length === 0) {
      toast.warning(t('today.pickOne'));
      return;
    }
    const completed = checked.map((i) => day.items[i]?.exerciseId).filter(Boolean);
    const ok = await run(() => api.finishWorkout(memberId, completed), { loading: 'toast.saving', success: 'toast.workoutDone' });
    if (ok) {
      clear();
      setAnother(false);
    }
  };

  return (
    <div className="card" style={{ paddingBottom: 12 }}>
      <div className="row">
        <div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{day.title}</div>
          <div className="muted" style={{ fontSize: 13 }}>{plan.name}</div>
        </div>
        <span className="spacer" />
        <div className="muted" style={{ fontSize: 13 }}>
          {t('today.progress', { done: checked.length, total: day.items.length })}
        </div>
      </div>
      <IonProgressBar value={day.items.length ? checked.length / day.items.length : 0} style={{ margin: '10px 0', borderRadius: 4 }} />
      <IonList lines="full" style={{ background: 'transparent' }}>
        {day.items.map((item, i) => {
          const ex = exercises.find((e) => e.id === item.exerciseId);
          const isOn = checked.includes(i);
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
              </IonLabel>
              {ex?.videoUrl && (
                <IonButton slot="end" fill="clear" href={ex.videoUrl} target="_blank" aria-label={t('workouts.watchVideo')}>
                  <IonIcon slot="icon-only" icon={playCircleOutline} />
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
