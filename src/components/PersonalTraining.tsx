import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonSegment,
  IonSegmentButton, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useClasses, useGymUsers, usePtPackages, usePtPacks, usePtSessions } from '../data/queries';
import type { PaymentMethod, PtPack, PtSession, User } from '../data/types';
import i18n from '../i18n';
import { useBranchView } from '../lib/branches';
import { formatDate, formatDay, formatMMK } from '../lib/dates';
import { add, check, undo } from '../lib/icons';
import { useAction } from '../lib/notify';
import { useDeskAction, useMyOutbox } from '../lib/outbox';
import { endsOnFor, packState, sortPacks, undoable } from '../lib/pt';
import { formatClock } from '../lib/timetable';
import ChipButton from './ChipButton';
import { ProofPicker, useRepeatCheck } from './PaymentProof';

const METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'ayapay'];

const sessionTime = (iso: string, lang: string) => {
  const d = new Date(iso);
  return `${formatDate(iso, lang)} · ${formatClock(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, lang)}`;
};

/** A pack's sessions as a bar: used, out of all. */
function PackBar({ k }: { k: PtPack }) {
  return (
    <span className="pt-bar" aria-hidden="true">
      <span style={{ width: `${(k.used / k.sessions) * 100}%` }} />
    </span>
  );
}

/** "7 left · use by 20 Feb 2027", or used up / expired. */
function PackLine({ k, lang }: { k: PtPack; lang: string }) {
  const { t } = useTranslation();
  const state = packState(k);
  if (state === 'usedUp') return <>{t('pt.usedUp', { sessions: k.sessions })}</>;
  if (state === 'expired') return <>{t('pt.expiredOn', { date: formatDay(k.endsOn!, lang), left: k.sessions - k.used })}</>;
  return (
    <>
      {t('pt.leftOf', { left: k.sessions - k.used, sessions: k.sessions })}
      {k.endsOn && ` · ${t('pt.useBy', { date: formatDay(k.endsOn, lang) })}`}
    </>
  );
}

/** For the owner and front desk, on a member's page: their packs, ticking sessions off, and selling a pack. */
export function PtFrontDesk({ member }: { member: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: packages = [] } = usePtPackages();
  const { data: saved = [] } = usePtPacks(member.id);
  const { data: sessions = [] } = usePtSessions(member.id);
  const { run, busy: undoing } = useAction();
  const desk = useDeskAction();
  const busy = undoing || desk.busy;
  // Ticks saved on the phone while offline already count against what is left.
  const outbox = useMyOutbox();
  const queued = (packId: string) => outbox.filter((i) => !i.failed && i.action.kind === 'ptSession' && i.action.packId === packId).length;
  const packs = saved.map((k) => ({ ...k, used: Math.min(k.sessions, k.used + queued(k.id)) }));
  const [presentAlert] = useIonAlert();
  const [selling, setSelling] = useState(false);
  if (packages.length === 0 && packs.length === 0) return null;
  const canUndo = undoable(sessions);

  const tick = (k: PtPack) =>
    presentAlert({
      header: t('pt.tickTitle', { name: member.name }),
      message: t('pt.tickAsk', { pack: k.name, left: k.sessions - k.used - 1 }),
      inputs: [{ name: 'coach', type: 'text', value: k.coach, placeholder: t('pt.coach'), attributes: { maxlength: 60, 'aria-label': t('pt.coach') } }],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('pt.tick'),
          handler: (v: { coach?: string }) => void desk.send<PtPack>({ kind: 'ptSession', memberId: member.id, packId: k.id, coach: v.coach }, {
            loading: 'toast.saving',
            success: (after) => i18n.t('pt.ticked', { count: after.sessions - after.used }),
          }),
        },
      ],
    });

  const takeBack = (s: PtSession) =>
    presentAlert({
      header: t('pt.undoTitle'),
      message: t('pt.undoAsk', { when: sessionTime(s.at, lang) }),
      buttons: [
        { text: t('booking.keep'), role: 'cancel' },
        { text: t('pt.undo'), role: 'destructive', handler: () => void run(() => api.undoPtSession(s.id), { loading: 'toast.working', success: 'pt.undone' }) },
      ],
    });

  const packName = (id: string) => packs.find((k) => k.id === id)?.name ?? '';

  return (
    <>
      <h2 className="section-title">{t('pt.title')}</h2>
      {packs.length > 0 && (
        <IonList inset className="pt-packs">
          {sortPacks(packs).map((k) => (
            <IonItem key={k.id} className={`pt-pack ${packState(k)}`}>
              <IonLabel>
                <h3>{k.name}{k.coach && <span className="muted"> · {k.coach}</span>}</h3>
                <PackBar k={k} />
                <p><PackLine k={k} lang={lang} /></p>
                {queued(k.id) > 0 && <p className="desk-queued">{t('offline.ticksWaiting', { count: queued(k.id) })}</p>}
              </IonLabel>
              {packState(k) === 'open' && (
                <IonButton slot="end" size="small" disabled={busy} onClick={() => tick(k)}>
                  <IonIcon slot="start" icon={check} aria-hidden="true" />{t('pt.tick')}
                </IonButton>
              )}
            </IonItem>
          ))}
        </IonList>
      )}
      {packages.length > 0 && (
        <div className="pad">
          <IonButton expand="block" fill="outline" onClick={() => setSelling(true)}>
            <IonIcon slot="start" icon={add} aria-hidden="true" />{t('pt.sell')}
          </IonButton>
        </div>
      )}
      {sessions.length > 0 && (
        <>
          <p className="card-title pad">{t('pt.recent')}</p>
          <IonList inset className="pt-sessions">
            {sessions.slice(0, 5).map((s) => (
              <IonItem key={s.id}>
                <IonLabel>
                  <h3>{s.coach || t('pt.noCoach')}<span className="muted"> · {packName(s.packId)}</span></h3>
                  <p>{sessionTime(s.at, lang)}</p>
                </IonLabel>
                {canUndo.has(s.id) && (
                  <IonButton slot="end" fill="clear" color="medium" disabled={busy} onClick={() => takeBack(s)}>
                    <IonIcon slot="start" icon={undo} aria-hidden="true" />{t('pt.undo')}
                  </IonButton>
                )}
              </IonItem>
            ))}
          </IonList>
        </>
      )}
      <SellModal member={member} isOpen={selling} onClose={() => setSelling(false)} />
    </>
  );
}

function SellModal({ member, isOpen, onClose }: { member: User; isOpen: boolean; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: packages = [] } = usePtPackages();
  const { data: classes = [] } = useClasses();
  const { data: people = [] } = useGymUsers();
  const { run, busy } = useAction();
  const { at } = useBranchView();
  const { check: checkNumber, checking } = useRepeatCheck();
  const [chosen, setChosen] = useState<string>();
  const [amount, setAmount] = useState<number | null>(null);
  const [coach, setCoach] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [proof, setProof] = useState<string>();
  const [number, setNumber] = useState('');
  const pack = packages.find((k) => k.id === chosen) ?? packages[0];
  const price = amount ?? pack?.price ?? 0;
  // Coaches already named in the timetable, and the owner and front desk.
  const coaches = [...new Set([
    ...classes.map((c) => c.coach.trim()),
    ...people.filter((u) => u.role === 'owner' || u.role === 'staff').map((u) => u.name),
  ].filter(Boolean))].slice(0, 6);

  const reset = () => { setChosen(undefined); setAmount(null); setCoach(''); setMethod('cash'); setProof(undefined); setNumber(''); };

  const save = async () => {
    if (!pack) return;
    const wallet = method !== 'cash';
    const answer = wallet ? await checkNumber(member.gymId, method, number) : 'new';
    if (!answer) return;
    const ok = await run(() => api.sellPtPack(member.id, {
      packageId: pack.id, method, coach, amount: price, proof: wallet ? proof : undefined, transactionNo: wallet ? number : undefined,
      allowRepeat: answer === 'repeat', branchId: at,
    }), { loading: 'toast.saving', success: () => i18n.t('pt.sold', { name: member.name }) });
    if (ok) { reset(); onClose(); }
  };

  return (
    <IonModal isOpen={isOpen} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}
      onDidDismiss={() => { reset(); onClose(); }}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('pt.sell')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy || checking || !pack} onClick={save}>{t('pt.sellButton')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {pack && (
          <div className="stack">
            <div className="chips">
              {packages.map((k) => (
                <ChipButton key={k.id} selected={k.id === pack.id} onClick={() => { setChosen(k.id); setAmount(null); }}>
                  {k.name} · {formatMMK(k.price)}
                </ChipButton>
              ))}
            </div>
            <p className="muted" style={{ margin: 0 }}>
              {t('pt.sessionsCount', { count: pack.sessions })} · {pack.days
                ? t('pt.useBy', { date: formatDay(endsOnFor(pack.days), lang) })
                : t('pt.noLimit')}
            </p>

            <IonInput label={t('pt.coach')} labelPlacement="stacked" fill="outline" maxlength={60}
              placeholder={t('pt.coachHint')} value={coach} onIonInput={(e) => setCoach(e.detail.value ?? '')} />
            {coaches.length > 0 && (
              <div className="chips">
                {coaches.map((c) => <ChipButton key={c} selected={c === coach.trim()} onClick={() => setCoach(c)}>{c}</ChipButton>)}
              </div>
            )}

            <IonInput label={t('members.amount')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
              value={price} onIonInput={(e) => setAmount(Number(e.detail.value) || 0)} />

            <div>
              <p className="card-title">{t('members.method')}</p>
              <IonSegment value={method} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
                {METHODS.map((m) => (
                  <IonSegmentButton key={m} value={m}><IonLabel>{t(`pay.${m}`)}</IonLabel></IonSegmentButton>
                ))}
              </IonSegment>
            </div>

            {method !== 'cash' && (
              <>
                <ProofPicker photo={proof} onChange={setProof} />
                <IonInput label={t('proof.number')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="characters"
                  maxlength={60} helperText={t('proof.numberHint')} value={number} onIonInput={(e) => setNumber(e.detail.value ?? '')} />
              </>
            )}
            <p className="muted" style={{ margin: 0 }}>{t('pt.sellNote')}</p>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}

/** For the member, on Me: sessions left on their packs, and the latest sessions. */
export function PtMine({ memberId }: { memberId: string }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: packs = [] } = usePtPacks(memberId);
  const { data: sessions = [] } = usePtSessions(memberId);
  if (packs.length === 0) return null;
  const shown = sortPacks(packs).filter((k, i) => packState(k) === 'open' || i === 0);

  return (
    <div className="card pt-mine">
      <p className="card-title">{t('pt.title')}</p>
      {shown.map((k) => (
        <div key={k.id} className={`pt-mine-pack ${packState(k)}`}>
          {packState(k) === 'open' && (
            <div className="big-number">{k.sessions - k.used}<span className="muted"> {t('pt.leftShort', { count: k.sessions - k.used })}</span></div>
          )}
          <strong>{k.name}{k.coach && ` · ${k.coach}`}</strong>
          <PackBar k={k} />
          <p className="muted"><PackLine k={k} lang={lang} /></p>
        </div>
      ))}
      {sessions.length > 0 && (
        <>
          <p className="card-title" style={{ marginTop: 12 }}>{t('pt.recent')}</p>
          <ul className="pt-mine-sessions">
            {sessions.slice(0, 3).map((s) => (
              <li key={s.id}><span>{s.coach || t('pt.noCoach')}</span><span className="muted">{sessionTime(s.at, lang)}</span></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
