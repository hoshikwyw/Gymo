import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonModal, IonSelect, IonSelectOption,
  IonTextarea, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { trashOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../data/api';
import type { Exercise, MuscleGroup } from '../../data/types';
import { toast, useAction } from '../../lib/notify';
import { useSession } from '../../store/session';

export const MUSCLES: MuscleGroup[] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'cardio', 'full'];

const empty = { name: '', nameMy: '', muscle: 'chest' as MuscleGroup, videoUrl: '', notes: '' };

/** Add a new exercise (exercise = null) or edit / delete an existing one. */
export default function ExerciseModal({
  isOpen, exercise, onClose,
}: { isOpen: boolean; exercise: Exercise | null; onClose: () => void }) {
  const { t } = useTranslation();
  const gymId = useSession((s) => s.gymId)!;
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [form, setForm] = useState(empty);

  // Load the exercise into the form each time the modal opens.
  useEffect(() => {
    if (!isOpen) return;
    setForm(
      exercise
        ? {
            name: exercise.name, nameMy: exercise.nameMy ?? '', muscle: exercise.muscle,
            videoUrl: exercise.videoUrl ?? '', notes: exercise.notes ?? '',
          }
        : empty,
    );
  }, [isOpen, exercise]);

  const save = async () => {
    if (!form.name.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const saved = await run(
      () =>
        api.saveExercise({
          id: exercise?.id, gymId, name: form.name.trim(), nameMy: form.nameMy.trim() || undefined,
          muscle: form.muscle, videoUrl: form.videoUrl.trim() || undefined, notes: form.notes.trim() || undefined,
        }),
      { loading: 'toast.saving', success: 'toast.exerciseSaved' },
    );
    if (saved) onClose();
  };

  const remove = () =>
    presentAlert({
      header: t('workouts.deleteExercise'),
      message: t('common.confirmDelete'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          handler: () => {
            void run(() => api.deleteExercise(exercise!.id), { success: 'toast.exerciseDeleted' }).then((ok) => {
              if (ok !== undefined) onClose();
            });
          },
        },
      ],
    });

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onIonInput: (e: CustomEvent<{ value?: string | null }>) => setForm({ ...form, [key]: String(e.detail.value ?? '') }),
  });

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{exercise ? t('workouts.editExercise') : t('workouts.addExercise')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('workouts.name')} labelPlacement="stacked" fill="outline" {...field('name')} />
          <IonInput label={t('workouts.nameMy')} labelPlacement="stacked" fill="outline" {...field('nameMy')} />
          <IonSelect
            label={t('workouts.muscle')}
            labelPlacement="stacked"
            fill="outline"
            interface="action-sheet"
            cancelText={t('common.cancel')}
            value={form.muscle}
            onIonChange={(e) => setForm({ ...form, muscle: e.detail.value as MuscleGroup })}
          >
            {MUSCLES.map((m) => (
              <IonSelectOption key={m} value={m}>{t(`muscle.${m}`)}</IonSelectOption>
            ))}
          </IonSelect>
          <IonInput
            label={t('workouts.video')}
            labelPlacement="stacked"
            fill="outline"
            type="url"
            placeholder="https://youtube.com/…"
            {...field('videoUrl')}
          />
          <IonTextarea
            label={t('workouts.notes')}
            labelPlacement="stacked"
            fill="outline"
            autoGrow
            rows={3}
            value={form.notes}
            onIonInput={(e) => setForm({ ...form, notes: String(e.detail.value ?? '') })}
          />
          {exercise && (
            <IonButton fill="clear" color="danger" disabled={busy} onClick={remove}>
              <IonIcon slot="start" icon={trashOutline} />
              {t('workouts.deleteExercise')}
            </IonButton>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
