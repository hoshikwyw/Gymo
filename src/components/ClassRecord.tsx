import { IonItem, IonLabel, IonList, IonNote } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useClasses, useMemberBookings } from '../data/queries';
import { formatDay } from '../lib/dates';

/** For the owner and front desk: a member's booked classes of the last 30 days, and whether they came. */
export default function ClassRecord({ memberId }: { memberId: string }) {
  const { t, i18n: { language } } = useTranslation();
  const { data: bookings = [] } = useMemberBookings(memberId);
  const { data: classes = [] } = useClasses();
  if (bookings.length === 0) return null;
  const came = bookings.filter((b) => b.attended === true).length;
  const missed = bookings.filter((b) => b.attended === false).length;

  return (
    <>
      <h2 className="section-title">{t('attendance.recordTitle')}</h2>
      <p className="muted pad">{t('attendance.reportLine', { booked: bookings.length, came, missed })}</p>
      <IonList inset className="class-record">
        {bookings.slice(0, 5).map((b) => (
          <IonItem key={b.id}>
            <IonLabel>
              <h3>{classes.find((c) => c.id === b.classId)?.name ?? '—'}</h3>
              <p>{formatDay(b.date, language)}</p>
            </IonLabel>
            <IonNote slot="end" className={b.attended === true ? 'came' : b.attended === false ? 'missed' : ''}>
              {t(b.attended === true ? 'attendance.came' : b.attended === false ? 'attendance.missed' : 'attendance.notMarked')}
            </IonNote>
          </IonItem>
        ))}
      </IonList>
    </>
  );
}
