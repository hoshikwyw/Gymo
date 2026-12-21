import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList,
  IonModal, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonTitle, IonToolbar, useIonAlert, useIonRouter,
} from '@ionic/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { api } from '../../data/api';
import { useExercises, usePlan } from '../../data/queries';
import type { Exercise, Level, PlanDay } from '../../data/types';
import { toast, useAction } from '../../lib/notify';
import { useSession } from '../../store/session';
import { add, clear, search, trash } from '../../lib/icons';

const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];

interface Draft {
  name: string;
  level: Level;
  days: PlanDay[];
}

/** Create (/owner/workouts/plan/new) or edit a workout plan. */
export default function PlanEditor() {
  const { t } = useTranslation();
  const { id } = useParams();
  const isNew = id === 'new';
  const router = useIonRouter();
  const [presentAlert] = useIonAlert();
  const gymId = useSession((s) => s.gymId)!;
  const { data: plan } = usePlan(isNew ? undefined : id);
  const { data: exercises = [] } = useExercises();
  const { run, busy } = useAction();
  const [draft, setDraft] = useState<Draft>({ name: '', level: 'beginner', days: [{ title: t('workouts.dayN', { n: 1 }), items: [] }] });
  const [pickingFor, setPickingFor] = useState<number | null>(null);

  // Copy the saved plan into the editable draft once it loads.
  useEffect(() => {
    if (plan) setDraft({ name: plan.name, level: plan.level, days: structuredClone(plan.days) });
  }, [plan]);

  const exerciseById = (exerciseId: string) => exercises.find((e) => e.id === exerciseId);
  const leave = () => (router.canGoBack() ? router.goBack() : router.push('/owner/workouts', 'back', 'replace'));

  const updateDay = (index: number, fn: (day: PlanDay) => PlanDay) =>
    setDraft((d) => ({ ...d, days: d.days.map((day, i) => (i === index ? fn(day) : day)) }));

  const addDay = () =>
    setDraft((d) => ({ ...d, days: [...d.days, { title: t('workouts.dayN', { n: d.days.length + 1 }), items: [] }] }));

  const removeDay = (index: number) => setDraft((d) => ({ ...d, days: d.days.filter((_, i) => i !== index) }));

  const addItem = (dayIndex: number, exercise: Exercise) =>
    updateDay(dayIndex, (day) => ({
      ...day,
      items: [...day.items, { exerciseId: exercise.id, sets: 3, reps: exercise.muscle === 'cardio' ? '20 min' : '10' }],
    }));

  const save = async () => {
    const days = draft.days.filter((d) => d.items.length > 0);
    if (!draft.name.trim() || days.length === 0) {
      toast.warning(t('errors.required'));
      return;
    }
    const saved = await run(
      () => api.savePlan({ id: isNew ? undefined : id, gymId, name: draft.name.trim(), level: draft.level, days }),
      { loading: 'toast.saving', success: 'toast.planSaved' },
    );
    if (saved) leave();
  };

  const remove = () =>
    presentAlert({
      header: t('workouts.deletePlan'),
      message: t('common.confirmDelete'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          handler: () => {
            void run(() => api.deletePlan(id!), { success: 'toast.planDeleted' }).then((ok) => {
              if (ok !== undefined) leave();
            });
          },
        },
      ],
    });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/workouts" text="" />
          </IonButtons>
          <IonTitle>{isNew ? t('workouts.addPlan') : t('workouts.editPlan')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <div className="card stack">
          <IonInput
            label={t('workouts.planName')}
            labelPlacement="stacked"
            fill="outline"
            value={draft.name}
            onIonInput={(e) => setDraft({ ...draft, name: String(e.detail.value ?? '') })}
          />
          <div>
            <p className="card-title">{t('workouts.level')}</p>
            <IonSegment value={draft.level} onIonChange={(e) => setDraft({ ...draft, level: e.detail.value as Level })}>
              {LEVELS.map((l) => (
                <IonSegmentButton key={l} value={l}>
                  <IonLabel>{t(`level.${l}`)}</IonLabel>
                </IonSegmentButton>
              ))}
            </IonSegment>
          </div>
        </div>

        {draft.days.map((day, dayIndex) => (
          <div className="card" key={dayIndex}>
            <div className="row">
              <IonInput
                aria-label={t('workouts.dayTitle')}
                value={day.title}
                style={{ fontWeight: 700, fontSize: 'var(--fs-h3)' }}
                onIonInput={(e) => updateDay(dayIndex, (d) => ({ ...d, title: String(e.detail.value ?? '') }))}
              />
              {draft.days.length > 1 && (
                <IonButton fill="clear" color="danger" size="small" onClick={() => removeDay(dayIndex)} aria-label={t('workouts.removeDay')}>
                  <IonIcon slot="icon-only" icon={trash} />
                </IonButton>
              )}
            </div>

            {day.items.length === 0 && <div className="muted" style={{ padding: '8px 0' }}>{t('workouts.emptyDay')}</div>}
            {day.items.map((item, itemIndex) => {
              const ex = exerciseById(item.exerciseId);
              const setItem = (patch: Partial<typeof item>) =>
                updateDay(dayIndex, (d) => ({
                  ...d,
                  items: d.items.map((it, i) => (i === itemIndex ? { ...it, ...patch } : it)),
                }));
              return (
                <div className="plan-item" key={itemIndex}>
                  <div className="plan-item-name">
                    <div style={{ fontWeight: 600 }}>{ex?.name ?? '—'}</div>
                    {ex?.nameMy && <div className="muted" style={{ fontSize: 'var(--fs-caption)' }}>{ex.nameMy}</div>}
                  </div>
                  <IonInput
                    className="plan-num"
                    label={t('workouts.sets')}
                    labelPlacement="stacked"
                    type="number"
                    inputmode="numeric"
                    min={1}
                    value={item.sets}
                    onIonInput={(e) => setItem({ sets: Math.max(1, Number(e.detail.value) || 1) })}
                  />
                  <IonInput
                    className="plan-num"
                    label={t('workouts.reps')}
                    labelPlacement="stacked"
                    value={item.reps}
                    onIonInput={(e) => setItem({ reps: String(e.detail.value ?? '') })}
                  />
                  <IonButton
                    fill="clear"
                    color="medium"
                    size="small"
                    aria-label={t('common.delete')}
                    onClick={() => updateDay(dayIndex, (d) => ({ ...d, items: d.items.filter((_, i) => i !== itemIndex) }))}
                  >
                    <IonIcon slot="icon-only" icon={clear} />
                  </IonButton>
                </div>
              );
            })}
            <IonButton fill="outline" size="small" onClick={() => setPickingFor(dayIndex)}>
              <IonIcon slot="start" icon={add} />
              {t('workouts.addItem')}
            </IonButton>
          </div>
        ))}

        <div className="pad stack" style={{ margin: '8px 0 40px' }}>
          <IonButton expand="block" fill="outline" onClick={addDay}>
            <IonIcon slot="start" icon={add} />
            {t('workouts.addDay')}
          </IonButton>
          {!isNew && (
            <IonButton expand="block" fill="clear" color="danger" disabled={busy} onClick={remove}>
              <IonIcon slot="start" icon={trash} />
              {t('workouts.deletePlan')}
            </IonButton>
          )}
        </div>

        <ExercisePicker
          isOpen={pickingFor !== null}
          exercises={exercises}
          onClose={() => setPickingFor(null)}
          onPick={(ex) => {
            if (pickingFor !== null) addItem(pickingFor, ex);
            setPickingFor(null);
          }}
        />
      </IonContent>
    </IonPage>
  );
}

function ExercisePicker({
  isOpen, exercises, onClose, onPick,
}: { isOpen: boolean; exercises: Exercise[]; onClose: () => void; onPick: (e: Exercise) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = exercises.filter((e) => !q || e.name.toLowerCase().includes(q) || (e.nameMy ?? '').includes(query.trim()));

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} onWillPresent={() => setQuery('')}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('workouts.pickExercise')}</IonTitle>
        </IonToolbar>
        <IonToolbar>
          <IonSearchbar searchIcon={search} clearIcon={clear} placeholder={t('common.search')} value={query} onIonInput={(e) => setQuery(String(e.detail.value ?? ''))} />
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <IonList>
          {shown.map((e) => (
            <IonItem key={e.id} button detail={false} onClick={() => onPick(e)}>
              <IonLabel>
                <h3>{e.name}</h3>
                <p>{[e.nameMy, t(`muscle.${e.muscle}`)].filter(Boolean).join(' · ')}</p>
              </IonLabel>
            </IonItem>
          ))}
        </IonList>
      </IonContent>
    </IonModal>
  );
}
