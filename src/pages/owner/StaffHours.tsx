import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal,
  IonPage, IonRefresher, IonRefresherContent, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShiftList } from '../../components/StaffShifts';
import { ErrorState, LoadingState } from '../../components/Mascot';
import { Money } from '../../components/Tiles';
import UserAvatar from '../../components/UserAvatar';
import { api } from '../../data/api';
import { useStaffMonth, useStaffPay, useStaffShifts } from '../../data/queries';
import type { StaffMonthRow } from '../../data/types';
import i18n from '../../i18n';
import { useBranchView } from '../../lib/branches';
import { formatDate, formatMMK, formatMonth, shiftMonth, todayKey } from '../../lib/dates';
import { chevronLeft, chevronRight } from '../../lib/icons';
import { toast, useAction } from '../../lib/notify';
import { hoursText } from '../../lib/shifts';

/**
 * The owner's staff attendance and salary, month by month: days at work, hours and late days
 * from clocking in and out at the desk QR, and paying the month's salary (it goes into expenses).
 */
export default function StaffHours() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const thisMonth = todayKey().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const query = useStaffMonth(month);
  const rows = query.data ?? [];
  const view = useBranchView();
  const shown = rows.filter((r) => !view.current || !r.branchId || r.branchId === view.current.id);
  const [open, setOpen] = useState<StaffMonthRow | null>(null);
  const [alert] = useIonAlert();
  const { run, busy } = useAction();
  const [y, m] = month.split('-').map(Number);
  const monthName = formatMonth(new Date(y, m - 1, 1), lang);

  const pay = (r: StaffMonthRow) =>
    void alert({
      header: t('shift.payTitle', { name: r.name, month: monthName }),
      message: t('shift.payHint'),
      inputs: [{ name: 'amount', type: 'number', min: 1, value: r.salary ?? '', placeholder: t('shift.amount'), attributes: { 'aria-label': t('shift.amount') } }],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('shift.payButton'),
          handler: (v: { amount: string }) => {
            const amount = Number(v.amount);
            if (!Number.isInteger(amount) || amount < 1) {
              toast.warning(i18n.t('shift.amountHint'));
              return false;
            }
            void run(() => api.paySalary(r.staffId, month, amount), { success: () => i18n.t('shift.paid', { name: r.name }) });
            return true;
          },
        },
      ],
    });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('shift.pageTitle')}</IonTitle>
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
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <p className="muted pad">{t('shift.ownerHint')}</p>

        {query.isPending ? (
          <LoadingState />
        ) : query.isError && !query.data ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : shown.length === 0 ? (
          <div className="empty">{t('shift.noStaff')}</div>
        ) : (
          <IonList inset className="staff-hours">
            {shown.map((r) => (
              <IonItem key={r.staffId} className="staff-hours-row">
                <IonLabel className="ion-text-wrap">
                  <button type="button" className="staff-hours-head" onClick={() => setOpen(r)} aria-label={t('shift.details', { name: r.name })}>
                    <UserAvatar id={r.staffId} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3>
                        {r.name}
                        {r.onShift && <span className="on-shift">{t('shift.atWork')}</span>}
                      </h3>
                      <p>
                        {t('shift.days', { count: r.days })} · {hoursText(t, r.minutes)}
                        {r.lateDays > 0 && <span className="shift-late"> · {t('shift.lateDays', { count: r.lateDays })}</span>}
                      </p>
                      <p>
                        {r.salary !== null ? <>{t('shift.salary')}: <Money text={formatMMK(r.salary)} /></> : t('shift.noSalary')}
                        {r.shiftStart && ` · ${t('shift.startsAt', { time: r.shiftStart })}`}
                      </p>
                    </div>
                  </button>
                  {r.paid ? (
                    <p className="salary-paid">
                      {t('shift.paidOn', { amount: formatMMK(r.paid.amount), date: formatDate(r.paid.paidAt, lang) })}
                    </p>
                  ) : (
                    <IonButton size="small" disabled={busy} onClick={() => pay(r)}>
                      {t('shift.payFor', { month: monthName })}
                    </IonButton>
                  )}
                </IonLabel>
              </IonItem>
            ))}
          </IonList>
        )}
        <div style={{ height: 24 }} />
        <StaffModal row={open} month={month} onClose={() => setOpen(null)} />
      </IonContent>
    </IonPage>
  );
}

/** One staff member: salary and shift start to set, and the month's shifts. */
function StaffModal({ row, month, onClose }: { row: StaffMonthRow | null; month: string; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={!!row} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{row?.name}</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {/* Keyed by person so the form starts from their saved values each time it opens. */}
        {row && <PayForm key={row.staffId} staffId={row.staffId} />}
        {row && <Shifts staffId={row.staffId} month={month} />}
      </IonContent>
    </IonModal>
  );
}

function Shifts({ staffId, month }: { staffId: string; month: string }) {
  const { t } = useTranslation();
  const { data = [] } = useStaffShifts(staffId, month);
  return (
    <>
      <h2 className="section-title">{t('shift.shifts')}</h2>
      <ShiftList shifts={data} />
    </>
  );
}

function PayForm({ staffId }: { staffId: string }) {
  const { data: pay, isPending } = useStaffPay(staffId);
  if (isPending) return <LoadingState />;
  return <PayFields staffId={staffId} salary={pay?.salary ?? null} shiftStart={pay?.shiftStart ?? null} />;
}

function PayFields({ staffId, salary, shiftStart }: { staffId: string; salary: number | null; shiftStart: string | null }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(salary === null ? '' : String(salary));
  const [start, setStart] = useState(shiftStart ?? '');
  const { run, busy } = useAction();
  const save = () => {
    const n = amount.trim() === '' ? null : Number(amount);
    if (n !== null && (!Number.isInteger(n) || n < 0)) {
      toast.warning(t('shift.amountHint'));
      return;
    }
    void run(() => api.setStaffPay(staffId, n, start || null), { loading: 'toast.saving', success: 'shift.paySaved' });
  };
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <IonInput label={t('shift.salaryKs')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric" min={0}
        value={amount} onIonInput={(e) => setAmount(e.detail.value ?? '')} />
      <IonInput label={t('shift.shiftStart')} labelPlacement="stacked" fill="outline" type="time" helperText={t('shift.shiftStartHint')}
        value={start} onIonInput={(e) => setStart(e.detail.value ?? '')} />
      <IonButton type="submit" expand="block" disabled={busy}>{t('common.save')}</IonButton>
    </form>
  );
}
