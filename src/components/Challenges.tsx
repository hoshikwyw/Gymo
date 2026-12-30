import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useBadges, useChallenges, useCheckIns, useMembers, useMyCheckIns } from '../data/queries';
import type { BadgeIcon, Challenge, User } from '../data/types';
import {
  BADGE_ICONS, GOALS, ICON_OF, daysDone, earnedDay, daysLeft, hasBadge, monthRange, runningChallenges, spanDays, upcomingChallenges,
} from '../lib/challenges';
import { formatDay, todayKey } from '../lib/dates';
import { useAction } from '../lib/notify';
import { useIsOwner, useSession } from '../store/session';
import ChipButton from './ChipButton';
import UserAvatar from './UserAvatar';

/** A round badge: gold when earned, gray before. */
export function BadgeMark({ icon, earned, size = 'normal' }: { icon: BadgeIcon; earned: boolean; size?: 'normal' | 'small' }) {
  return (
    <span className={`badge-mark ${size}${earned ? ' earned' : ''}`} aria-hidden="true">
      <IonIcon icon={ICON_OF[icon]} />
    </span>
  );
}

/** A progress bar that screen readers read as "8 of 12". */
function Progress({ done, goal, label }: { done: number; goal: number; label: string }) {
  return (
    <div className="challenge-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(done, goal)} aria-label={label}>
      <div style={{ width: `${Math.min(100, (done / goal) * 100)}%` }} />
    </div>
  );
}

/** On the member's Today: each running challenge (and those starting within a week) with their days so far. */
export function ChallengeCards({ me }: { me: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: list = [] } = useChallenges();
  const { data: badges = [] } = useBadges();
  const { data: checkIns = [] } = useMyCheckIns();
  const today = todayKey();
  const soon = upcomingChallenges(list, today).filter((c) => spanDays(today, c.starts) <= 8);
  const shown = [...runningChallenges(list, today), ...soon];
  if (shown.length === 0) return null;
  return (
    <>
      {shown.map((c) => {
        const done = daysDone(checkIns, me.id, c);
        const earned = hasBadge(badges, c.id, me.id);
        const started = c.starts <= today;
        return (
          <div key={c.id} className={`card challenge-card${earned ? ' earned' : ''}`} data-testid="challenge-card">
            <BadgeMark icon={c.icon} earned={earned} />
            <div className="challenge-body">
              <h3>{c.title}</h3>
              <p className="challenge-line">
                {earned ? t('challenges.earned') : started ? t('challenges.progress', { done: Math.min(done, c.goal), goal: c.goal })
                  : t('challenges.startsOn', { date: formatDay(c.starts, lang) })}
              </p>
              <Progress done={started ? done : 0} goal={c.goal} label={t('challenges.progress', { done: Math.min(done, c.goal), goal: c.goal })} />
              {started && !earned && <p className="muted challenge-left">{t('challenges.left', { count: daysLeft(c, today) })}</p>}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** On the member's Me: the badges they earned. Nothing when the gym has no challenges. */
export function BadgeShelf({ me }: { me: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: list = [] } = useChallenges();
  const { data: badges = [] } = useBadges();
  if (list.length === 0) return null;
  const mine = badges.filter((b) => b.memberId === me.id).sort((a, b) => b.earnedAt.localeCompare(a.earnedAt));
  return (
    <div className="card badge-shelf" data-testid="badge-shelf">
      <p className="card-title" style={{ margin: 0 }}>{t('challenges.badges')}</p>
      {mine.length === 0 ? <p className="muted" style={{ marginBottom: 0 }}>{t('challenges.noBadges')}</p> : (
        <ul className="badge-list">
          {mine.map((b) => {
            const c = list.find((x) => x.id === b.challengeId);
            if (!c) return null;
            return (
              <li key={b.challengeId}>
                <BadgeMark icon={c.icon} earned />
                <span className="badge-title">{c.title}</span>
                <span className="muted badge-date">{t('challenges.earnedOn', { date: formatDay(earnedDay(b), lang) })}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Next to a name on the leaderboard: how many badges they have. */
export function BadgeCount({ memberId }: { memberId: string }) {
  const { t } = useTranslation();
  const { data: badges = [] } = useBadges();
  const count = badges.filter((b) => b.memberId === memberId).length;
  if (count === 0) return null;
  return (
    <span className="lb-badges" aria-label={t('challenges.badgeCount', { count })}>
      <IonIcon icon={ICON_OF.medal} aria-hidden="true" />{count}
    </span>
  );
}

/** The owner sets a challenge: name, days to come, when and the badge. */
export function ChallengeModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const gymId = useSession((s) => s.gymId) ?? '';
  const userId = useSession((s) => s.userId) ?? '';
  const fresh = () => ({ title: '', goal: 12, ...monthRange(0), icon: 'medal' as BadgeIcon });
  const [form, setForm] = useState(fresh);
  const span = spanDays(form.starts, form.ends);
  const tooBig = form.goal > span;
  const valid = form.title.trim().length > 0 && span > 0 && span <= 93 && !tooBig && form.goal >= 1 && form.ends >= todayKey();
  const month = (offset: number) => { const r = monthRange(offset); return form.starts === r.starts && form.ends === r.ends; };

  const save = async () => {
    const done = await run(() => api.addChallenge(gymId, { ...form, title: form.title.trim() }, userId), {
      loading: 'toast.saving', success: 'challenges.added',
    });
    if (done) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onWillPresent={() => setForm(fresh())} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('challenges.addTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack challenge-form">
          <IonInput label={t('challenges.name')} labelPlacement="stacked" fill="outline" maxlength={60} value={form.title}
            placeholder={t('challenges.namePlaceholder')} data-testid="challenge-name"
            onIonInput={(e) => setForm({ ...form, title: String(e.detail.value ?? '') })} />
          <div>
            <div className="field-label">{t('challenges.goal')}</div>
            <div className="chips" role="radiogroup" aria-label={t('challenges.goal')}>
              {GOALS.map((g) => (
                <ChipButton key={g} selected={form.goal === g} onClick={() => setForm({ ...form, goal: g })}>{t('challenges.days', { count: g })}</ChipButton>
              ))}
            </div>
            <IonInput label={t('challenges.goalOther')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" min={1} max={100}
              className="challenge-goal" value={form.goal} data-testid="challenge-goal"
              onIonInput={(e) => setForm({ ...form, goal: Math.max(0, Math.round(Number(e.detail.value) || 0)) })} />
          </div>
          <div>
            <div className="field-label">{t('challenges.when')}</div>
            <div className="chips" role="radiogroup" aria-label={t('challenges.when')}>
              <ChipButton selected={month(0)} onClick={() => setForm({ ...form, ...monthRange(0) })}>{t('challenges.thisMonth')}</ChipButton>
              <ChipButton selected={month(1)} onClick={() => setForm({ ...form, ...monthRange(1) })}>{t('challenges.nextMonth')}</ChipButton>
            </div>
            <div className="closure-dates">
              <IonInput label={t('challenges.from')} labelPlacement="stacked" fill="outline" type="date" value={form.starts} data-testid="challenge-from"
                onIonInput={(e) => setForm({ ...form, starts: String(e.detail.value ?? '') })} />
              <IonInput label={t('challenges.to')} labelPlacement="stacked" fill="outline" type="date" min={form.starts} value={form.ends} data-testid="challenge-to"
                onIonInput={(e) => setForm({ ...form, ends: String(e.detail.value ?? '') })} />
            </div>
            {tooBig && span > 0 && <p className="closure-span bad" role="alert">{t('challenges.goalTooBig', { count: span })}</p>}
          </div>
          <div>
            <div className="field-label">{t('challenges.badge')}</div>
            <div className="badge-picker" role="radiogroup" aria-label={t('challenges.badge')}>
              {BADGE_ICONS.map((i) => (
                <button key={i} type="button" role="radio" aria-checked={form.icon === i} aria-label={t(`challenges.icons.${i}`)}
                  className={form.icon === i ? 'on' : ''} onClick={() => setForm({ ...form, icon: i })}>
                  <BadgeMark icon={i} earned={form.icon === i} />
                </button>
              ))}
            </div>
          </div>
          <IonButton expand="block" disabled={!valid || busy} onClick={() => void save()} data-testid="challenge-save">{t('challenges.save')}</IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}

/** For the owner and desk: each member's days in a challenge, the finished first. The owner removes it here. */
export function ChallengeSheet({ challenge, onClose }: { challenge?: Challenge; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: members = [] } = useMembers();
  const { data: checkIns = [] } = useCheckIns();
  const { data: badges = [] } = useBadges();
  const isOwner = useIsOwner();
  const userId = useSession((s) => s.userId) ?? '';
  const { run } = useAction();
  const [presentAlert] = useIonAlert();
  const c = challenge;
  const rows = c ? members.map((m) => ({ m, done: daysDone(checkIns, m.id, c), earned: hasBadge(badges, c.id, m.id) }))
    .filter((r) => r.done > 0 || r.earned)
    .sort((a, b) => Number(b.earned) - Number(a.earned) || b.done - a.done || a.m.name.localeCompare(b.m.name)) : [];
  const earnedCount = c ? badges.filter((b) => b.challengeId === c.id).length : 0;

  const remove = () => c && presentAlert({
    header: t('challenges.removeTitle'),
    message: t('challenges.removeHint', { count: earnedCount }),
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      {
        text: t('challenges.removeYes'), role: 'destructive',
        handler: () => void run(() => api.removeChallenge(c.id, userId), { loading: 'toast.saving', success: 'challenges.removed' }).then((d) => d && onClose()),
      },
    ],
  });

  return (
    <IonModal isOpen={!!c} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
          <IonTitle>{c?.title}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {c && (
          <div className="stack" data-testid="challenge-sheet">
            <div className="row" style={{ gap: 12, alignItems: 'center' }}>
              <BadgeMark icon={c.icon} earned />
              <div>
                <strong>{t('challenges.days', { count: c.goal })}</strong>
                <div className="muted">{formatDay(c.starts, lang)} – {formatDay(c.ends, lang)} · {t('challenges.finished', { count: earnedCount })}</div>
              </div>
            </div>
            <h2 className="section-title" style={{ margin: '8px 0 0' }}>{t('challenges.members')}</h2>
            {rows.length === 0 ? <p className="muted">{t('challenges.nobodyYet')}</p> : (
              <IonList inset className="challenge-members">
                {rows.map(({ m, done, earned }) => (
                  <IonItem key={m.id} lines="full">
                    <UserAvatar id={m.id} slot="start" />
                    <IonLabel>
                      <h3>{m.name}</h3>
                      <Progress done={done} goal={c.goal} label={t('challenges.progress', { done: Math.min(done, c.goal), goal: c.goal })} />
                    </IonLabel>
                    <span slot="end" className={`challenge-count${earned ? ' earned' : ''}`}>
                      {earned ? <BadgeMark icon={c.icon} earned size="small" /> : `${done}/${c.goal}`}
                    </span>
                  </IonItem>
                ))}
              </IonList>
            )}
            {isOwner && (
              <IonButton expand="block" fill="clear" color="danger" onClick={() => void remove()} data-testid="challenge-remove">
                {t('challenges.removeYes')}
              </IonButton>
            )}
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}
