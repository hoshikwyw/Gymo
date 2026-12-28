import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonSegment,
  IonSegmentButton, IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useGym, useGymUsers, usePayments, useReminders } from '../data/queries';
import type { Payment, PaymentMethod, User } from '../data/types';
import i18n from '../i18n';
import { formatDate, formatMMK, todayKey } from '../lib/dates';
import { banknote, bell, clock } from '../lib/icons';
import { toast, useAction } from '../lib/notify';
import { owedMonth, owingMembers, owings, useOwingsNow, type Owing } from '../lib/owed';
import { useBranchView } from '../lib/branches';
import { useDeskAction, useOnline } from '../lib/outbox';
import { lastReminder, reminderLine } from '../lib/reminder';
import ChipButton from './ChipButton';
import { ProofPicker, useRepeatCheck } from './PaymentProof';
import ReminderModal from './ReminderModal';
import { IconTile, Money } from './Tiles';

const METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'ayapay'];

/** The owner's switch in More: whether the front desk may renew with part paid now and the rest owed. */
export function OwedSettingCard() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { run, busy } = useAction();
  if (!gym) return null;
  return (
    <IonList inset className="owed-setting">
      <IonItem>
        <IconTile slot="start" icon={banknote} tone="green" />
        <IonToggle
          checked={!!gym.allowOwing} disabled={busy} justify="space-between"
          onIonChange={(e) => {
            const allow = e.detail.checked;
            if (allow === !!gym.allowOwing) return;
            void run(() => api.setAllowOwing(gym.id, allow), { loading: 'toast.saving', success: allow ? 'owed.turnedOn' : 'owed.turnedOff' });
          }}
        >
          <h3>{t('owed.settingTitle')}</h3>
          <p className="ion-text-wrap">{t('owed.settingHint')}</p>
        </IonToggle>
      </IonItem>
    </IonList>
  );
}

/**
 * On the member's page at the desk: what they still owe, a button to take a payment toward it and one
 * to send a payment reminder. Nothing when they owe nothing.
 */
export function OwedDeskCard({ member, payments }: { member: User; payments: Payment[] }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const open = useOwingsNow(payments);
  const { data: reminders = [] } = useReminders();
  const { data: people = [] } = useGymUsers();
  const [paying, setPaying] = useState(false);
  const [reminding, setReminding] = useState(false);
  if (open.length === 0) return null;
  const total = open.reduce((s, o) => s + o.left, 0);
  const last = lastReminder(reminders, member.id, 'owed');
  return (
    <div className="card owed-card">
      <p className="card-title">{t('owed.title')}</p>
      <div className="big-number owed-amount">{formatMMK(total)}</div>
      <p className="muted" style={{ margin: 0 }}>{t('owed.since', { date: formatDate(open[0].payment.paidAt, lang) })}</p>
      <div className="action-stack">
        <IonButton expand="block" onClick={() => setPaying(true)}>
          <IonIcon slot="start" icon={banknote} />
          {t('owed.takePayment')}
        </IonButton>
        <IonButton expand="block" fill="outline" onClick={() => setReminding(true)}>
          <IonIcon slot="start" icon={bell} />
          {t('owed.reminderOpen')}
        </IonButton>
        {last && (
          <div className="row reminder-last">
            <IonIcon icon={clock} aria-hidden="true" />
            <span>{reminderLine(last, people)}</span>
          </div>
        )}
      </div>
      <PayOwedModal member={member} owing={paying ? open[0] : undefined} total={total} onClose={() => setPaying(false)} />
      <ReminderModal member={reminding ? member : null} owed={total} onClose={() => setReminding(false)} />
    </div>
  );
}

/** A payment toward the oldest renewal that still has something owed. */
function PayOwedModal({ member, owing, total, onClose }: { member: User; owing?: Owing; total: number; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={!!owing} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('owed.payTitle')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {/* Keyed so each opening starts with what is left and no screenshot. */}
        {owing && <PayOwedForm key={owing.payment.id + owing.left} member={member} owing={owing} total={total} onDone={onClose} />}
      </IonContent>
    </IonModal>
  );
}

function PayOwedForm({ member, owing, total, onDone }: { member: User; owing: Owing; total: number; onDone: () => void }) {
  const { t } = useTranslation();
  const { send, busy } = useDeskAction();
  const { check, checking } = useRepeatCheck();
  const online = useOnline();
  const { at } = useBranchView();
  const [amount, setAmount] = useState<number | null>(owing.left);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [proof, setProof] = useState<string>();
  const [number, setNumber] = useState('');
  const wrong = !amount || amount < 1 || amount > owing.left;

  const save = async () => {
    if (wrong) return void toast.warning(t(amount && amount > owing.left ? 'owed.tooMuch' : 'owed.paidNowWrong'));
    const wallet = method !== 'cash';
    const answer = wallet && navigator.onLine ? await check(member.gymId, method, number) : 'new';
    if (!answer) return;
    const paid = amount;
    const ok = await send<number>({
      kind: 'payOwed', memberId: member.id, paymentId: owing.payment.id, amount: paid, method,
      transactionNo: wallet ? number : undefined, allowRepeat: answer === 'repeat', branchId: at,
      ...(wallet && navigator.onLine && proof ? { proof } : {}),
    }, {
      loading: 'toast.saving',
      // What is left on this renewal, plus what other renewals still owe.
      success: (left) => {
        const all = left + total - owing.left;
        return all > 0
          ? i18n.t('owed.paid', { amount: formatMMK(paid), left: formatMMK(all) })
          : i18n.t('owed.paidAll', { amount: formatMMK(paid) });
      },
    });
    if (ok) onDone();
  };

  return (
    <div className="stack pay-owed-form">
      <div>
        <strong>{member.name}</strong>
        <p className="muted" style={{ margin: '4px 0 0' }}>{t('owed.left', { amount: formatMMK(total) })}</p>
      </div>
      <IonInput
        label={t('owed.amount')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
        value={amount ?? ''} onIonInput={(e) => setAmount(e.detail.value ? Number(e.detail.value) || 0 : null)}
      />
      <div className="chips">
        <ChipButton selected={amount === owing.left} onClick={() => setAmount(owing.left)}>
          {t('owed.all')} · {formatMMK(owing.left)}
        </ChipButton>
      </div>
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
          {online ? <ProofPicker photo={proof} onChange={setProof} /> : <p className="muted">{t('offline.noProof')}</p>}
          <IonInput
            label={t('proof.number')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="characters"
            maxlength={60} helperText={t('proof.numberHint')} value={number} onIonInput={(e) => setNumber(e.detail.value ?? '')}
          />
        </>
      )}
      <IonButton expand="block" disabled={busy || checking || wrong} onClick={() => void save()}>
        {t('owed.takePayment')}{amount && !wrong ? ` · ${formatMMK(amount)}` : ''}
      </IonButton>
    </div>
  );
}

/** On the member's Me tab: what they still owe, so they know before they come in. */
export function MemberOwedNote({ payments }: { payments: Payment[] }) {
  const { t } = useTranslation();
  const total = owings(payments).reduce((s, o) => s + o.left, 0);
  if (total === 0) return null;
  return (
    <div className="card owed-note" role="status">
      <IonIcon icon={banknote} aria-hidden="true" />
      <p>{t('owed.me', { amount: formatMMK(total) })}</p>
    </div>
  );
}

/** The month's report: what is owed now, what was left to pay later this month, and what came in toward it. */
export function OwedReportCard({ month, branch }: { month: string; branch: string | null }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data: payments = [] } = usePayments();
  const inBranch = branch ? payments.filter((p) => p.branchId === branch) : payments;
  const owing = owingMembers(inBranch);
  const now = owing.reduce((s, m) => s + m.left, 0);
  const { given, collected } = owedMonth(inBranch, month, (iso) => todayKey(new Date(iso)));
  if (!gym?.allowOwing && now === 0 && given === 0 && collected === 0) return null;
  return (
    <>
      <h2 className="section-title">{t('owed.reportTitle')}</h2>
      <div className="card owed-report">
        <div className="row">
          <strong>{t('owed.reportNow')}</strong>
          <span className="spacer" />
          <Money text={formatMMK(now)} />
        </div>
        <p className="muted">{t('owed.members', { count: owing.length })}</p>
        <p className="muted" style={{ margin: 0 }}>{t('owed.reportGiven', { amount: formatMMK(given) })}</p>
        <p className="muted" style={{ margin: 0 }}>{t('owed.reportCollected', { amount: formatMMK(collected) })}</p>
      </div>
    </>
  );
}
