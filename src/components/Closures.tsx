import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonNote, IonTitle,
  IonToggle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useClosures, useMembers } from '../data/queries';
import type { ClosureKind } from '../data/types';
import {
  CLOSURE_KINDS, MAX_CLOSURE_DAYS, closurePreview, dayFromToday, formatRange, isOngoing, nextClosure, overlaps, reopensOn, spanDays,
} from '../lib/closures';
import { calendarClosed } from '../lib/icons';
import { useAction } from '../lib/notify';
import { useSession } from '../store/session';
import ChipButton from './ChipButton';

/**
 * On the member's Today and the owner's Home: the gym is closed today or within two weeks. A member
 * also sees the days added to their membership, or that they will be.
 */
export function ClosureCard({ member }: { member?: boolean }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: list = [] } = useClosures();
  const c = nextClosure(list);
  if (!c) return null;
  const now = isOngoing(c);
  const why = c.reason || (c.kind === 'other' ? '' : t(`closures.kinds.${c.kind}`));
  const mine = member ? c.extensions[0]?.days : undefined;
  return (
    <div className={`card closure-card${now ? ' now' : ''}`} role="status" data-testid="closure-card">
      <IonIcon icon={calendarClosed} aria-hidden="true" />
      <div>
        <h3>{now ? t('closures.now') : t('closures.soon', { when: formatRange(c, lang) })}</h3>
        <p>{[now && c.starts !== c.ends ? formatRange(c, lang) : '', why].filter(Boolean).join(' · ') || t('closures.reopens', { date: reopensOn(c, lang) })}</p>
        {(now || why) && <p className="muted">{t('closures.reopens', { date: reopensOn(c, lang) })}</p>}
        {member && c.extend && (
          <p className="closure-days">{mine ? t('closures.myDays', { count: mine }) : !c.appliedAt ? t('closures.willAdd') : null}</p>
        )}
      </div>
    </div>
  );
}

/** The owner adds closed days: dates, why, and whether members get the days back. */
export function ClosureModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { run, busy } = useAction();
  const gymId = useSession((s) => s.gymId) ?? '';
  const userId = useSession((s) => s.userId) ?? '';
  const { data: list = [] } = useClosures();
  const { data: members = [] } = useMembers();
  const tomorrow = dayFromToday(1);
  const [starts, setStarts] = useState(tomorrow);
  const [ends, setEnds] = useState(tomorrow);
  const [kind, setKind] = useState<ClosureKind>('holiday');
  const [reason, setReason] = useState('');
  const [extend, setExtend] = useState(true);

  const span = spanDays(starts, ends);
  const tooLong = span > MAX_CLOSURE_DAYS;
  const clash = span > 0 && overlaps(list, starts, ends);
  const preview = closurePreview(members, starts, ends);
  const minDay = dayFromToday(-60);
  const maxDay = dayFromToday(365);
  const valid = span > 0 && !tooLong && !clash && starts >= minDay && starts <= maxDay;

  const reset = () => {
    setStarts(tomorrow); setEnds(tomorrow); setKind('holiday'); setReason(''); setExtend(true);
  };
  const save = async () => {
    const done = await run(() => api.addClosure(gymId, { starts, ends, kind, reason, extend }, userId), {
      loading: 'toast.saving', success: 'closures.added',
    });
    if (done) { reset(); onClose(); }
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('closures.addTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack closure-form">
          <div className="closure-dates">
            <IonInput label={t('closures.from')} labelPlacement="stacked" fill="outline" type="date" min={minDay} max={maxDay}
              value={starts} data-testid="closure-from"
              onIonInput={(e) => {
                const v = String(e.detail.value ?? '');
                setStarts(v);
                if (v && (!ends || ends < v)) setEnds(v);
              }} />
            <IonInput label={t('closures.to')} labelPlacement="stacked" fill="outline" type="date" min={starts}
              value={ends} data-testid="closure-to" onIonInput={(e) => setEnds(String(e.detail.value ?? ''))} />
          </div>
          {span > 0 && (
            <p className={`closure-span${tooLong || clash ? ' bad' : ''}`} role={tooLong || clash ? 'alert' : undefined}>
              {tooLong ? t('closures.tooLong') : clash ? t('closures.overlap') : t('closures.days', { count: span })}
            </p>
          )}

          <div>
            <div className="field-label">{t('closures.why')}</div>
            <div className="chips" role="radiogroup" aria-label={t('closures.why')}>
              {CLOSURE_KINDS.map((k) => (
                <ChipButton key={k} selected={kind === k} onClick={() => setKind(k)}>{t(`closures.kinds.${k}`)}</ChipButton>
              ))}
            </div>
          </div>
          <IonInput label={t('closures.reason')} labelPlacement="stacked" fill="outline" maxlength={100} counter
            placeholder={t('closures.reasonPlaceholder')} value={reason} onIonInput={(e) => setReason(String(e.detail.value ?? ''))} />

          <IonList inset className="closure-extend">
            <IonItem lines="none">
              <IonLabel className="ion-text-wrap" id="closure-extend-label">
                {t('closures.extend')}
                <IonNote className="closure-hint">{t('closures.extendHint')}</IonNote>
              </IonLabel>
              <IonToggle slot="end" checked={extend} onIonChange={(e) => setExtend(e.detail.checked)} aria-labelledby="closure-extend-label"
                data-testid="closure-extend" />
            </IonItem>
          </IonList>
          {valid && (
            <p className="muted closure-preview" data-testid="closure-preview">
              {!extend ? t('closures.noExtend') : preview.members === 0 ? t('closures.previewNone')
                : t('closures.preview', { count: preview.members, span: t('closures.days', { count: preview.days }) })}
            </p>
          )}

          <IonButton expand="block" disabled={!valid || busy} onClick={() => void save()}>{t('closures.save')}</IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}

