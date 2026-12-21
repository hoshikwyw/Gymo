import {
  IonBadge, IonButton, IonChip, IonContent, IonFab, IonFabButton, IonIcon, IonItem, IonLabel, IonList, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonToolbar, useIonRouter,
} from '@ionic/react';
import { EmptyState, LoadingState } from '../../components/Mascot';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useExercises, useMembers, usePlans } from '../../data/queries';
import type { Exercise, MuscleGroup } from '../../data/types';
import ExerciseModal, { MUSCLES } from './ExerciseModal';
import { add, clear, playCircle, search } from '../../lib/icons';

type Tab = 'exercises' | 'plans';

export default function Workouts() {
  const { t } = useTranslation();
  const router = useIonRouter();
  const [tab, setTab] = useState<Tab>('exercises');
  const [editing, setEditing] = useState<{ open: boolean; exercise: Exercise | null }>({ open: false, exercise: null });

  const onAdd = () => {
    if (tab === 'exercises') setEditing({ open: true, exercise: null });
    else router.push('/owner/workouts/plan/new');
  };

  return (
    <IonPage>
      <TabHeader title={t('tabs.workouts')} />
      <IonContent fullscreen>
        <LargeTitle title={t('tabs.workouts')}>
          <IonToolbar>
            <IonSegment value={tab} onIonChange={(e) => setTab(e.detail.value as Tab)}>
              <IonSegmentButton value="exercises">
                <IonLabel>{t('workouts.exercises')}</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="plans">
                <IonLabel>{t('workouts.plans')}</IonLabel>
              </IonSegmentButton>
            </IonSegment>
          </IonToolbar>
        </LargeTitle>
        {tab === 'exercises' ? (
          <ExerciseList onOpen={(exercise) => setEditing({ open: true, exercise })} />
        ) : (
          <PlanList />
        )}
        <div style={{ height: 80 }} />
        <IonFab slot="fixed" vertical="bottom" horizontal="end">
          <IonFabButton aria-label={tab === 'exercises' ? t('workouts.addExercise') : t('workouts.addPlan')} onClick={onAdd}>
            <IonIcon icon={add} />
          </IonFabButton>
        </IonFab>
        <ExerciseModal
          isOpen={editing.open}
          exercise={editing.exercise}
          onClose={() => setEditing({ open: false, exercise: null })}
        />
      </IonContent>
    </IonPage>
  );
}

function ExerciseList({ onOpen }: { onOpen: (e: Exercise) => void }) {
  const { t } = useTranslation();
  const { data: exercises = [], isPending } = useExercises();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);

  const q = query.trim().toLowerCase();
  const shown = exercises.filter(
    (e) =>
      (!muscle || e.muscle === muscle) &&
      (!q || e.name.toLowerCase().includes(q) || (e.nameMy ?? '').includes(query.trim())),
  );

  return (
    <>
      <IonSearchbar searchIcon={search} clearIcon={clear} className="page-search" placeholder={t('common.search')} value={query} onIonInput={(e) => setQuery(String(e.detail.value ?? ''))} />
      <div className="chips chips-scroll">
        <IonChip color={!muscle ? 'primary' : 'medium'} outline={!!muscle} onClick={() => setMuscle(null)}>
          {t('members.filterAll')}
        </IonChip>
        {MUSCLES.map((m) => (
          <IonChip key={m} color={muscle === m ? 'primary' : 'medium'} outline={muscle !== m} onClick={() => setMuscle(m)}>
            {t(`muscle.${m}`)}
          </IonChip>
        ))}
      </div>
      {isPending ? (
        <LoadingState />
      ) : shown.length === 0 ? (
        <EmptyState pose="search">{t(exercises.length ? 'workouts.noMatch' : 'workouts.noExercises')}</EmptyState>
      ) : (
        <IonList inset>
          {shown.map((e) => (
            <IonItem key={e.id} button detail={false} onClick={() => onOpen(e)}>
              <IonLabel>
                <h3>{e.name}</h3>
                {e.nameMy && <p>{e.nameMy}</p>}
              </IonLabel>
              {e.videoUrl && (
                <IonButton
                  slot="end"
                  fill="clear"
                  href={e.videoUrl}
                  target="_blank"
                  aria-label={t('workouts.watchVideo')}
                  onClick={(ev) => ev.stopPropagation()}
                >
                  <IonIcon slot="icon-only" icon={playCircle} />
                </IonButton>
              )}
              <IonBadge slot="end" className="quiet-badge">{t(`muscle.${e.muscle}`)}</IonBadge>
            </IonItem>
          ))}
        </IonList>
      )}
    </>
  );
}

function PlanList() {
  const { t } = useTranslation();
  const { data: plans = [], isPending } = usePlans();
  const { data: members = [] } = useMembers();

  if (isPending) return <LoadingState />;
  if (plans.length === 0) return <EmptyState pose="coach">{t('workouts.noPlans')}</EmptyState>;

  return (
    <>
      <p className="muted pad" style={{ fontSize: 'var(--fs-body)' }}>{t('workouts.planHint')}</p>
      <IonList inset>
        {plans.map((p) => (
          <IonItem key={p.id} routerLink={`/owner/workouts/plan/${p.id}`}>
            <IonLabel>
              <h3>{p.name}</h3>
              <p>
                {t(`level.${p.level}`)} · {t('workouts.daysCount', { count: p.days.length })} ·{' '}
                {t('workouts.membersOnPlan', { count: members.filter((m) => m.planId === p.id).length })}
              </p>
            </IonLabel>
          </IonItem>
        ))}
      </IonList>
    </>
  );
}
