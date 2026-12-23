import {
  IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonModal, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useClassSpots, useClasses, useGym, useMe } from '../data/queries';
import type { GymClass, OpenHours } from '../data/types';
import i18n from '../i18n';
import { todayKey } from '../lib/dates';
import { useAction } from '../lib/notify';
import {
  WEEKDAYS, classState, classesOn, formatClock, gymState, isoWeekday, nextDateOn, weekdayName,
} from '../lib/timetable';
import { arrowRight, calendar, check, clock } from '../lib/icons';

/** "5:30 AM – 9:30 PM", or "Closed". */
export function HoursText({ hours }: { hours: OpenHours | null }) {
  const { t, i18n } = useTranslation();
  if (!hours) return <>{t('timetable.closed')}</>;
  return <>{formatClock(hours.open, i18n.language)} – {formatClock(hours.close, i18n.language)}</>;
}

/**
 * Spots left and the member's Book / Booked / waiting-list button, for a class that takes bookings.
 * Tapping Booked or a waiting-list place asks before giving it up.
 */
function BookingLine({ c, date }: { c: GymClass; date: string }) {
  const { t } = useTranslation();
  const { data: me } = useMe();
  const { data: spots = [] } = useClassSpots();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const s = spots.find((x) => x.classId === c.id && x.date === date);
  if (!s || !c.spots || me?.role !== 'member') return null;
  const left = Math.max(0, c.spots - s.booked);
  const status = left > 0 ? t('booking.left', { count: left }) : s.waiting ? t('booking.fullWaiting', { count: s.waiting }) : t('booking.full');

  const book = () =>
    run(() => api.bookClass(me.id, c.id, date), {
      loading: 'toast.saving', success: (b) => i18n.t(b.waiting ? 'booking.didWait' : 'booking.didBook'),
    });
  const giveUp = () =>
    presentAlert({
      header: t(s.mine === 'waiting' ? 'booking.leaveTitle' : 'booking.cancelTitle'),
      message: s.mine === 'waiting' ? c.name : t('booking.cancelAsk', { name: c.name }),
      buttons: [
        { text: t('booking.keep'), role: 'cancel' },
        {
          text: t(s.mine === 'waiting' ? 'booking.leaveYes' : 'booking.cancelYes'),
          role: 'destructive',
          handler: () => void run(() => api.cancelBooking(me.id, c.id, date), {
            loading: 'toast.working', success: s.mine === 'waiting' ? 'booking.didLeave' : 'booking.didCancel',
          }),
        },
      ],
    });

  return (
    <div className="class-book">
      <span className="muted">{status}</span>
      {s.mine === 'booked' ? (
        <IonButton size="small" fill="outline" color="success" disabled={busy} onClick={giveUp}>
          <IonIcon slot="start" icon={check} aria-hidden="true" />{t('booking.booked')}
        </IonButton>
      ) : s.mine === 'waiting' ? (
        <IonButton size="small" fill="outline" color="medium" disabled={busy} onClick={giveUp}>
          {t('booking.waiting', { place: s.place ?? 1 })}
        </IonButton>
      ) : (
        <IonButton size="small" fill={left > 0 ? 'solid' : 'outline'} disabled={busy} onClick={book}
          aria-label={`${t(left > 0 ? 'booking.book' : 'booking.join')}: ${c.name}`}>
          {t(left > 0 ? 'booking.book' : 'booking.join')}
        </IonButton>
      )}
    </div>
  );
}

/** One class: time on the left, name and coach on the right. With `date`, members can book it. */
function ClassRow({ c, state, date }: { c: GymClass; state?: ReturnType<typeof classState>; date?: string }) {
  const { t, i18n } = useTranslation();
  return (
    <li className={`class-row${state === 'done' ? ' class-done' : ''}`}>
      <div className="class-time">
        <strong>{formatClock(c.startsAt, i18n.language)}</strong>
        <span>{t('timetable.minutes', { count: c.minutes })}</span>
      </div>
      <div className="class-info">
        <div className="class-name">
          {c.name}
          {state === 'now' && <IonBadge color="success">{t('timetable.onNow')}</IonBadge>}
          {state === 'done' && <span className="visually-hidden"> ({t('timetable.finished')})</span>}
        </div>
        {c.coach && <div className="muted">{t('timetable.with', { coach: c.coach })}</div>}
        {date && state !== 'done' && state !== 'now' && <BookingLine c={c} date={date} />}
      </div>
    </li>
  );
}

/** The whole week, today first: opening hours and classes for each day. */
export function WeekTimetable({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { data: gym } = useGym();
  const { data: classes = [] } = useClasses();
  const today = isoWeekday();
  const order = [...WEEKDAYS.slice(today - 1), ...WEEKDAYS.slice(0, today - 1)];
  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{t('timetable.week')}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {order.map((wd) => {
          const day = classesOn(classes, wd);
          return (
            <section key={wd} className="card week-day" aria-label={weekdayName(wd, i18n.language)}>
              <div className="row">
                <h3>{weekdayName(wd, i18n.language)}{wd === today && <span className="muted"> · {t('common.today')}</span>}</h3>
                <span className="spacer" />
                {gym?.hours && (
                  <span className={`week-hours${gym.hours[wd - 1] ? '' : ' muted'}`}>
                    <HoursText hours={gym.hours[wd - 1]} />
                  </span>
                )}
              </div>
              {day.length ? (
                <ul className="class-list">
                  {day.map((c) => (
                    <ClassRow key={c.id} c={c} date={nextDateOn(wd)} state={wd === today ? classState(c) : undefined} />
                  ))}
                </ul>
              ) : (
                <p className="muted no-classes">{t('timetable.noClasses')}</p>
              )}
            </section>
          );
        })}
        <div style={{ height: 24 }} />
      </IonContent>
    </IonModal>
  );
}

/** Today tab: open now or not, and today's classes. Hidden until the owner sets hours or classes. */
export function TodayAtGym() {
  const { t, i18n } = useTranslation();
  const { data: gym } = useGym();
  const { data: classes = [] } = useClasses();
  const [week, setWeek] = useState(false);
  if (!gym || (!gym.hours && classes.length === 0)) return null;

  const now = new Date();
  const wd = isoWeekday(now);
  const state = gymState(gym.hours, now);
  const today = classesOn(classes, wd);
  const lang = i18n.language;

  return (
    <>
      <h2 className="section-title">{t('timetable.todayTitle')}</h2>
      <div className="card at-gym">
        {state && (
          <div className="row gym-state">
            <IonIcon icon={clock} aria-hidden="true" />
            {state.kind === 'open' && (
              <><IonBadge color="success">{t('timetable.openNow')}</IonBadge><span>{t('timetable.until', { time: formatClock(state.until, lang) })}</span></>
            )}
            {state.kind === 'later' && (
              <><IonBadge color="medium">{t('timetable.closedNow')}</IonBadge><span>{t('timetable.opensAt', { time: formatClock(state.opens, lang) })}</span></>
            )}
            {state.kind === 'closed' && (
              <><IonBadge color="medium">{t('timetable.closedNow')}</IonBadge><span>{t('timetable.closedRestOfDay')}</span></>
            )}
          </div>
        )}
        {today.length ? (
          <ul className="class-list">{today.map((c) => <ClassRow key={c.id} c={c} state={classState(c, now)} date={todayKey(now)} />)}</ul>
        ) : (
          <p className="muted no-classes">{t('timetable.noClassesToday')}</p>
        )}
        <IonButton fill="clear" expand="block" onClick={() => setWeek(true)}>
          <IonIcon slot="start" icon={calendar} aria-hidden="true" />
          {t('timetable.seeWeek')}<IonIcon slot="end" icon={arrowRight} aria-hidden="true" />
        </IonButton>
      </div>
      <WeekTimetable isOpen={week} onClose={() => setWeek(false)} />
    </>
  );
}

/** Me tab: today's hours and a button for the week's timetable. */
export function GymHoursLine() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data: classes = [] } = useClasses();
  const [week, setWeek] = useState(false);
  if (!gym || (!gym.hours && classes.length === 0)) return null;
  return (
    <>
      {gym.hours && (
        <div className="row gym-hours-line">
          <IonIcon icon={clock} aria-hidden="true" />
          <span>{t('timetable.todayHours')} <HoursText hours={gym.hours[isoWeekday() - 1]} /></span>
        </div>
      )}
      <IonButton fill="outline" expand="block" onClick={() => setWeek(true)}>
        <IonIcon slot="start" icon={calendar} aria-hidden="true" />
        {t('timetable.seeWeek')}
      </IonButton>
      <WeekTimetable isOpen={week} onClose={() => setWeek(false)} />
    </>
  );
}

