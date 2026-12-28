import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonNote,
  IonPage, IonRefresher, IonRefresherContent, IonSearchbar, IonSegment, IonSegmentButton, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import ChipButton from '../../components/ChipButton';
import { DayPassOptionsModal } from '../../components/DayPasses';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { useDayPasses, useGym } from '../../data/queries';
import type { DayPass, DayPassOption, PaymentMethod } from '../../data/types';
import i18n from '../../i18n';
import { useBranchView } from '../../lib/branches';
import { optionText } from '../../lib/dayPasses';
import { formatDay, formatMMK, todayKey } from '../../lib/dates';
import { add, checkCircle, clear, search, ticket } from '../../lib/icons';
import { toast } from '../../lib/notify';
import { useDeskAction, useMyOutbox } from '../../lib/outbox';
import { isMyanmarMobile, phoneKey } from '../../lib/phone';
import { useIsOwner } from '../../store/session';

const METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'ayapay'];

/** Whether a pass can still be used: not used up and not past its last day. */
const inUse = (d: DayPass, today: string) => d.used < d.visits && d.lastDay >= today;

/**
 * Day passes at the front desk: sell a pass to a visitor who is not a member (the sale is their first
 * visit), and tick off later visits on a pass of several visits. Works offline like the other desk actions.
 */
export default function DayPasses() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const isOwner = useIsOwner();
  const { data: gym } = useGym();
  const query = useDayPasses();
  const view = useBranchView();
  const desk = useDeskAction();
  const outbox = useMyOutbox().filter((i) => !i.failed);
  const [selling, setSelling] = useState(false);
  const [editing, setEditing] = useState(false);
  const [find, setFind] = useState('');
  const options = gym?.dayPasses ?? [];
  const today = todayKey();
  const passes = (query.data ?? []).filter((d) => view.inView(d));
  const words = find.trim().toLowerCase();
  const digits = phoneKey(find);
  const found = passes.filter((d) => !words || d.name.toLowerCase().includes(words) || (digits.length >= 3 && phoneKey(d.phone).includes(digits)));
  const active = found.filter((d) => inUse(d, today));
  const ended = found.filter((d) => !inUse(d, today)).slice(0, 10);
  const cameToday = (d: DayPass) => !!d.lastVisitAt && todayKey(new Date(d.lastVisitAt)) === today;
  const waiting = (d: DayPass) => outbox.some((i) => i.action.kind === 'usePass' && i.action.passId === d.id);
  const visitorsToday = passes.filter(cameToday).length + outbox.filter((i) => i.action.kind === 'sellPass' || i.action.kind === 'usePass').length;

  const checkIn = (d: DayPass) =>
    void desk.send({ kind: 'usePass', memberId: '', passId: d.id, name: d.name, branchId: view.at }, {
      loading: 'toast.saving',
      success: (r: DayPass) => i18n.t('dayPass.checkedIn', { name: r.name, left: r.visits - r.used }),
    });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('dayPass.title')}</IonTitle>
          {isOwner && options.length > 0 && (
            <IonButtons slot="end"><IonButton onClick={() => setEditing(true)}>{t('dayPass.prices')}</IonButton></IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />

        {options.length === 0 ? (
          <EmptyState pose="coach" action={isOwner && (
            <IonButton onClick={() => setEditing(true)}><IonIcon slot="start" icon={add} />{t('dayPass.setUp')}</IonButton>
          )}>
            {t(isOwner ? 'dayPass.noneOwner' : 'dayPass.noneDesk')}
          </EmptyState>
        ) : (
          <>
            <div className="card day-pass-top">
              <p className="card-title">{t('dayPass.today')}</p>
              <div className="big-number">{visitorsToday}</div>
              <p className="muted" style={{ margin: '0 0 12px' }}>{t('dayPass.todayHint')}</p>
              <IonButton expand="block" onClick={() => setSelling(true)}>
                <IonIcon slot="start" icon={ticket} />
                {t('dayPass.sell')}
              </IonButton>
            </div>

            {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : (
              <>
                {passes.length > 0 && (
                  <IonSearchbar searchIcon={search} clearIcon={clear} placeholder={t('dayPass.find')} value={find}
                    onIonInput={(e) => setFind(e.detail.value ?? '')} />
                )}
                <h2 className="section-title">{t('dayPass.inUse')}</h2>
                {active.length === 0 ? (
                  <div className="empty">{t(words ? 'dayPass.noneFound' : 'dayPass.noneInUse')}</div>
                ) : (
                  <IonList inset className="day-pass-list">
                    {active.map((d) => (
                      <IonItem key={d.id} className="day-pass-row">
                        <IonLabel className="ion-text-wrap">
                          <h3>{d.name}</h3>
                          <p>{passLine(d, lang)}</p>
                          {d.phone && <p>{d.phone}</p>}
                          {d.visits > 1 && (
                            cameToday(d) ? (
                              <p className="day-pass-came"><IonIcon icon={checkCircle} aria-hidden="true" /> {t('dayPass.cameToday')}</p>
                            ) : waiting(d) ? (
                              <p className="day-pass-came">{t('offline.waitingHere')}</p>
                            ) : (
                              <IonButton size="small" disabled={desk.busy} onClick={() => checkIn(d)}>{t('dayPass.checkIn')}</IonButton>
                            )
                          )}
                        </IonLabel>
                      </IonItem>
                    ))}
                  </IonList>
                )}
                {ended.length > 0 && (
                  <>
                    <h2 className="section-title">{t('dayPass.ended')}</h2>
                    <IonList inset>
                      {ended.map((d) => (
                        <IonItem key={d.id}>
                          <IonLabel>
                            <h3>{d.name}</h3>
                            <p>{passLine(d, lang)}</p>
                          </IonLabel>
                          <IonNote slot="end">{t(d.used >= d.visits ? 'dayPass.usedUp' : 'dayPass.over')}</IonNote>
                        </IonItem>
                      ))}
                    </IonList>
                  </>
                )}
              </>
            )}
          </>
        )}
        <div style={{ height: 24 }} />
        <SellModal open={selling} options={options} branchId={view.at} send={desk.send} busy={desk.busy} onClose={() => setSelling(false)} />
        {isOwner && <DayPassOptionsModal open={editing} options={options} onClose={() => setEditing(false)} />}
      </IonContent>
    </IonPage>
  );
}

/** "10 visits · 3 of 10 used · until 5 Feb 2027" */
function passLine(d: DayPass, lang: string) {
  const t = i18n.t.bind(i18n);
  const parts = [d.pass];
  if (d.visits > 1) parts.push(t('dayPass.used', { used: d.used, visits: d.visits }));
  parts.push(d.visits > 1 || d.lastDay !== todayKey(new Date(d.createdAt)) ? t('dayPass.until', { date: formatDay(d.lastDay, lang) }) : formatDay(d.lastDay, lang));
  return parts.join(' · ');
}

type Send = ReturnType<typeof useDeskAction>['send'];

/** Pick the pass, type the visitor's name (and phone, if they give it), pick how they paid. */
function SellModal({ open, options, branchId, send, busy, onClose }: {
  open: boolean; options: DayPassOption[]; branchId: string | undefined; send: Send; busy: boolean; onClose: () => void;
}) {
  const { t } = useTranslation();
  const [pass, setPass] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const picked = options.find((o) => o.name === pass) ?? (options.length === 1 ? options[0] : undefined);
  const reset = () => { setPass(null); setName(''); setPhone(''); setMethod('cash'); };

  const sell = async () => {
    if (!picked) { toast.warning(t('dayPass.pickPass')); return; }
    if (!name.trim()) { toast.warning(t('dayPass.needName')); return; }
    if (phone.trim() && !isMyanmarMobile(phone)) { toast.warning(t('errors.invalidPhone')); return; }
    const ok = await send({
      kind: 'sellPass', memberId: '', pass: picked.name, name: name.trim(), phone: phone.trim(), method, branchId, price: picked.price,
    }, { loading: 'toast.saving', success: (d: DayPass) => i18n.t('dayPass.sold', { name: d.name, amount: formatMMK(d.price) }) });
    if (ok) { reset(); onClose(); }
  };

  return (
    <IonModal isOpen={open} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('dayPass.sell')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void sell(); }}>
          <p className="card-title" style={{ margin: 0 }}>{t('dayPass.which')}</p>
          <div className="chips day-pass-options">
            {options.map((o) => (
              <ChipButton key={o.name} selected={picked?.name === o.name} onClick={() => setPass(o.name)}>
                {o.name} · {formatMMK(o.price)}
              </ChipButton>
            ))}
          </div>
          {picked && <p className="muted" style={{ margin: 0 }}>{optionText(picked)}</p>}
          <IonInput label={t('dayPass.name')} labelPlacement="stacked" fill="outline" maxlength={60} autocapitalize="words"
            value={name} onIonInput={(e) => setName(e.detail.value ?? '')} />
          <IonInput label={`${t('dayPass.phone')} (${t('common.optional')})`} labelPlacement="stacked" fill="outline" type="tel"
            inputmode="tel" maxlength={20} helperText={t('dayPass.phoneHint')} value={phone} onIonInput={(e) => setPhone(e.detail.value ?? '')} />
          <p className="card-title" style={{ margin: '8px 0 0' }}>{t('dayPass.paidBy')}</p>
          <IonSegment value={method} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
            {METHODS.map((m) => <IonSegmentButton key={m} value={m}><IonLabel>{t(`pay.${m}`)}</IonLabel></IonSegmentButton>)}
          </IonSegment>
          <IonButton type="submit" expand="block" disabled={busy}>
            {picked ? t('dayPass.sellFor', { amount: formatMMK(picked.price) }) : t('dayPass.sell')}
          </IonButton>
        </form>
      </IonContent>
    </IonModal>
  );
}
