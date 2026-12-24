import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonModal, IonNote, IonSearchbar,
  IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useClassBookings, useClassSpots, useClasses, useMembers } from '../data/queries';
import type { ClassBooking, GymClass, User } from '../data/types';
import i18n from '../i18n';
import { todayKey } from '../lib/dates';
import { useAction } from '../lib/notify';
import { useDeskAction, useMyOutbox } from '../lib/outbox';
import { canMarkClass, classState, classesOn, formatClock, isoWeekday } from '../lib/timetable';
import { add, check, clear, cross, search, trash } from '../lib/icons';
import UserAvatar from './UserAvatar';

/** Home for the owner and front desk: today's classes that take bookings, and how full they are. */
export function TodayClasses() {
  const { t, i18n: { language } } = useTranslation();
  const { data: classes = [] } = useClasses();
  const { data: spots = [] } = useClassSpots();
  const [open, setOpen] = useState<GymClass | null>(null);
  const today = todayKey();
  const bookable = classesOn(classes, isoWeekday()).filter((c) => c.spots);
  if (bookable.length === 0) return null;

  return (
    <>
      <h2 className="section-title">{t('booking.deskTitle')}</h2>
      <IonList inset className="desk-classes">
        {bookable.map((c) => {
          const s = spots.find((x) => x.classId === c.id && x.date === today);
          return (
            <IonItem key={c.id} button detail onClick={() => setOpen(c)}>
              <IonLabel>
                <h3>{formatClock(c.startsAt, language)} · {c.name}</h3>
                <p>
                  {t('booking.bookedOf', { booked: s?.booked ?? 0, spots: c.spots })}
                  {s?.waiting ? ` · ${t('booking.waitingCount', { count: s.waiting })}` : ''}
                </p>
              </IonLabel>
            </IonItem>
          );
        })}
      </IonList>
      <RosterModal c={open} date={today} onClose={() => setOpen(null)} />
    </>
  );
}

/** Who booked one session, and the waiting list. The front desk books and cancels for members until it starts. */
export function RosterModal({ c, date, onClose }: { c: GymClass | null; date: string; onClose: () => void }) {
  const { t, i18n: { language } } = useTranslation();
  const { data: bookings = [] } = useClassBookings(c?.id, date);
  const { data: members = [] } = useMembers();
  const { run, busy: booking } = useAction();
  const desk = useDeskAction();
  const busy = booking || desk.busy;
  const [presentAlert] = useIonAlert();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '—';
  // Marks saved on the phone while offline show as made; the latest one for a member wins.
  const outbox = useMyOutbox();
  const queuedMark = (memberId: string) => outbox.findLast((i) => !i.failed && i.action.kind === 'attendance'
    && i.action.classId === c?.id && i.action.date === date && i.action.memberId === memberId);
  const booked = bookings.filter((b) => !b.waiting).map((b) => {
    const q = queuedMark(b.memberId);
    return q?.action.kind === 'attendance' ? { ...b, attended: q.action.came, queued: true } : b;
  });
  const waiting = bookings.filter((b) => b.waiting);
  const open = c && date === todayKey() ? classState(c) === 'later' : true;
  const marking = !!c && canMarkClass(c, date);
  const came = booked.filter((b) => b.attended === true).length;
  const missed = booked.filter((b) => b.attended === false).length;

  const q = query.trim().toLowerCase();
  const matches = q
    ? members.filter((m) => !bookings.some((b) => b.memberId === m.id)
        && (m.name.toLowerCase().includes(q) || m.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')))).slice(0, 8)
    : [];

  const book = (m: User) =>
    c && run(() => api.bookClass(m.id, c.id, date), {
      loading: 'toast.saving',
      success: (b) => i18n.t(b.waiting ? 'booking.waitingFor' : 'booking.bookedFor', { name: m.name }),
    }).then((ok) => { if (ok) { setQuery(''); setAdding(false); } });

  const remove = (memberId: string) =>
    c && presentAlert({
      header: t('booking.removeTitle', { name: nameOf(memberId) }),
      buttons: [
        { text: t('booking.keep'), role: 'cancel' },
        {
          text: t('booking.cancelYes'), role: 'destructive',
          handler: () => void run(() => api.cancelBooking(memberId, c.id, date), { loading: 'toast.working', success: 'booking.removed' }),
        },
      ],
    });

  // Tapping the mark that is already on takes it back.
  const mark = (b: ClassBooking, value: boolean) => {
    const next = b.attended === value ? null : value;
    const name = nameOf(b.memberId);
    return c && desk.send({ kind: 'attendance', memberId: b.memberId, classId: c.id, date, came: next }, {
      loading: 'toast.saving',
      success: () => i18n.t(next === null ? 'attendance.cleared' : next ? 'attendance.cameToast' : 'attendance.missedToast', { name }),
    });
  };

  const markRow = (b: ClassBooking) => (
    <IonItem key={b.memberId} className="attend-row">
      <UserAvatar slot="start" id={b.memberId} />
      <IonLabel>
        {nameOf(b.memberId)}
        {'queued' in b && <p className="desk-queued">{t('offline.waiting')}</p>}
      </IonLabel>
      <div slot="end" className="attend-marks" role="group" aria-label={t('attendance.markFor', { name: nameOf(b.memberId) })}>
        <button type="button" className={`attend-mark came${b.attended === true ? ' on' : ''}`} disabled={busy}
          aria-pressed={b.attended === true} onClick={() => mark(b, true)}>
          <IonIcon icon={check} aria-hidden="true" />{t('attendance.came')}
        </button>
        <button type="button" className={`attend-mark missed${b.attended === false ? ' on' : ''}`} disabled={busy}
          aria-pressed={b.attended === false} onClick={() => mark(b, false)}>
          <IonIcon icon={cross} aria-hidden="true" />{t('attendance.missed')}
        </button>
      </div>
    </IonItem>
  );

  const row = (memberId: string, place?: number) => (
    <IonItem key={memberId}>
      <UserAvatar slot="start" id={memberId} />
      <IonLabel>{place ? `${place}. ` : ''}{nameOf(memberId)}</IonLabel>
      {open && (
        <IonButton slot="end" fill="clear" color="medium" disabled={busy}
          aria-label={t('booking.removeTitle', { name: nameOf(memberId) })} onClick={() => remove(memberId)}>
          <IonIcon slot="icon-only" icon={trash} />
        </IonButton>
      )}
    </IonItem>
  );

  return (
    <IonModal isOpen={!!c} onDidDismiss={() => { setAdding(false); setQuery(''); onClose(); }}
      expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{c ? `${formatClock(c.startsAt, language)} · ${c.name}` : ''}</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="roster">
        {c && (
          <>
            <p className="muted pad">
              {t('booking.bookedOf', { booked: booked.length, spots: c.spots })}
              {!open && ` · ${t('booking.started')}`}
            </p>
            {marking && booked.length > 0 && (
              <p className="muted pad attend-sum">{t('attendance.summary', { came, missed, unmarked: booked.length - came - missed })}</p>
            )}
            {open && (adding ? (
              <IonSearchbar autoFocus searchIcon={search} clearIcon={clear} placeholder={t('booking.search')} value={query}
                debounce={100} onIonInput={(e) => setQuery(String(e.detail.value ?? ''))} />
            ) : (
              <div className="pad">
                <IonButton expand="block" fill="outline" onClick={() => setAdding(true)}>
                  <IonIcon slot="start" icon={add} aria-hidden="true" />{t('booking.addMember')}
                </IonButton>
              </div>
            ))}
            {matches.length > 0 && (
              <IonList inset>
                {matches.map((m) => (
                  <IonItem key={m.id} button detail={false} disabled={busy} onClick={() => book(m)}>
                    <UserAvatar slot="start" id={m.id} />
                    <IonLabel><h3>{m.name}</h3><p>{m.phone}</p></IonLabel>
                    <IonNote slot="end">{t(booked.length < (c.spots ?? 0) ? 'booking.book' : 'booking.join')}</IonNote>
                  </IonItem>
                ))}
              </IonList>
            )}

            <h2 className="section-title">{t('booking.roster')}</h2>
            {booked.length === 0
              ? <div className="empty">{t('booking.nobody')}</div>
              : <IonList inset>{booked.map((b) => (marking ? markRow(b) : row(b.memberId)))}</IonList>}
            {waiting.length > 0 && (
              <>
                <h2 className="section-title">{t('booking.waitingList')}</h2>
                <IonList inset>{waiting.map((b, i) => row(b.memberId, i + 1))}</IonList>
              </>
            )}
            <div style={{ height: 24 }} />
          </>
        )}
      </IonContent>
    </IonModal>
  );
}
