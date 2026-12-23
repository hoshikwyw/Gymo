import {
  IonBackButton, IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList,
  IonPage, IonSegment, IonSegmentButton, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import ChipButton from '../../components/ChipButton';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState, LoadingState } from '../../components/Mascot';
import { ProofPicker } from '../../components/PaymentProof';
import ContactButtons from '../../components/ContactButtons';
import { api } from '../../data/api';
import { storeRules } from '../../native';
import { useGym, useMembers, usePayTo, useSubscriptionPayments, useSubscriptionPlans, useSupportPhone } from '../../data/queries';
import type { PaymentMethod, PlanId, SubscriptionPayment } from '../../data/types';
import { addMonths, formatDate, formatMMK, membershipStatus } from '../../lib/dates';
import { check, copy } from '../../lib/icons';
import { toast, useAction } from '../../lib/notify';
import { MONTH_OPTIONS, renewFrom, subStatusColor, subscriptionState } from '../../lib/subscription';

const WALLETS: PaymentMethod[] = ['kbzpay', 'wavepay', 'ayapay'];

const payColor: Record<SubscriptionPayment['status'], string> = {
  pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'medium',
};

/**
 * Owner page: the gym's Gymo plan, how long it is paid for, and paying for more by wallet with a screenshot.
 * In the phone apps (storeRules) it shows the plan's status only: no prices, accounts or paying.
 */
export default function Subscription() {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: gym, isPending, isError, refetch } = useGym();
  const { data: plans = [] } = useSubscriptionPlans();
  const { data: payTo = [] } = usePayTo();
  const { data: payments = [] } = useSubscriptionPayments();
  const { data: members = [] } = useMembers();
  const { data: support } = useSupportPhone();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();

  // Starts on the gym's own plan.
  const [picked, setPlan] = useState<PlanId>();
  const [months, setMonths] = useState<number>(1);
  const [method, setMethod] = useState<PaymentMethod>('kbzpay');
  const [proof, setProof] = useState<string>();
  const [number, setNumber] = useState('');

  if (isPending || isError || !gym) {
    return (
      <IonPage>
        <Header title={t('sub.title')} />
        <IonContent>{isError ? <ErrorState onRetry={() => void refetch()} /> : <LoadingState />}</IonContent>
      </IonPage>
    );
  }

  const plan = picked ?? gym.plan;
  const state = subscriptionState(gym);
  const current = plans.find((p) => p.id === gym.plan);
  const chosen = plans.find((p) => p.id === plan);
  const activeCount = members.filter((m) => ['active', 'expiring'].includes(membershipStatus(m.membershipEnd))).length;
  const overLimit = current?.memberLimit != null && activeCount > current.memberLimit;
  const pending = payments.find((p) => p.status === 'pending');
  const history = payments.filter((p) => p.status !== 'pending');
  const total = (chosen?.price ?? 0) * months;
  const planName = (id: PlanId) => t(`sub.plans.${id}`);
  const monthsText = (n: number) => (n === 1 ? t('members.month') : t('members.months', { count: n }));

  const statusText = {
    trial: t('sub.trialLeft', { count: state.daysLeft, date: formatDate(gym.paidUntil, lang) }),
    active: t(storeRules ? 'sub.store.activeLeft' : 'sub.activeLeft', { count: state.daysLeft, date: formatDate(gym.paidUntil, lang) }),
    grace: t(storeRules ? 'sub.store.graceLeft' : 'sub.graceLeft', { count: state.daysLeft, date: formatDate(state.lockDate, lang) }),
    locked: t(storeRules ? 'sub.store.lockedText' : 'sub.lockedText'),
  }[state.status];

  const send = async () => {
    if (!proof) {
      toast.warning(t('errors.proofRequired'));
      return;
    }
    const sent = await run(
      () => api.requestSubscriptionPayment(gym.id, { plan, months, method, proof, transactionNo: number.trim() || undefined }),
      { loading: 'toast.saving', success: 'sub.sent' },
    );
    if (sent) {
      setProof(undefined);
      setNumber('');
    }
  };

  const cancel = (id: string) =>
    presentAlert({
      header: t('sub.cancel'),
      message: t('sub.cancelAsk'),
      buttons: [
        { text: t('common.no'), role: 'cancel' },
        { text: t('sub.cancel'), role: 'destructive', handler: () => void run(() => api.cancelSubscriptionPayment(id), { success: 'sub.cancelled' }) },
      ],
    });

  const copyNo = (no: string) => run(() => navigator.clipboard.writeText(no), { success: 'sub.copied' });

  return (
    <IonPage>
      <Header title={t('sub.title')} />
      <IonContent fullscreen>
        <div className={`card sub-status sub-${state.status}`} aria-live="polite">
          <div className="row">
            <span className="sub-plan">{t('sub.planName', { plan: planName(gym.plan) })}</span>
            <span className="spacer" />
            <IonBadge color={subStatusColor[state.status]}>{storeRules && state.status === 'grace' ? t('sub.store.statusGrace') : t(`sub.status.${state.status}`)}</IonBadge>
          </div>
          <p className="sub-status-text">{statusText}</p>
          {current && (
            <div className="sub-meter">
              <div className="row">
                <span>
                  {current.memberLimit == null
                    ? t('sub.membersNoLimit', { count: activeCount })
                    : t('sub.membersUsed', { count: activeCount, limit: current.memberLimit })}
                </span>
              </div>
              {current.memberLimit != null && (
                <div className={`meter${overLimit ? ' over' : ''}`} role="progressbar" aria-valuemin={0}
                  aria-valuemax={current.memberLimit} aria-valuenow={activeCount}>
                  <span style={{ width: `${Math.min(100, (activeCount / current.memberLimit) * 100)}%` }} />
                </div>
              )}
              {overLimit && <p className="sub-warn">{t(storeRules ? 'sub.store.overLimit' : 'sub.overLimit')}</p>}
            </div>
          )}
        </div>

        {storeRules ? (
          support && <div className="card stack sub-contact">
            <div>
              <p className="card-title">{t('sub.store.contactTitle')}</p>
              <p className="sub-status-text" style={{ marginTop: 0 }}>{t('sub.store.contactText')}</p>
            </div>
            <ContactButtons phone={support} />
          </div>
        ) : pending ? (
          <div className="card sub-pending">
            <p className="card-title">{t('sub.pendingTitle')}</p>
            <p className="sub-status-text">
              {t('sub.pendingText', {
                amount: formatMMK(pending.amount), months: monthsText(pending.months), plan: planName(pending.plan),
                date: formatDate(pending.createdAt, lang),
              })}
            </p>
            <IonButton expand="block" fill="outline" color="danger" disabled={busy} onClick={() => cancel(pending.id)}>
              {t('sub.cancel')}
            </IonButton>
          </div>
        ) : (
          <>
            <h2 className="section-title">{t('sub.choosePlan')}</h2>
            <div className="sub-plans" role="radiogroup" aria-label={t('sub.choosePlan')}>
              {plans.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={p.id === plan}
                  className={`sub-plan-card${p.id === plan ? ' selected' : ''}`} onClick={() => setPlan(p.id)}>
                  <span className="sub-plan-head">
                    <strong>{planName(p.id)}</strong>
                    {p.id === gym.plan && <span className="sub-current">{t('sub.current')}</span>}
                    <span className="spacer" />
                    {p.id === plan && <IonIcon icon={check} aria-hidden="true" />}
                  </span>
                  <span className="sub-price">{formatMMK(p.price)} <small>{t('sub.perMonth')}</small></span>
                  <span className="muted">{p.memberLimit == null ? t('sub.noLimit') : t('sub.upTo', { count: p.memberLimit })}</span>
                </button>
              ))}
            </div>

            <div className="card stack">
              <div>
                <p className="card-title">{t('sub.howLong')}</p>
                <div className="chips">
                  {MONTH_OPTIONS.map((n) => (
                    <ChipButton key={n} selected={n === months} onClick={() => setMonths(n)}>
                      {monthsText(n)}
                    </ChipButton>
                  ))}
                </div>
              </div>
              <div className="sub-total">
                <div>
                  <span className="muted">{t('sub.total')}</span>
                  <strong>{formatMMK(total)}</strong>
                </div>
                <div>
                  <span className="muted">{t('sub.newEnd')}</span>
                  <strong>{formatDate(addMonths(renewFrom(gym), months).toISOString(), lang)}</strong>
                </div>
              </div>
            </div>

            <h2 className="section-title">{t('sub.payTo')}</h2>
            {payTo.length === 0 ? (
              <div className="card stack">
                <p className="sub-status-text" style={{ marginTop: 0 }}>{t('sub.noPayTo')}</p>
                {support && <ContactButtons phone={support} />}
              </div>
            ) : (
              <IonList inset>
                {payTo.map((a) => (
                  <IonItem key={a.method}>
                    <IonLabel>
                      <h3>{t(`pay.${a.method}`)} · {a.accountName}</h3>
                      <p className="txn-no">{a.accountNo}</p>
                    </IonLabel>
                    <IonButton slot="end" fill="clear" aria-label={`${t('sub.copy')}: ${a.accountNo}`} onClick={() => void copyNo(a.accountNo)}>
                      <IonIcon slot="icon-only" icon={copy} />
                    </IonButton>
                  </IonItem>
                ))}
              </IonList>
            )}

            <div className="card stack">
              <div>
                <p className="card-title">{t('sub.method')}</p>
                <IonSegment value={method} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
                  {WALLETS.map((m) => (
                    <IonSegmentButton key={m} value={m}><IonLabel>{t(`pay.${m}`)}</IonLabel></IonSegmentButton>
                  ))}
                </IonSegment>
              </div>
              <ProofPicker photo={proof} onChange={setProof} hint={t('sub.proofHint')} />
              <IonInput
                label={t('proof.number')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="characters"
                maxlength={60} helperText={t('sub.numberHint')} value={number} onIonInput={(e) => setNumber(e.detail.value ?? '')}
              />
              <IonButton expand="block" disabled={busy} onClick={() => void send()}>
                {t('sub.send')} · {formatMMK(total)}
              </IonButton>
            </div>
          </>
        )}

        {!storeRules && history.length > 0 && (
          <>
            <h2 className="section-title">{t('sub.history')}</h2>
            <IonList inset>
              {history.map((p) => (
                <IonItem key={p.id}>
                  <IonLabel className="ion-text-wrap">
                    <h3>{planName(p.plan)} · {monthsText(p.months)}</h3>
                    <p>{formatDate(p.createdAt, lang)} · {t(`pay.${p.method}`)} · {formatMMK(p.amount)}</p>
                    {p.note && <p>{p.note}</p>}
                  </IonLabel>
                  <IonBadge slot="end" color={payColor[p.status]}>{t(`sub.pay.${p.status}`)}</IonBadge>
                </IonItem>
              ))}
            </IonList>
          </>
        )}
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}

function Header({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <IonHeader translucent>
      <IonToolbar>
        <IonButtons slot="start">
          <IonBackButton defaultHref="/owner/more" text={t('tabs.more')} />
        </IonButtons>
        <IonTitle>{title}</IonTitle>
      </IonToolbar>
    </IonHeader>
  );
}
