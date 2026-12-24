import { IonButton, IonIcon, IonItem, IonLabel, IonList, IonNote, useIonAlert } from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useStaffShifts } from '../data/queries';
import type { StaffShift } from '../data/types';
import { formatDay, todayKey } from '../lib/dates';
import { clock } from '../lib/icons';
import { useAction } from '../lib/notify';
import { clockTime, hoursText, shiftMinutes, sumShifts } from '../lib/shifts';
import { useSession } from '../store/session';
import CheckInScanner from './CheckInScanner';

/** One shift: the day, in and out times, how long, and whether it started late. */
export function ShiftList({ shifts }: { shifts: StaffShift[] }) {
  const { t, i18n: { language: lang } } = useTranslation();
  if (!shifts.length) return <div className="empty">{t('shift.noShifts')}</div>;
  return (
    <IonList inset className="shift-list">
      {shifts.map((s) => (
        <IonItem key={s.id}>
          <IonLabel>
            <h3>{formatDay(todayKey(new Date(s.clockIn)), lang)}</h3>
            <p>
              {clockTime(s.clockIn, lang)} – {s.clockOut ? (s.forgot ? t('shift.forgot') : clockTime(s.clockOut, lang)) : t('shift.now')}
              {s.lateMinutes > 0 && <span className="shift-late"> · {t('shift.late', { count: s.lateMinutes })}</span>}
            </p>
          </IonLabel>
          {s.clockOut && !s.forgot && <IonNote slot="end">{hoursText(t, shiftMinutes(s))}</IonNote>}
        </IonItem>
      ))}
    </IonList>
  );
}

/**
 * The front desk's own shift on Home: clock in by scanning the branch's check-in QR (the one members
 * scan), see since when and whether it was late, clock out, and this month's days and hours.
 */
export default function StaffClock() {
  const { t, i18n: { language: lang } } = useTranslation();
  const userId = useSession((s) => s.userId);
  const month = todayKey().slice(0, 7);
  const { data: shifts = [] } = useStaffShifts(userId, month);
  const [scanning, setScanning] = useState(false);
  const [showShifts, setShowShifts] = useState(false);
  const [alert] = useIonAlert();
  const { run, busy } = useAction();
  const open = shifts.find((s) => !s.clockOut);
  const sum = sumShifts(shifts, month);

  const clockIn = async (code: string) => {
    const shift = await run(() => api.clockIn(userId!, code), {
      success: (s) => t(s.lateMinutes ? 'shift.inLate' : 'shift.in', { time: clockTime(s.clockIn, lang), count: s.lateMinutes }),
    });
    return !!shift;
  };
  const clockOut = () =>
    void alert({
      header: t('shift.outConfirm'),
      message: open ? t('shift.onSince', { time: clockTime(open.clockIn, lang) }) : undefined,
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('shift.clockOut'), handler: () => void run(() => api.clockOut(userId!), { success: 'shift.out' }) },
      ],
    });

  return (
    <>
      <div className={`card staff-clock${open ? ' on' : ''}`}>
        <div className="row staff-clock-head">
          <IonIcon icon={clock} aria-hidden="true" />
          <div style={{ flex: 1 }}>
            <p className="card-title" style={{ margin: 0 }}>{t('shift.title')}</p>
            <p style={{ margin: '2px 0 0' }}>
              {open ? t('shift.onSince', { time: clockTime(open.clockIn, lang) }) : t('shift.notIn')}
              {open && open.lateMinutes > 0 && <span className="shift-late"> · {t('shift.late', { count: open.lateMinutes })}</span>}
            </p>
          </div>
        </div>
        {open ? (
          <IonButton expand="block" fill="outline" disabled={busy} onClick={clockOut}>{t('shift.clockOut')}</IonButton>
        ) : (
          <IonButton expand="block" disabled={busy} onClick={() => setScanning(true)}>{t('shift.clockIn')}</IonButton>
        )}
        <button type="button" className="link-button" onClick={() => setShowShifts((v) => !v)} aria-expanded={showShifts}>
          {t('shift.month', { days: t('shift.days', { count: sum.days }), hours: hoursText(t, sum.minutes) })}
          {sum.lateDays > 0 && ` · ${t('shift.lateDays', { count: sum.lateDays })}`}
        </button>
      </div>
      {showShifts && <ShiftList shifts={shifts} />}
      <CheckInScanner isOpen={scanning} title={t('shift.clockIn')} onClose={() => setScanning(false)} onCode={clockIn} />
    </>
  );
}
