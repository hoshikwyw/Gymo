import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal,
  IonPage, IonSelect, IonSelectOption, IonTitle, IonToggle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../data/api';
import { useClasses, useGym } from '../../data/queries';
import type { ClassInput, GymClass, WeekHours } from '../../data/types';
import { toast, useAction } from '../../lib/notify';
import { SectionHead } from '../../components/Tiles';
import { WEEKDAYS, classesOn, formatClock, minutesOf, weekdayName } from '../../lib/timetable';
import { add, trash } from '../../lib/icons';

const DEFAULT_DAY = { open: '06:00', close: '21:00' };
const DURATIONS = [30, 45, 60, 75, 90, 120];

/** Owner page: opening hours for each day, and the weekly class timetable. */
export default function TimetableEditor() {
  const { t, i18n } = useTranslation();
  const { data: gym } = useGym();
  const { data: classes = [] } = useClasses();
  const [editing, setEditing] = useState<GymClass | 'new'>();

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/more" text={t('tabs.more')} />
          </IonButtons>
          <IonTitle>{t('timetable.editorTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        {gym && <HoursCard key={JSON.stringify(gym.hours)} gymId={gym.id} saved={gym.hours ?? null} />}

        <SectionHead title={t('timetable.classes')}>
          <IonButton size="small" fill="outline" onClick={() => setEditing('new')}>
            <IonIcon slot="start" icon={add} aria-hidden="true" />
            {t('timetable.addClass')}
          </IonButton>
        </SectionHead>
        {classes.length === 0 ? (
          <p className="muted pad">{t('timetable.noClassesYet')}</p>
        ) : (
          WEEKDAYS.filter((wd) => classesOn(classes, wd).length).map((wd) => (
            <section key={wd} className="class-edit-list">
              <h3 className="list-head">{weekdayName(wd, i18n.language)}</h3>
              <IonList inset>
                {classesOn(classes, wd).map((c) => (
                  <IonItem key={c.id} button detail onClick={() => setEditing(c)}>
                    <IonLabel>
                      <h3>{formatClock(c.startsAt, i18n.language)} · {c.name}</h3>
                      <p>{[
                        t('timetable.minutes', { count: c.minutes }), c.coach && t('timetable.with', { coach: c.coach }),
                        c.spots ? t('booking.spotsLabel', { count: c.spots }) : t('booking.walkIn'),
                      ].filter(Boolean).join(' · ')}</p>
                    </IonLabel>
                  </IonItem>
                ))}
              </IonList>
            </section>
          ))
        )}
        <div style={{ height: 24 }} />
        <ClassModal
          key={editing === 'new' ? 'new' : editing?.id ?? 'none'}
          gymId={gym?.id ?? ''} editing={editing} onClose={() => setEditing(undefined)}
        />
      </IonContent>
    </IonPage>
  );
}

/** Seven rows: open or closed, and the times. Saved together with one button. */
function HoursCard({ gymId, saved }: { gymId: string; saved: WeekHours | null }) {
  const { t, i18n } = useTranslation();
  const { run, busy } = useAction();
  const [hours, setHours] = useState<WeekHours>(saved ?? Array(7).fill(DEFAULT_DAY));
  const setDay = (i: number, v: WeekHours[number]) => setHours(hours.map((h, j) => (j === i ? v : h)));

  const save = () => {
    if (hours.some((h) => h && (!h.open || !h.close || minutesOf(h.close) <= minutesOf(h.open)))) {
      toast.warning(t('timetable.closeAfterOpen'));
      return;
    }
    void run(() => api.updateGym(gymId, { hours }), { loading: 'toast.saving', success: 'timetable.hoursSaved' });
  };

  return (
    <div className="card">
      <p className="card-title">{t('timetable.hours')}</p>
      {!saved && <p className="muted">{t('timetable.hoursHint')}</p>}
      <div className="hours-grid">
        {hours.map((h, i) => {
          const name = weekdayName(i + 1, i18n.language);
          return (
            <div key={i} className="hours-row">
              <IonToggle
                checked={!!h} onIonChange={(e) => setDay(i, e.detail.checked ? (hours.find(Boolean) ?? DEFAULT_DAY) : null)}
                labelPlacement="start" justify="space-between"
              >
                {name}
              </IonToggle>
              {h ? (
                <div className="hours-times">
                  <input
                    type="time" value={h.open} aria-label={t('timetable.opensOn', { day: name })}
                    onChange={(e) => setDay(i, { ...h, open: e.target.value })}
                  />
                  <span aria-hidden="true">–</span>
                  <input
                    type="time" value={h.close} aria-label={t('timetable.closesOn', { day: name })}
                    onChange={(e) => setDay(i, { ...h, close: e.target.value })}
                  />
                </div>
              ) : (
                <span className="muted hours-closed">{t('timetable.closed')}</span>
              )}
            </div>
          );
        })}
      </div>
      <IonButton expand="block" className="ion-margin-top" disabled={busy} onClick={save}>
        {t('timetable.saveHours')}
      </IonButton>
    </div>
  );
}

/** Add a class (on one or more weekdays at once) or edit / delete one. */
function ClassModal({ gymId, editing, onClose }: { gymId: string; editing?: GymClass | 'new'; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const existing = editing && editing !== 'new' ? editing : undefined;
  const [form, setForm] = useState<Omit<ClassInput, 'weekday'>>(
    existing ?? { startsAt: '18:00', minutes: 60, name: '', coach: '', spots: null },
  );
  const [days, setDays] = useState<number[]>(existing ? [existing.weekday] : []);

  const toggleDay = (wd: number) =>
    // Editing moves one class to another day; adding can repeat it on several days.
    setDays(existing ? [wd] : days.includes(wd) ? days.filter((d) => d !== wd) : [...days, wd].sort());

  const save = async () => {
    if (!form.name.trim() || !form.startsAt) return void toast.warning(t('errors.required'));
    if (days.length === 0) return void toast.warning(t('timetable.pickDay'));
    if (minutesOf(form.startsAt) + form.minutes > 24 * 60) return void toast.warning(t('timetable.pastMidnight'));
    if (form.spots != null && !(Number.isInteger(form.spots) && form.spots >= 1 && form.spots <= 500)) {
      return void toast.warning(t('booking.spotsInvalid'));
    }
    const ok = existing
      ? await run(() => api.updateClass(existing.id, { ...form, weekday: days[0] }), { loading: 'toast.saving', success: 'timetable.classSaved' })
      : await run(() => api.addClasses(gymId, { ...form, weekday: days[0] }, days), {
          loading: 'toast.saving', success: (added) => t('timetable.classAdded', { count: added.length }),
        });
    if (ok) onClose();
  };

  const remove = () =>
    presentAlert({
      header: t('timetable.deleteClass'),
      message: t('timetable.deleteConfirm', { name: existing?.name, day: weekdayName(existing?.weekday ?? 1, i18n.language) }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'), role: 'destructive',
          handler: () => {
            void run(() => api.deleteClass(existing!.id), { success: 'timetable.classDeleted' }).then((ok) => ok && onClose());
          },
        },
      ],
    });

  return (
    <IonModal isOpen={!!editing} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t(existing ? 'timetable.editClass' : 'timetable.addClass')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <IonList inset>
          <IonItem>
            <IonInput
              label={t('timetable.className')} labelPlacement="stacked" placeholder="Zumba" maxlength={60}
              value={form.name} onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })}
            />
          </IonItem>
          <IonItem>
            <IonInput
              label={`${t('timetable.coach')} (${t('common.optional')})`} labelPlacement="stacked" maxlength={60}
              value={form.coach} onIonInput={(e) => setForm({ ...form, coach: String(e.detail.value ?? '') })}
            />
          </IonItem>
          <IonItem>
            <IonLabel>{t('timetable.startTime')}</IonLabel>
            <input
              slot="end" type="time" className="time-input" value={form.startsAt} aria-label={t('timetable.startTime')}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            />
          </IonItem>
          <IonItem>
            <IonSelect
              label={t('timetable.length')} value={form.minutes} interface="action-sheet"
              onIonChange={(e) => setForm({ ...form, minutes: Number(e.detail.value) })}
            >
              {DURATIONS.map((m) => <IonSelectOption key={m} value={m}>{t('timetable.minutes', { count: m })}</IonSelectOption>)}
            </IonSelect>
          </IonItem>
          <IonItem>
            <IonInput
              label={`${t('booking.spots')} (${t('common.optional')})`} labelPlacement="stacked" type="number" inputmode="numeric"
              min={1} max={500} placeholder={t('booking.walkIn')} value={form.spots ?? ''}
              onIonInput={(e) => {
                const v = String(e.detail.value ?? '').trim();
                setForm({ ...form, spots: v === '' ? null : Number(v) });
              }}
            />
          </IonItem>
        </IonList>
        <p className="muted pad" style={{ marginTop: 0 }}>{t('booking.spotsHint')}</p>

        <p className="card-title pad">{t(existing ? 'timetable.day' : 'timetable.days')}</p>
        <div className="day-chips pad" role="group" aria-label={t(existing ? 'timetable.day' : 'timetable.days')}>
          {WEEKDAYS.map((wd) => (
            <IonButton
              key={wd} size="small" fill={days.includes(wd) ? 'solid' : 'outline'} color={days.includes(wd) ? 'primary' : 'medium'}
              aria-pressed={days.includes(wd)} onClick={() => toggleDay(wd)}
            >
              {weekdayName(wd, i18n.language, true)}
            </IonButton>
          ))}
        </div>
        {!existing && <p className="muted pad">{t('timetable.daysHint')}</p>}

        {existing && (
          <IonButton color="danger" fill="clear" expand="block" className="ion-margin-top" disabled={busy} onClick={remove}>
            <IonIcon slot="start" icon={trash} aria-hidden="true" />
            {t('timetable.deleteClass')}
          </IonButton>
        )}
      </IonContent>
    </IonModal>
  );
}
