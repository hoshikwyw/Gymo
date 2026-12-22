import { IonButton, IonIcon, IonItem, IonLabel, IonList } from '@ionic/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Mascot } from './Mascot';
import GymModal from './GymModal';
import { useGym } from '../data/queries';
import { check, clear } from '../lib/icons';
import { toast } from '../lib/notify';
import { useSetupStore, useSetupSteps, type SetupStep } from '../lib/setup';
import { useShareGymCode } from '../lib/shareGymCode';

/** A ring that fills as steps get done, with "3/7" inside. */
function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 20;
  const length = 2 * Math.PI * r;
  return (
    <svg className="setup-ring" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <circle cx="24" cy="24" r={r} className="setup-ring-track" />
      <circle cx="24" cy="24" r={r} className="setup-ring-fill"
        strokeDasharray={length} strokeDashoffset={length * (1 - done / total)} />
      <text x="24" y="28.5" textAnchor="middle">{done}/{total}</text>
    </svg>
  );
}

/** Home's first-day checklist for a new owner ("Get your gym ready"). See lib/setup.ts. */
export default function SetupChecklist() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: gym } = useGym();
  const steps = useSetupSteps();
  const shareCode = useShareGymCode();
  const [editingGym, setEditingGym] = useState(false);
  const hidden = useSetupStore((s) => (gym ? s.hidden[gym.id] : false));
  const started = useSetupStore((s) => (gym ? s.started[gym.id] : false));
  const { setHidden, markStarted } = useSetupStore.getState();

  const doneCount = steps?.filter((s) => s.done).length ?? 0;
  const allDone = steps !== undefined && doneCount === steps.length;
  const showing = Boolean(gym && steps && !hidden && (!allDone || started));

  // Remember that this owner saw it unfinished, so they get the "all set" message at the end.
  useEffect(() => {
    if (gym && showing && !allDone) markStarted(gym.id);
  }, [gym, showing, allDone, markStarted]);

  if (!gym || !steps || !showing) return null;

  const hide = () => {
    setHidden(gym.id, true);
    if (!allDone) toast.success(t('setup.hidden'));
  };

  const go = (step: SetupStep) => {
    if (step.to === 'gym') setEditingGym(true);
    else if (step.to === 'share') void shareCode();
    else navigate(step.to);
  };

  if (allDone) {
    return (
      <div className="card setup-card setup-done">
        <Mascot pose="lift" height={96} />
        <div>
          <p className="card-title">{t('setup.doneTitle')}</p>
          <p className="muted">{t('setup.doneText')}</p>
          <IonButton size="small" onClick={hide}>{t('setup.close')}</IonButton>
        </div>
      </div>
    );
  }

  const next = steps.find((s) => !s.done);
  return (
    <div className="card setup-card">
      <div className="setup-head">
        <ProgressRing done={doneCount} total={steps.length} />
        <div className="setup-head-text">
          <p className="card-title">{t('setup.title')}</p>
          <p className="muted">{t('setup.progress', { done: doneCount, total: steps.length })}</p>
        </div>
        <IonButton fill="clear" color="medium" size="small" aria-label={t('setup.hide')} onClick={hide}>
          <IonIcon slot="icon-only" icon={clear} />
        </IonButton>
      </div>
      <IonList className="setup-steps" lines="none">
        {steps.map((step, i) => (
          <IonItem key={step.id} button detail={!step.done} onClick={() => go(step)}
            className={step.done ? 'setup-step done' : step === next ? 'setup-step next' : 'setup-step'}>
            <span slot="start" className="setup-mark" aria-hidden="true">
              {step.done ? <IonIcon icon={check} /> : i + 1}
            </span>
            <IonLabel className="ion-text-wrap">
              <h3>
                {t(`setup.${step.id}.title`)}
                {step.done && <span className="visually-hidden"> ({t('setup.doneLabel')})</span>}
              </h3>
              {step === next && <p>{t(`setup.${step.id}.hint`)}</p>}
            </IonLabel>
          </IonItem>
        ))}
      </IonList>
      <GymModal gym={gym} isOpen={editingGym} onClose={() => setEditingGym(false)} />
    </div>
  );
}
