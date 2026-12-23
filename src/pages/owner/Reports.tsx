import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage,
  IonRefresher, IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BarChart from '../../components/BarChart';
import { ErrorState, LoadingState } from '../../components/Mascot';
import { Money, StatTile } from '../../components/Tiles';
import { api } from '../../data/api';
import { useClassReport, usePtReport } from '../../data/queries';
import type { GymReport } from '../../data/types';
import { formatMMK, formatMonth, formatWeekdayDate, todayKey } from '../../lib/dates';
import { useSession } from '../../store/session';
import BranchPicker from '../../components/BranchPicker';
import UserAvatar from '../../components/UserAvatar';
import { useBranchView } from '../../lib/branches';
import { arrowDown, arrowUp, chevronLeft, chevronRight, people, personAdd, receipt, turnstile } from '../../lib/icons';

const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  return todayKey(new Date(y, m - 1 + by, 1)).slice(0, 7);
};

/** Gyms keep these hours; hours outside are shown only when someone actually came then. */
const OPEN_FROM = 5;
const OPEN_TO = 22;

/** The owner's monthly report: income, members and visits, worked out on the server. */
export default function Reports() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const gymId = useSession((s) => s.gymId);
  const qc = useQueryClient();
  const thisMonth = todayKey().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const branch = useBranchView().current?.id ?? null;
  const { data: report, isFetching, isError, refetch } = useQuery({
    queryKey: ['report', gymId, month, branch],
    queryFn: () => api.report(gymId!, month, branch),
    enabled: !!gymId,
    // Keep last month's numbers on screen while the next month loads.
    placeholderData: keepPreviousData,
  });

  const [y, m] = month.split('-').map(Number);
  const monthName = formatMonth(new Date(y, m - 1, 1), lang);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} />
          </IonButtons>
          <IonTitle>{t('report.title')}</IonTitle>
        </IonToolbar>
        <IonToolbar>
          <div className="month-switch">
            <IonButton fill="outline" aria-label={t('report.prevMonth')} onClick={() => setMonth(shiftMonth(month, -1))}>
              <IonIcon slot="icon-only" icon={chevronLeft} />
            </IonButton>
            <strong aria-live="polite">{monthName}</strong>
            <IonButton fill="outline" aria-label={t('report.nextMonth')} disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))}>
              <IonIcon slot="icon-only" icon={chevronRight} />
            </IonButton>
          </div>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await Promise.all([qc.invalidateQueries({ queryKey: ['report'] }), qc.invalidateQueries({ queryKey: ['classReport'] }), qc.invalidateQueries({ queryKey: ['ptReport'] })]); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />
        {!report ? (
          isError ? <ErrorState onRetry={() => void refetch()} /> : <LoadingState />
        ) : (
          <div style={{ opacity: isFetching && report.month !== month ? 0.5 : 1 }}>
            <IncomeCard report={report} />
            <VisitsCards report={report} lang={lang} />
            <TrainingCard month={month} />
            <ClassesCard month={month} />
          </div>
        )}
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}

/** Personal training per coach: sessions taken, members trained, packs sold and their income. For the whole gym. */
function TrainingCard({ month }: { month: string }) {
  const { t } = useTranslation();
  const { data } = usePtReport(month);
  if (!data || (data.coaches.length === 0 && data.open === 0)) return null;
  const sessions = data.coaches.reduce((n, c) => n + c.sessions, 0);
  const income = data.coaches.reduce((n, c) => n + c.income, 0);
  return (
    <>
      <h2 className="section-title">{t('pt.title')}</h2>
      <div className="card pt-report">
        <div className="pt-report-totals">
          <div><strong>{sessions}</strong><span className="muted">{t('pt.reportSessions')}</span></div>
          <div><strong><Money text={formatMMK(income)} /></strong><span className="muted">{t('pt.reportSold')}</span></div>
        </div>
        {data.coaches.length > 0 && (
          <ul>
            {data.coaches.map((c) => (
              <li key={c.coach}>
                <strong>{c.coach || t('pt.noCoach')}</strong>
                <span className="muted">
                  {t('pt.coachLine', { sessions: c.sessions, members: c.members })}
                  {c.packs > 0 && ` · ${t('pt.coachSold', { count: c.packs, amount: formatMMK(c.income) })}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {data.owed > 0 && <p className="muted pt-owed">{t('pt.owed', { sessions: data.owed, packs: data.open })}</p>}
      </div>
    </>
  );
}

/** Per class: spots booked, how many came and how many didn't; and members who often book and don't come. For the whole gym. */
function ClassesCard({ month }: { month: string }) {
  const { t } = useTranslation();
  const { data } = useClassReport(month);
  if (!data || data.classes.length === 0) return null;
  return (
    <>
      <h2 className="section-title">{t('attendance.reportTitle')}</h2>
      <div className="card class-report">
        <ul>
          {data.classes.map((c) => {
            const marked = c.came + c.missed;
            return (
              <li key={c.name}>
                <div className="class-report-head">
                  <strong>{c.name}</strong>
                  <span className="muted">{t('attendance.sessions', { count: c.sessions })}</span>
                </div>
                <span className="class-report-track" aria-hidden="true">
                  <span className="came" style={{ width: `${(c.came / c.booked) * 100}%` }} />
                  <span className="missed" style={{ width: `${(c.missed / c.booked) * 100}%` }} />
                </span>
                <p className="muted">
                  {t('attendance.reportLine', { booked: c.booked, came: c.came, missed: c.missed })}
                  {c.unmarked > 0 && ` · ${t('attendance.unmarked', { count: c.unmarked })}`}
                  {marked > 0 && ` · ${t('attendance.showRate', { rate: Math.round((c.came / marked) * 100) })}`}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="muted class-report-key">
          <span className="key came" aria-hidden="true" />{t('attendance.came')}
          <span className="key missed" aria-hidden="true" />{t('attendance.missed')}
        </p>
      </div>
      {data.missers.length > 0 && (
        <>
          <h2 className="section-title">{t('attendance.missersTitle')}</h2>
          <p className="muted pad">{t('attendance.missersHint')}</p>
          <IonList inset>
            {data.missers.map((m) => (
              <IonItem key={m.memberId} routerLink={`/owner/members/${m.memberId}`}>
                <UserAvatar slot="start" id={m.memberId} />
                <IonLabel>{m.name}</IonLabel>
                <IonNote slot="end">{t('attendance.missedOf', { missed: m.missed, booked: m.booked })}</IonNote>
              </IonItem>
            ))}
          </IonList>
        </>
      )}
    </>
  );
}

function IncomeCard({ report }: { report: GymReport }) {
  const { t } = useTranslation();
  const change = report.income - report.incomePrev;
  const top = Math.max(1, ...report.byMethod.map((b) => b.amount));
  return (
    <>
      <div className="card">
        <p className="card-title">{t('report.income')}</p>
        <div className="big-number"><Money text={formatMMK(report.income)} /></div>
        {report.incomePrev > 0 || report.income > 0 ? (
          <p className={`report-delta ${change > 0 ? 'up' : change < 0 ? 'down' : ''}`}>
            {change !== 0 && <IonIcon icon={change > 0 ? arrowUp : arrowDown} aria-hidden="true" />}
            {report.incomePrev > 0
              ? t('report.vsLast', { amount: `${change > 0 ? '+' : change < 0 ? '−' : '±'}${formatMMK(Math.abs(change))}` })
              : t('report.noPrev')}
          </p>
        ) : null}

        <p className="card-title" style={{ marginTop: 16 }}>{t('report.byMethod')}</p>
        {report.byMethod.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>{t('report.noPayments')}</p>
        ) : (
          <ul className="method-bars">
            {report.byMethod.map((b) => (
              <li key={b.method}>
                <span className="method-name">
                  {t(`pay.${b.method}`)}
                  <span className="muted"> · {t('report.paymentsCount', { count: b.count })}</span>
                </span>
                <span className="method-track" aria-hidden="true">
                  <span className="method-fill" style={{ width: `${(b.amount / top) * 100}%` }} />
                </span>
                <span className="method-amount">{formatMMK(b.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="stats">
        <StatTile icon={receipt} tone="orange" value={report.payments} label={t('report.payments')} />
        <StatTile icon={personAdd} tone="green" value={report.newMembers} label={t('report.newMembers')} />
        <StatTile icon={turnstile} tone="blue" value={report.visits} label={t('report.visits')} />
        <StatTile icon={people} tone="purple" value={report.visitors} label={t('report.visitors')} />
      </div>
    </>
  );
}

function VisitsCards({ report, lang }: { report: GymReport; lang: string }) {
  const { t } = useTranslation();
  const [y, m] = report.month.split('-').map(Number);
  const dayName = (i: number) => formatWeekdayDate(new Date(y, m - 1, i + 1), lang);

  // Opening hours, widened to any hour someone actually came.
  const used = report.byHour.flatMap((v, h) => (v > 0 ? [h] : []));
  const from = Math.min(OPEN_FROM, ...used);
  const to = Math.max(OPEN_TO, ...used);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const hourName = (h: number) => `${String(h).padStart(2, '0')}:00`;

  if (report.visits === 0) {
    return (
      <div className="card">
        <p className="card-title">{t('report.perDay')}</p>
        <p className="muted" style={{ margin: 0 }}>{t('report.noVisits')}</p>
      </div>
    );
  }

  return (
    <>
      <div className="card">
        <p className="card-title">{t('report.perDay')}</p>
        <BarChart
          values={report.byDay}
          names={report.byDay.map((_, i) => dayName(i))}
          showTick={(i) => i === 0 || (i + 1) % 5 === 0}
          tick={(i) => String(i + 1)}
          describe={(i) => `${dayName(i)} · ${t('report.visitsCount', { count: report.byDay[i] })}`}
          hint={t('report.tapHint')}
          title={t('report.perDay')}
          nameHeader={t('report.day')}
          valueHeader={t('report.visits')}
        />
      </div>
      <div className="card">
        <p className="card-title">{t('report.perHour')}</p>
        <BarChart
          values={hours.map((h) => report.byHour[h])}
          names={hours.map(hourName)}
          showTick={(i) => hours[i] % 3 === 0}
          tick={(i) => String(hours[i])}
          describe={(i) => `${hourName(hours[i])}–${hourName(hours[i] + 1)} · ${t('report.visitsCount', { count: report.byHour[hours[i]] })}`}
          hint={t('report.tapHint')}
          title={t('report.perHour')}
          nameHeader={t('report.hour')}
          valueHeader={t('report.visits')}
        />
        <p className="muted" style={{ fontSize: 'var(--fs-caption)', margin: '8px 0 0' }}>{t('report.hourHint')}</p>
      </div>
    </>
  );
}
