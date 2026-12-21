import {
  IonBadge, IonButton, IonButtons, IonChip, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList,
  IonModal, IonNote, IonPage, IonSegment, IonSegmentButton, IonThumbnail, IonTitle, IonToolbar,
} from '@ionic/react';
import { LargeTitle, TabHeader } from '../../components/PageHeader';
import { add, cameraOutline, chevronBack, chevronForward, closeCircle, flagOutline, shareSocialOutline, trashOutline } from 'ionicons/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LiftList from '../../components/LiftList';
import { EmptyState } from '../../components/Mascot';
import PostModal from '../../components/PostModal';
import ProgressPhotos from '../../components/ProgressPhotos';
import WeightChart from '../../components/WeightChart';
import { api } from '../../data/api';
import { MYANMAR_FOODS, mealForNow } from '../../data/myanmarFoods';
import { useBodyLogs, useFoodLogs, useMe, useWorkoutLogs } from '../../data/queries';
import type { Meal, User } from '../../data/types';
import { addDays, formatDate, todayKey } from '../../lib/dates';
import { compressImage } from '../../lib/image';
import { runAction, toast, useAction } from '../../lib/notify';

type Tab = 'body' | 'lifts' | 'food';
const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export default function Progress() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('body');
  return (
    <IonPage>
      <TabHeader title={t('tabs.progress')} />
      <IonContent fullscreen>
        <LargeTitle title={t('tabs.progress')}>
          <IonToolbar>
            <IonSegment value={tab} onIonChange={(e) => setTab(e.detail.value as Tab)}>
              <IonSegmentButton value="body">
                <IonLabel>{t('progress.body')}</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="lifts">
                <IonLabel>{t('lifts.tab')}</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="food">
                <IonLabel>{t('progress.food')}</IonLabel>
              </IonSegmentButton>
            </IonSegment>
          </IonToolbar>
        </LargeTitle>
        {tab === 'body' ? <BodyTab /> : tab === 'lifts' ? <LiftsTab /> : <FoodTab />}
      </IonContent>
    </IonPage>
  );
}

/* ---------------------------------- Lifts --------------------------------- */

function LiftsTab() {
  const { t } = useTranslation();
  const { data: logs = [], isLoading } = useWorkoutLogs();
  if (isLoading) return null;
  return (
    <>
      <p className="muted pad lifts-intro">{t('lifts.intro')}</p>
      <LiftList logs={logs} emptyText={t('lifts.empty')} />
      <div style={{ height: 24 }} />
    </>
  );
}

/* ---------------------------------- Body ---------------------------------- */

/** BMI bands for Asian adults (WHO expert consultation), which suit Myanmar better than the global ones. */
const bmiBand = (bmi: number) => {
  if (bmi < 18.5) return { key: 'progress.bmiUnder', color: 'warning' };
  if (bmi < 23) return { key: 'progress.bmiNormal', color: 'success' };
  if (bmi < 27.5) return { key: 'progress.bmiOver', color: 'warning' };
  return { key: 'progress.bmiObese', color: 'danger' };
};

const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`;

function BodyTab() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: me } = useMe();
  const { data: logs = [] } = useBodyLogs();
  const [logging, setLogging] = useState(false);
  const [settingGoal, setSettingGoal] = useState(false);
  const [sharing, setSharing] = useState(false);

  const first = logs[0];
  const latest = logs[logs.length - 1];
  const bmi = latest && me?.heightCm ? latest.weightKg / (me.heightCm / 100) ** 2 : null;
  const band = bmi ? bmiBand(bmi) : null;
  // Memoised so the composer does not reset while it is open.
  const shareDraft = useMemo(
    () =>
      latest && first
        ? { kind: 'progress' as const, text: t('community.progressText', { weight: latest.weightKg, change: signed(latest.weightKg - first.weightKg) }) }
        : undefined,
    [latest, first, t],
  );

  return (
    <>
      <div className="card">
        <div className="row">
          <p className="card-title" style={{ margin: 0 }}>{t('progress.goal')}</p>
          <span className="spacer" />
          <IonButton fill="clear" size="small" onClick={() => setSettingGoal(true)}>{t('progress.setGoal')}</IonButton>
        </div>
        {me?.goal || me?.goalWeightKg ? (
          <>
            {me.goal && (
              <div style={{ fontSize: 'var(--fs-h3)', fontWeight: 700 }}>
                <IonIcon className="inline-icon" icon={flagOutline} color="primary" aria-hidden="true" />
                {me.goal}
              </div>
            )}
            {me.goalWeightKg && (
              <div className="muted">
                {t('progress.goalWeight')}: {me.goalWeightKg} {t('common.kg')}
              </div>
            )}
          </>
        ) : (
          <div className="muted">{t('progress.noGoal')}</div>
        )}
      </div>

      {latest && (
        <div className="stats">
          <div className="stat">
            <div className="stat-value">{latest.weightKg}</div>
            <div className="stat-label">{t('progress.now')} ({t('common.kg')})</div>
          </div>
          <div className="stat">
            <div className="stat-value">{signed(latest.weightKg - first.weightKg)}</div>
            <div className="stat-label">{t('progress.sinceStart')}</div>
          </div>
          {me?.goalWeightKg ? (
            <div className="stat">
              <div className="stat-value">{Math.abs(latest.weightKg - me.goalWeightKg).toFixed(1)}</div>
              <div className="stat-label">{t('progress.kgToGoal')}</div>
            </div>
          ) : null}
          <div className="stat">
            {bmi && band ? (
              <>
                <div className="stat-value">{bmi.toFixed(1)}</div>
                <div className="stat-label row" style={{ gap: 6 }}>
                  {t('progress.bmi')} <IonBadge color={band.color}>{t(band.key)}</IonBadge>
                </div>
              </>
            ) : (
              <div className="stat-label">{t('progress.needHeight')}</div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <p className="card-title">{t('progress.chartTitle')}</p>
        {logs.length === 0 ? (
          <EmptyState>{t('progress.addFirstWeight')}</EmptyState>
        ) : (
          <WeightChart
            points={logs.map((l) => ({ date: l.date, value: l.weightKg }))}
            goal={me?.goalWeightKg}
            goalLabel={t('progress.goalLine')}
            unit={t('common.kg')}
            lang={lang}
          />
        )}
        <IonButton expand="block" className="ion-margin-top" onClick={() => setLogging(true)}>
          <IonIcon slot="start" icon={add} />
          {t('progress.logWeight')}
        </IonButton>
        {logs.length > 1 && (
          <IonButton expand="block" fill="outline" onClick={() => setSharing(true)}>
            <IonIcon slot="start" icon={shareSocialOutline} />
            {t('community.shareProgress')}
          </IonButton>
        )}
      </div>

      <ProgressPhotos />

      {logs.length > 0 && (
        <>
          <h2 className="section-title">{t('progress.history')}</h2>
          <IonList inset>
            {[...logs].reverse().map((l) => (
              <IonItem key={l.id}>
                <IonLabel>
                  <h3>{l.weightKg} {t('common.kg')}</h3>
                  {l.waistCm && <p>{t('progress.waist')}: {l.waistCm} {t('common.cm')}</p>}
                </IonLabel>
                <IonNote slot="end">{formatDate(l.date, lang)}</IonNote>
              </IonItem>
            ))}
          </IonList>
        </>
      )}
      <div style={{ height: 24 }} />

      {me && <WeightModal me={me} lastWeight={latest?.weightKg} isOpen={logging} onClose={() => setLogging(false)} />}
      {me && <GoalModal me={me} isOpen={settingGoal} onClose={() => setSettingGoal(false)} />}
      <PostModal isOpen={sharing} initial={shareDraft} onClose={() => setSharing(false)} />
    </>
  );
}

function WeightModal({ me, lastWeight, isOpen, onClose }: { me: User; lastWeight?: number; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');

  useEffect(() => {
    if (isOpen) {
      setWeight(lastWeight ? String(lastWeight) : '');
      setWaist('');
    }
  }, [isOpen, lastWeight]);

  const save = async () => {
    const kg = Number(weight);
    if (!(kg > 20 && kg < 300)) {
      toast.warning(t('errors.required'));
      return;
    }
    const ok = await run(
      () => api.addBodyLog({ memberId: me.id, weightKg: Math.round(kg * 10) / 10, waistCm: Number(waist) > 0 ? Number(waist) : undefined }),
      { loading: 'toast.saving', success: 'toast.weightLogged' },
    );
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('progress.logWeight')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('progress.weightKg')} labelPlacement="stacked" fill="outline" type="number" inputmode="decimal"
            step="0.1" value={weight} onIonInput={(e) => setWeight(String(e.detail.value ?? ''))} />
          <IonInput label={`${t('progress.waistCm')} · ${t('common.optional')}`} labelPlacement="stacked" fill="outline"
            type="number" inputmode="decimal" value={waist} onIonInput={(e) => setWaist(String(e.detail.value ?? ''))} />
        </div>
      </IonContent>
    </IonModal>
  );
}

function GoalModal({ me, isOpen, onClose }: { me: User; isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const [goal, setGoal] = useState('');
  const [goalWeight, setGoalWeight] = useState('');

  useEffect(() => {
    if (isOpen) {
      setGoal(me.goal ?? '');
      setGoalWeight(me.goalWeightKg ? String(me.goalWeightKg) : '');
    }
  }, [isOpen, me]);

  const save = async () => {
    const ok = await run(
      () => api.updateMember(me.id, { goal: goal.trim() || undefined, goalWeightKg: Number(goalWeight) > 0 ? Number(goalWeight) : undefined }),
      { loading: 'toast.saving', success: 'toast.goalSaved' },
    );
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('progress.setGoal')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonInput label={t('progress.goalText')} labelPlacement="stacked" fill="outline" value={goal}
            placeholder="Lose 5 kg before Thingyan" onIonInput={(e) => setGoal(String(e.detail.value ?? ''))} />
          <IonInput label={t('progress.goalWeight')} labelPlacement="stacked" fill="outline" type="number" inputmode="decimal"
            value={goalWeight} onIonInput={(e) => setGoalWeight(String(e.detail.value ?? ''))} />
        </div>
      </IonContent>
    </IonModal>
  );
}

/* ---------------------------------- Food ---------------------------------- */

function FoodTab() {
  const { t, i18n } = useTranslation();
  const [date, setDate] = useState(todayKey());
  const { data: foods = [] } = useFoodLogs(date);
  const { run } = useAction();
  const [adding, setAdding] = useState(false);
  const isToday = date === todayKey();
  const total = foods.reduce((sum, f) => sum + (f.kcal ?? 0), 0);
  const shift = (days: number) => setDate(todayKey(addDays(new Date(`${date}T12:00:00`), days)));

  return (
    <>
      <div className="card">
        <div className="row">
          <IonButton fill="clear" size="small" aria-label={t('progress.prevDay')} onClick={() => shift(-1)}>
            <IonIcon slot="icon-only" icon={chevronBack} />
          </IonButton>
          <div style={{ flex: 1, textAlign: 'center', fontWeight: 700 }}>
            {isToday ? t('common.today') : formatDate(`${date}T12:00:00`, i18n.language)}
          </div>
          <IonButton fill="clear" size="small" aria-label={t('progress.nextDay')} disabled={isToday} onClick={() => shift(1)}>
            <IonIcon slot="icon-only" icon={chevronForward} />
          </IonButton>
        </div>
        <div className="big-number" style={{ textAlign: 'center', marginTop: 4 }}>
          {total.toLocaleString('en-US')} <span style={{ fontSize: 'var(--fs-h3)', fontWeight: 600 }}>{t('common.kcal')}</span>
        </div>
        <p className="muted" style={{ textAlign: 'center', fontSize: 'var(--fs-caption)', margin: '4px 0 0' }}>{t('progress.kcalApprox')}</p>
        <IonButton expand="block" className="ion-margin-top" onClick={() => setAdding(true)}>
          <IonIcon slot="start" icon={add} />
          {t('progress.addFood')}
        </IonButton>
      </div>

      {foods.length === 0 && <div className="empty">{t(isToday ? 'progress.noFood' : 'progress.noFoodDay')}</div>}
      {MEALS.map((meal) => {
        const items = foods.filter((f) => f.meal === meal);
        if (items.length === 0) return null;
        return (
          <div key={meal}>
            <h2 className="section-title">
              {t(`meal.${meal}`)}{' '}
              <span className="muted" style={{ fontWeight: 500, fontSize: 'var(--fs-body)' }}>
                {items.reduce((s, f) => s + (f.kcal ?? 0), 0)} {t('common.kcal')}
              </span>
            </h2>
            <IonList inset>
              {items.map((f) => (
                <IonItem key={f.id}>
                  {f.photo && (
                    <IonThumbnail slot="start" className="food-thumb">
                      <img src={f.photo} alt="" />
                    </IonThumbnail>
                  )}
                  <IonLabel>
                    <h3>{f.name}</h3>
                    {f.kcal ? <p>{f.kcal} {t('common.kcal')}</p> : null}
                  </IonLabel>
                  <IonButton slot="end" fill="clear" color="medium" aria-label={t('common.delete')}
                    onClick={() => run(() => api.deleteFoodLog(f.id), { success: 'toast.foodDeleted' })}>
                    <IonIcon slot="icon-only" icon={trashOutline} />
                  </IonButton>
                </IonItem>
              ))}
            </IonList>
          </div>
        );
      })}
      <div style={{ height: 24 }} />
      <FoodModal date={date} isOpen={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function FoodModal({ date, isOpen, onClose }: { date: string; isOpen: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { data: me } = useMe();
  const { run, busy } = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [meal, setMeal] = useState<Meal>(mealForNow());
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();
  const my = i18n.language === 'my';

  useEffect(() => {
    if (isOpen) {
      setMeal(mealForNow());
      setName('');
      setKcal('');
      setPhoto(undefined);
    }
  }, [isOpen]);

  // Foods that fit the chosen meal come first.
  const quick = [...MYANMAR_FOODS].sort((a, b) => Number(b.meals.includes(meal)) - Number(a.meals.includes(meal)));

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const data = await runAction(() => compressImage(file), { loading: 'toast.compressing', success: 'toast.photoReady' });
      setPhoto(data);
    } catch {
      // Error toast already shown.
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const save = async () => {
    if (!name.trim()) {
      toast.warning(t('errors.required'));
      return;
    }
    const ok = await run(
      () => api.addFoodLog({ memberId: me!.id, date, meal, name: name.trim(), kcal: Number(kcal) > 0 ? Number(kcal) : undefined, photo }),
      { loading: 'toast.saving', success: 'toast.foodAdded' },
    );
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('progress.addFood')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <IonSegment value={meal} onIonChange={(e) => setMeal(e.detail.value as Meal)}>
            {MEALS.map((m) => (
              <IonSegmentButton key={m} value={m}>
                <IonLabel>{t(`meal.${m}`)}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>

          <div>
            <p className="card-title">{t('progress.quickPick')}</p>
            <div className="chips">
              {quick.map((f) => {
                const label = my ? f.my : f.en;
                const selected = name === label;
                return (
                  <IonChip key={f.en} color={selected ? 'primary' : 'medium'} outline={!selected}
                    onClick={() => { setName(label); setKcal(String(f.kcal)); }}>
                    {label} · {f.kcal}
                  </IonChip>
                );
              })}
            </div>
          </div>

          <IonInput label={t('progress.foodName')} labelPlacement="stacked" fill="outline" value={name}
            onIonInput={(e) => setName(String(e.detail.value ?? ''))} />
          <IonInput label={`${t('common.kcal')} · ${t('common.optional')}`} labelPlacement="stacked" fill="outline"
            type="number" inputmode="numeric" value={kcal} onIonInput={(e) => setKcal(String(e.detail.value ?? ''))} />

          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
            onChange={(e) => void onFile(e.target.files?.[0])} />
          {photo ? (
            <div className="photo-preview">
              <img src={photo} alt="" />
              <IonButton fill="clear" color="light" aria-label={t('progress.removePhoto')} onClick={() => setPhoto(undefined)}>
                <IonIcon slot="icon-only" icon={closeCircle} />
              </IonButton>
            </div>
          ) : (
            <IonButton fill="outline" onClick={() => fileRef.current?.click()}>
              <IonIcon slot="start" icon={cameraOutline} />
              {t('progress.photo')}
            </IonButton>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
