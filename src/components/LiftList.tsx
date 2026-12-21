import { IonIcon,
  IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonModal, IonNote, IonTitle, IonToolbar,
} from '@ionic/react';
import { arrowForward } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useExercises } from '../data/queries';
import type { WorkoutLog } from '../data/types';
import { formatDate } from '../lib/dates';
import { formatKg, liftStats } from '../lib/lifts';
import { EmptyState } from './Mascot';
import WeightChart from './WeightChart';

/**
 * Each lift's best and latest weight, most recently trained first. Tapping a lift shows its
 * history. Used on the member's Progress tab and, for coaching, on the owner's member page.
 */
export default function LiftList({ logs, emptyText, limit }: { logs: WorkoutLog[]; emptyText: string; limit?: number }) {
  const { t, i18n } = useTranslation();
  const { data: exercises = [] } = useExercises();
  const [openId, setOpenId] = useState<string>();
  const [showAll, setShowAll] = useState(false);

  const lifts = [...liftStats(logs)]
    .map(([id, s]) => ({ id, s, name: exercises.find((e) => e.id === id)?.name }))
    .filter((l) => l.name)
    .sort((a, b) => b.s.lastAt.localeCompare(a.s.lastAt));
  const shown = limit && !showAll ? lifts.slice(0, limit) : lifts;
  const open = lifts.find((l) => l.id === openId);

  if (lifts.length === 0) return <EmptyState mascot={false}>{emptyText}</EmptyState>;

  return (
    <>
      <IonList inset className="lift-list">
        {shown.map(({ id, s, name }) => (
          <IonItem key={id} button detail onClick={() => setOpenId(id)}>
            <IonLabel>
              <h3>{name}</h3>
              <p>{t('lifts.lastOn', { kg: formatKg(s.last), date: formatDate(s.lastAt, i18n.language) })}</p>
            </IonLabel>
            <div slot="end" className="lift-best">
              <strong>{formatKg(s.best)}</strong> <span>kg</span>
              <IonNote>{t('lifts.best')}</IonNote>
            </div>
          </IonItem>
        ))}
      </IonList>
      {limit && lifts.length > limit && !showAll && (
        <IonButton fill="clear" expand="block" onClick={() => setShowAll(true)}>
          {t('lifts.showAll', { count: lifts.length })}<IonIcon slot="end" icon={arrowForward} aria-hidden="true" />
        </IonButton>
      )}

      <IonModal isOpen={!!open} onDidDismiss={() => setOpenId(undefined)} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
        <IonHeader>
          <IonToolbar>
            <IonTitle>{open?.name}</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setOpenId(undefined)}>{t('common.close')}</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent>
          {open && (
            <div className="card">
              <div className="row lift-summary">
                <div>
                  <div className="big-number">{formatKg(open.s.best)} kg</div>
                  <div className="muted">{t('lifts.bestOn', { date: formatDate(open.s.bestAt, i18n.language) })}</div>
                </div>
              </div>
              {open.s.history.length > 1 ? (
                <WeightChart points={open.s.history} goalLabel="" unit={t('common.kg')} lang={i18n.language} />
              ) : (
                <p className="muted">{t('lifts.onePoint')}</p>
              )}
            </div>
          )}
        </IonContent>
      </IonModal>
    </>
  );
}
