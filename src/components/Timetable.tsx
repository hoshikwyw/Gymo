import {
  IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { arrowForward, calendarOutline, timeOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClasses, useGym } from '../data/queries';
import type { GymClass, OpenHours } from '../data/types';
import {
  WEEKDAYS, classState, classesOn, formatClock, gymState, isoWeekday, weekdayName,
} from '../lib/timetable';

/** "5:30 AM – 9:30 PM", or "Closed". */
export function HoursText({ hours }: { hours: OpenHours | null }) {
  const { t, i18n } = useTranslation();
  if (!hours) return <>{t('timetable.closed')}</>;
  return <>{formatClock(hours.open, i18n.language)} – {formatClock(hours.close, i18n.language)}</>;
}

/** One class: time on the left, name and coach on the right. */
function ClassRow({ c, state }: { c: GymClass; state?: ReturnType<typeof classState> }) {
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
                <ul className="class-list">{day.map((c) => <ClassRow key={c.id} c={c} />)}</ul>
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
            <IonIcon icon={timeOutline} aria-hidden="true" />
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
          <ul className="class-list">{today.map((c) => <ClassRow key={c.id} c={c} state={classState(c, now)} />)}</ul>
        ) : (
          <p className="muted no-classes">{t('timetable.noClassesToday')}</p>
        )}
        <IonButton fill="clear" expand="block" onClick={() => setWeek(true)}>
          <IonIcon slot="start" icon={calendarOutline} aria-hidden="true" />
          {t('timetable.seeWeek')}<IonIcon slot="end" icon={arrowForward} aria-hidden="true" />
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
          <IonIcon icon={timeOutline} aria-hidden="true" />
          <span>{t('timetable.todayHours')} <HoursText hours={gym.hours[isoWeekday() - 1]} /></span>
        </div>
      )}
      <IonButton fill="outline" expand="block" onClick={() => setWeek(true)}>
        <IonIcon slot="start" icon={calendarOutline} aria-hidden="true" />
        {t('timetable.seeWeek')}
      </IonButton>
      <WeekTimetable isOpen={week} onClose={() => setWeek(false)} />
    </>
  );
}

