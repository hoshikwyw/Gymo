import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonList, IonModal, IonTitle, IonToolbar,
  useIonAlert,
} from '@ionic/react';
import { pauseCircleOutline, playCircleOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { usePauses } from '../data/queries';
import type { User } from '../data/types';
import { addDays, formatDate, formatDay, isPaused, membershipStatus, todayKey } from '../lib/dates';
import { toast, useAction } from '../lib/notify';

const QUICK_DAYS = [7, 14, 30];
const REASONS = ['travel', 'sick', 'thingyan', 'work'] as const;

/** Days from today to the last paused day, today included. */
const daysLeftInPause = (pausedUntil: string) =>
  Math.round((new Date(`${pausedUntil}T12:00:00`).getTime() - new Date(`${todayKey()}T12:00:00`).getTime()) / 86_400_000) + 1;

/** Member screens: "Paused until 26 Dec. Your days are kept." */
export function PausedNote({ member }: { member: User }) {
  const { t, i18n } = useTranslation();
  if (!isPaused(member.pausedUntil)) return null;
  return (
    <div className="row pause-note">
      <IonIcon icon={pauseCircleOutline} aria-hidden="true" />
      <span>{t('pause.until', { date: formatDay(member.pausedUntil!, i18n.language) })}</span>
    </div>
  );
}

/** Owner's member page: pause, resume and the pause history. */
export function PauseControls({ member }: { member: User }) {
  const { t, i18n } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const { data: pauses = [] } = usePauses(member.id);
  const [open, setOpen] = useState(false);
  const lang = i18n.language;
  const status = membershipStatus(member.membershipEnd, member.pausedUntil);
  const paused = status === 'paused';

  const resume = () => {
    const unused = daysLeftInPause(member.pausedUntil!);
    void presentAlert({
      header: t('pause.resume'),
      message: t('pause.resumeConfirm', { name: member.name, count: unused }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('pause.resume'), handler: () => void run(() => api.resumeMembership(member.id), { success: 'pause.resumed' }) },
      ],
    });
  };

  return (
    <>
      {paused && (
        <div className="pause-banner">
          <div className="row">
            <IonIcon icon={pauseCircleOutline} color="tertiary" aria-hidden="true" />
            <strong>{t('pause.until', { date: formatDay(member.pausedUntil!, lang) })}</strong>
          </div>
          <p className="muted">{t('pause.ownerHint')}</p>
          <IonButton fill="outline" color="tertiary" expand="block" disabled={busy} onClick={resume}>
            <IonIcon slot="start" icon={playCircleOutline} aria-hidden="true" />
            {t('pause.resume')}
          </IonButton>
        </div>
      )}
      {(status === 'active' || status === 'expiring') && (
        <IonButton fill="clear" color="tertiary" expand="block" disabled={busy} onClick={() => setOpen(true)}>
          <IonIcon slot="start" icon={pauseCircleOutline} aria-hidden="true" />
          {t('pause.pause')}
        </IonButton>
      )}
      {pauses.length > 0 && (
        <div className="pause-history">
          <p className="card-title">{t('pause.history')}</p>
          <ul>
            {pauses.map((p) => (
              <li key={p.id}>
                <span className="pause-dates">
                  {formatDay(p.starts, lang)} – {formatDay(p.ends, lang)} · {t('common.days', { count: p.days })}
                </span>
                {p.reason && <span className="muted"> · {p.reason}</span>}
                {p.resumedOn && <div className="muted">{t('pause.resumedOn', { date: formatDay(p.resumedOn, lang) })}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <PauseModal member={member} isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}

function PauseModal({ member, isOpen, onClose }: { member: User; isOpen: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { run, busy } = useAction();
  const [days, setDays] = useState(14);
  const [reason, setReason] = useState('');
  const valid = Number.isInteger(days) && days >= 1 && days <= 90;
  const lang = i18n.language;

  const save = async () => {
    if (!valid) return void toast.warning(t('pause.daysRange'));
    const ok = await run(() => api.pauseMembership(member.id, days, reason), {
      loading: 'toast.saving',
      success: (m) => t('pause.paused', { name: member.name, date: formatDate(m.membershipEnd!, lang) }),
    });
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.85} breakpoints={[0, 0.85, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('pause.title')}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={save}>{t('pause.confirm')}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <p className="muted pad">{t('pause.hint', { name: member.name })}</p>
        <p className="card-title pad">{t('pause.howLong')}</p>
        <div className="pause-days pad" role="group" aria-label={t('pause.howLong')}>
          {QUICK_DAYS.map((d) => (
            <IonButton
              key={d} size="small" fill={days === d ? 'solid' : 'outline'} color={days === d ? 'primary' : 'medium'}
              aria-pressed={days === d} onClick={() => setDays(d)}
            >
              {t('common.days', { count: d })}
            </IonButton>
          ))}
        </div>
        <IonList inset>
          <IonItem>
            <IonInput
              type="number" inputmode="numeric" min={1} max={90} label={t('pause.days')} labelPlacement="stacked"
              helperText={t('pause.daysRange')} value={days}
              onIonInput={(e) => setDays(Number(e.detail.value))}
            />
          </IonItem>
          <IonItem>
            <IonInput
              label={`${t('pause.reason')} (${t('common.optional')})`} labelPlacement="stacked" maxlength={100}
              value={reason} onIonInput={(e) => setReason(String(e.detail.value ?? ''))}
            />
          </IonItem>
        </IonList>
        <div className="pause-reasons pad">
          {REASONS.map((r) => (
            <IonButton key={r} size="small" fill="outline" color="medium" onClick={() => setReason(t(`pause.reasons.${r}`))}>
              {t(`pause.reasons.${r}`)}
            </IonButton>
          ))}
        </div>
        {valid && member.membershipEnd && (
          <div className="card pause-summary" aria-live="polite">
            <div>{t('pause.summaryUntil', { date: formatDay(todayKey(addDays(new Date(), days - 1)), lang) })}</div>
            <strong>{t('pause.summaryEnd', { date: formatDate(addDays(new Date(member.membershipEnd), days).toISOString(), lang) })}</strong>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}
