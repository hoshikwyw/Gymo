import {
  IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel,
  IonList, IonModal, IonNote, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonTitle, IonToggle, IonToolbar,
  useIonAlert,
} from '@ionic/react';
import ChipButton from '@gymo/components/ChipButton';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import ContactButtons from '@gymo/components/ContactButtons';
import { EmptyState, ErrorState, LoadingState } from '@gymo/components/Mascot';
import { Money, StatTile } from '@gymo/components/Tiles';
import { api } from '@gymo/data/api';
import LanguageToggle from '@gymo/components/LanguageToggle';
import { adminApi } from '../adminApi';
import { useAdminGyms, useAdminPayments } from '../queries';
import { usePayTo, useSubscriptionPlans, useSupportPhone } from '@gymo/data/queries';
import type { AdminGym, AdminPayment, PaymentMethod, PlanId } from '@gymo/data/types';
import { addDays, addMonths, formatDate, formatMMK, timeAgo } from '@gymo/lib/dates';
import { call, coin, hourglass, key, lock, receipt, people } from '@gymo/lib/icons';
import { toast, useAction } from '@gymo/lib/notify';
import { confirmedThisMonth, renewFrom, subStatusColor, subscriptionState } from '@gymo/lib/subscription';
import Overview from './Overview';
import Messages from './Messages';

type Tab = 'overview' | 'payments' | 'gyms' | 'messages' | 'accounts';
const WALLETS: PaymentMethod[] = ['kbzpay', 'wavepay', 'ayapay'];
const payColor: Record<AdminPayment['status'], string> = {
  pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'medium',
};

/** The Gymo team's console: confirm payments, look after gyms' plans, set the wallet accounts gyms pay to. */
export default function AdminConsole({ onLogout }: { onLogout: () => void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('overview');
  const [gymFilter, setGymFilter] = useState<GymFilter>('all');
  const [openGym, setOpenGym] = useState<string>();
  const gyms = useAdminGyms();
  const payments = useAdminPayments();
  const list = payments.data ?? [];
  const waiting = list.filter((p) => p.status === 'pending');
  const income = confirmedThisMonth(list);
  const late = (gyms.data ?? []).filter((g) => ['grace', 'locked'].includes(subscriptionState(g).status)).length;

  return (
    <IonPage>
      <IonHeader translucent className="admin-top">
        <IonToolbar>
          <IonTitle>{t('admin.title')}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onLogout}>{t('admin.login.logout')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <div className="stats">
          <StatTile icon={hourglass} tone="amber" value={waiting.length} label={t('admin.waiting')} />
          <StatTile icon={coin} tone="orange" value={<Money text={formatMMK(income)} />} label={t('admin.incomeMonth')} />
          <StatTile icon={people} tone="blue" value={gyms.data?.length ?? '–'} label={t('admin.gyms')} />
          <StatTile icon={lock} tone="red" value={late} label={t('admin.late')} />
        </div>
        <div className="pad">
          <IonSegment className="admin-tabs" value={tab} onIonChange={(e) => setTab(e.detail.value as Tab)}>
            <IonSegmentButton value="overview"><IonLabel>{t('admin.tabOverview')}</IonLabel></IonSegmentButton>
            <IonSegmentButton value="payments"><IonLabel>{t('admin.tabPayments')}</IonLabel></IonSegmentButton>
            <IonSegmentButton value="gyms"><IonLabel>{t('admin.tabGyms')}</IonLabel></IonSegmentButton>
            <IonSegmentButton value="messages"><IonLabel>{t('admin.tabMessages')}</IonLabel></IonSegmentButton>
            <IonSegmentButton value="accounts"><IonLabel>{t('admin.tabAccounts')}</IonLabel></IonSegmentButton>
          </IonSegment>
        </div>
        {tab === 'overview' && (
          <Loaded query={gyms}>
            <Overview
              gyms={gyms.data ?? []}
              onOpenGym={setOpenGym}
              onShowGyms={(status) => { setGymFilter(status); setTab('gyms'); }}
            />
            <GymSheet
              gym={gyms.data?.find((g) => g.id === openGym)}
              payments={list.filter((p) => p.gymId === openGym)}
              onClose={() => setOpenGym(undefined)}
            />
          </Loaded>
        )}
        {tab === 'payments' && (
          <Loaded query={payments}>
            <PaymentsTab payments={list} gyms={gyms.data ?? []} />
          </Loaded>
        )}
        {tab === 'gyms' && (
          <Loaded query={gyms}>
            <GymsTab gyms={gyms.data ?? []} payments={list} filter={gymFilter} setFilter={setGymFilter} />
          </Loaded>
        )}
        {tab === 'messages' && (
          <Loaded query={gyms}>
            <Messages gyms={gyms.data ?? []} />
          </Loaded>
        )}
        {tab === 'accounts' && <AccountsTab />}
        <div className="pad admin-lang"><LanguageToggle /></div>
      </IonContent>
    </IonPage>
  );
}

function Loaded({ query, children }: { query: { isPending: boolean; isError: boolean; refetch: () => unknown }; children: ReactNode }) {
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  return <>{children}</>;
}

const useNames = () => {
  const { t } = useTranslation();
  return {
    plan: (id: PlanId) => t(`sub.plans.${id}`),
    months: (n: number) => (n === 1 ? t('members.month') : t('members.months', { count: n })),
  };
};

// ---------------------------------------------------------------- payments

function PaymentsTab({ payments, gyms }: { payments: AdminPayment[]; gyms: AdminGym[] }) {
  const { t } = useTranslation();
  const [show, setShow] = useState<'waiting' | 'all'>('waiting');
  const [openId, setOpenId] = useState<string>();
  const shown = show === 'waiting' ? payments.filter((p) => p.status === 'pending') : payments;
  const open = payments.find((p) => p.id === openId);

  return (
    <>
      <div className="pad chips admin-filter">
        {(['waiting', 'all'] as const).map((s) => (
          <ChipButton key={s} selected={s === show} onClick={() => setShow(s)}>
            {t(s === 'waiting' ? 'admin.showWaiting' : 'admin.showAll')}
          </ChipButton>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState pose="thumbs-up">{t(show === 'waiting' ? 'admin.noWaiting' : 'admin.noPayments')}</EmptyState>
      ) : (
        <PaymentRows payments={shown} onOpen={setOpenId} />
      )}
      <PaymentSheet payment={open} gym={gyms.find((g) => g.id === open?.gymId)} onClose={() => setOpenId(undefined)} />
    </>
  );
}

function PaymentRows({ payments, onOpen, showGym = true }: { payments: AdminPayment[]; onOpen: (id: string) => void; showGym?: boolean }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const names = useNames();
  return (
    <IonList inset>
      {payments.map((p) => (
        <IonItem key={p.id} button detail={false} onClick={() => onOpen(p.id)}>
          <IonLabel className="ion-text-wrap">
            <h3>{showGym ? p.gymName : `${names.plan(p.plan)} · ${names.months(p.months)}`}</h3>
            <p>
              {showGym && `${names.plan(p.plan)} · ${names.months(p.months)} · `}
              {t(`pay.${p.method}`)} · {formatDate(p.createdAt, lang)}
            </p>
            {p.sameNumber && p.status === 'pending' && <p className="admin-warn">{t('admin.sameNumber')}</p>}
          </IonLabel>
          <div slot="end" className="admin-amount">
            <strong>{formatMMK(p.amount)}</strong>
            <IonBadge color={payColor[p.status]}>{t(`sub.pay.${p.status}`)}</IonBadge>
          </div>
        </IonItem>
      ))}
    </IonList>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="admin-detail">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

function PaymentSheet({ payment, gym, onClose }: { payment?: AdminPayment; gym?: AdminGym; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const names = useNames();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  // Keep showing the payment while the sheet slides away.
  const [shown, setShown] = useState(payment);
  if (payment && payment !== shown) setShown(payment);
  const { data: url, isError } = useQuery({
    queryKey: ['proof', shown?.proof], queryFn: () => api.proofUrl(shown!.proof), enabled: !!payment,
  });
  const p = shown;
  const after = p && gym ? addMonths(renewFrom(gym), p.months).toISOString() : undefined;

  const approve = () => {
    if (!p) return;
    void presentAlert({
      header: t('admin.approve'),
      message: t('admin.approveAsk', {
        amount: formatMMK(p.amount), gym: p.gymName, plan: names.plan(p.plan), date: after ? formatDate(after, lang) : '–',
      }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('admin.approve'),
          handler: () => void run(() => adminApi.adminApprovePayment(p.id), { loading: 'toast.saving', success: 'admin.approved' })
            .then((done) => done && onClose()),
        },
      ],
    });
  };

  const reject = () => {
    if (!p) return;
    void presentAlert({
      header: t('admin.reject'),
      message: t('admin.rejectAsk', { gym: p.gymName }),
      inputs: [{ name: 'reason', type: 'textarea', placeholder: t('admin.reason'), attributes: { maxlength: 300, 'aria-label': t('admin.reason') } }],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('admin.reject'), role: 'destructive',
          handler: (v: { reason: string }) => {
            if (!v.reason.trim()) {
              toast.warning(t('errors.required'));
              return false;
            }
            void run(() => adminApi.adminRejectPayment(p.id, v.reason.trim()), { loading: 'toast.saving', success: 'admin.rejected' })
              .then((done) => done && onClose());
            return true;
          },
        },
      ],
    });
  };

  return (
    <IonModal isOpen={!!payment} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{p && formatMMK(p.amount)}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {p && (
          <div className="stack">
            {url ? (
              <a className="photo-preview proof-preview admin-proof" href={url} target="_blank" rel="noreferrer">
                <img src={url} alt={t('proof.screenshot')} />
              </a>
            ) : isError ? (
              <p className="muted">{t('admin.noScreenshot')}</p>
            ) : (
              <LoadingState />
            )}
            <div className="card admin-details">
              <Detail label={t('admin.gym')}>{p.gymName}</Detail>
              {p.ownerName && <Detail label={t('admin.owner')}>{p.ownerName} · {p.ownerPhone}</Detail>}
              <Detail label={t('admin.plan')}>{names.plan(p.plan)} · {names.months(p.months)}</Detail>
              <Detail label={t('sub.method')}>{t(`pay.${p.method}`)}</Detail>
              <Detail label={t('proof.number')}>{p.transactionNo ?? '–'}</Detail>
              <Detail label={t('admin.sent')}>{formatDate(p.createdAt, lang)}</Detail>
              {gym && <Detail label={t('admin.paidUntilNow')}>{formatDate(gym.paidUntil, lang)}</Detail>}
              {p.status === 'pending' && after && <Detail label={t('admin.paidUntilAfter')}>{formatDate(after, lang)}</Detail>}
              {p.status !== 'pending' && (
                <Detail label={t('sub.history')}>
                  <IonBadge color={payColor[p.status]}>{t(`sub.pay.${p.status}`)}</IonBadge>
                </Detail>
              )}
              {p.note && <Detail label={t('admin.reason')}>{p.note}</Detail>}
            </div>
            {p.sameNumber && <p className="admin-warn admin-warn-box">{t('admin.sameNumber')}</p>}
            {p.ownerPhone && <ContactButtons phone={p.ownerPhone} />}
            {p.status === 'pending' && (
              <div className="row">
                <IonButton expand="block" fill="outline" color="danger" style={{ flex: 1 }} disabled={busy} onClick={reject}>
                  {t('admin.reject')}
                </IonButton>
                <IonButton expand="block" style={{ flex: 1 }} disabled={busy} onClick={approve}>
                  {t('admin.approve')}
                </IonButton>
              </div>
            )}
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}

// ---------------------------------------------------------------- gyms

type GymFilter = 'all' | 'trial' | 'active' | 'grace' | 'locked';

function GymsTab({ gyms, payments, filter, setFilter }: {
  gyms: AdminGym[]; payments: AdminPayment[]; filter: GymFilter; setFilter: (f: GymFilter) => void;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  const names = useNames();
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string>();
  const words = search.trim().toLowerCase();
  const digits = words.replace(/\D/g, '');
  const shown = gyms.filter((g) => {
    if (filter !== 'all' && subscriptionState(g).status !== filter) return false;
    if (!words) return true;
    return [g.name, g.ownerName ?? ''].some((x) => x.toLowerCase().includes(words))
      || (digits.length >= 3 && [g.phone, g.ownerPhone ?? ''].some((x) => x.replace(/\D/g, '').includes(digits)));
  });

  return (
    <>
      <IonSearchbar value={search} placeholder={t('admin.search')} onIonInput={(e) => setSearch(e.detail.value ?? '')} />
      <div className="pad chips admin-filter">
        {(['all', 'trial', 'active', 'grace', 'locked'] as const).map((f) => (
          <ChipButton key={f} selected={f === filter} onClick={() => setFilter(f)}>
            {f === 'all' ? t('admin.all') : t(`sub.status.${f}`)}
          </ChipButton>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState pose="search">{t('admin.noGyms')}</EmptyState>
      ) : (
        <IonList inset>
          {shown.map((g) => {
            const state = subscriptionState(g);
            return (
              <IonItem key={g.id} button detail={false} onClick={() => setOpenId(g.id)}>
                <IonLabel className="ion-text-wrap">
                  <h3>{g.name}</h3>
                  <p>{g.ownerName ?? '–'}{g.ownerPhone ? ` · ${g.ownerPhone}` : ''}</p>
                  <p>{names.plan(g.plan)} · {t('admin.paidUntil')} {formatDate(g.paidUntil, lang)}</p>
                  <p>{t('admin.membersActive', { active: g.activeMembers, count: g.members })}</p>
                  {g.pending && <p className="admin-warn">{t('admin.pendingMark')}</p>}
                </IonLabel>
                <IonBadge slot="end" color={subStatusColor[state.status]}>{t(`sub.status.${state.status}`)}</IonBadge>
              </IonItem>
            );
          })}
        </IonList>
      )}
      <GymSheet gym={gyms.find((g) => g.id === openId)} payments={payments.filter((p) => p.gymId === openId)} onClose={() => setOpenId(undefined)} />
    </>
  );
}

const dateInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function GymSheet({ gym, payments, onClose }: { gym?: AdminGym; payments: AdminPayment[]; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const names = useNames();
  const { data: plans = [] } = useSubscriptionPlans();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [shown, setShown] = useState(gym);
  const [form, setForm] = useState<{ plan: PlanId; date: string; onTrial: boolean }>();
  const [openPay, setOpenPay] = useState<string>();
  // A new gym opens with its own values.
  if (gym && gym !== shown) {
    setShown(gym);
    if (gym.id !== shown?.id || !form) setForm({ plan: gym.plan, date: dateInput(gym.paidUntil), onTrial: gym.onTrial });
  }
  const g = shown;
  const state = g && subscriptionState(g);
  const bump = (to: (d: Date) => Date) =>
    form && setForm({ ...form, date: dateInput(to(new Date(Math.max(new Date(`${form.date}T12:00:00`).getTime(), Date.now()))).toISOString()) });

  const [presentCode] = useIonAlert();
  const resetOwner = () => {
    if (!g) return;
    const who = { name: g.ownerName ?? '', phone: g.ownerPhone ?? '' };
    void presentAlert({
      header: t('admin.resetOwner'),
      message: t('admin.resetOwnerAsk', who),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('admin.resetOwner'),
          handler: () => void run(() => adminApi.adminResetOwnerPassword(g.id), { success: 'toast.passwordReset' }).then((code) => {
            if (code) {
              void presentCode({
                cssClass: 'code-alert',
                header: t('members.resetCodeTitle'),
                subHeader: `${code.slice(0, 4)} ${code.slice(4)}`,
                message: t('admin.ownerCodeHint', who),
                buttons: [{ text: t('common.done'), role: 'cancel' }],
              });
            }
          }),
        },
      ],
    });
  };

  const save = () => {
    if (!g || !form || !form.date) return;
    // The end of that day where the admin is.
    const paidUntil = new Date(`${form.date}T23:59:59`).toISOString();
    void presentAlert({
      header: t('admin.save'),
      message: t('admin.saveAsk', { gym: g.name, plan: names.plan(form.plan), date: formatDate(paidUntil, lang) }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.save'),
          handler: () => void run(() => adminApi.adminSetGymSubscription(g.id, { plan: form.plan, paidUntil, onTrial: form.onTrial }),
            { loading: 'toast.saving', success: 'admin.saved' }),
        },
      ],
    });
  };

  return (
    <IonModal isOpen={!!gym} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{g?.name}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {g && state && form && (
          <>
            <div className="card admin-details">
              <div className="row">
                <span className="sub-plan">{t('sub.planName', { plan: names.plan(g.plan) })}</span>
                <span className="spacer" />
                <IonBadge color={subStatusColor[state.status]}>{t(`sub.status.${state.status}`)}</IonBadge>
              </div>
              <Detail label={t('admin.owner')}>{g.ownerName ?? '–'}{g.ownerPhone ? ` · ${g.ownerPhone}` : ''}</Detail>
              <Detail label={t('admin.paidUntil')}>{formatDate(g.paidUntil, lang)}</Detail>
              <Detail label={t('members.title')}>{t('admin.membersActive', { active: g.activeMembers, count: g.members })}</Detail>
              <Detail label={t('admin.lastCheckIn')}>{g.lastCheckIn ? timeAgo(g.lastCheckIn) : t('admin.noVisits')}</Detail>
              {g.address && <Detail label={t('more.address')}>{g.address}</Detail>}
              <p className="muted admin-joined">{t('admin.created', { date: formatDate(g.createdAt, lang) })}</p>
              {g.ownerPhone && <ContactButtons phone={g.ownerPhone} />}
              {g.ownerPhone && (
                <IonButton fill="outline" color="medium" size="small" className="admin-reset" disabled={busy} onClick={resetOwner}>
                  <IonIcon slot="start" icon={key} aria-hidden="true" />
                  {t('admin.resetOwner')}
                </IonButton>
              )}
            </div>

            <h2 className="section-title">{t('admin.subscription')}</h2>
            <div className="card stack">
              <div>
                <p className="card-title">{t('admin.plan')}</p>
                <IonSegment value={form.plan} onIonChange={(e) => setForm({ ...form, plan: e.detail.value as PlanId })}>
                  {plans.map((p) => (
                    <IonSegmentButton key={p.id} value={p.id}><IonLabel>{names.plan(p.id)}</IonLabel></IonSegmentButton>
                  ))}
                </IonSegment>
              </div>
              <IonInput label={t('admin.paidUntil')} labelPlacement="stacked" fill="outline" type="date" value={form.date}
                onIonInput={(e) => setForm({ ...form, date: String(e.detail.value ?? '') })} />
              <div className="chips">
                <ChipButton onClick={() => bump((d) => addDays(d, 7))}>{t('admin.addWeek')}</ChipButton>
                <ChipButton onClick={() => bump((d) => addMonths(d, 1))}>{t('admin.addMonth')}</ChipButton>
              </div>
              <IonToggle checked={form.onTrial} onIonChange={(e) => setForm({ ...form, onTrial: e.detail.checked })}>
                <span className="admin-toggle">{t('admin.onTrial')}</span>
                <IonNote className="admin-toggle-hint">{t('admin.onTrialHint')}</IonNote>
              </IonToggle>
              <IonButton expand="block" disabled={busy || !form.date} onClick={save}>{t('admin.save')}</IonButton>
            </div>

            {payments.length > 0 && (
              <>
                <h2 className="section-title">{t('admin.payments')}</h2>
                <PaymentRows payments={payments} onOpen={setOpenPay} showGym={false} />
              </>
            )}
            <div style={{ height: 24 }} />
            <PaymentSheet payment={payments.find((p) => p.id === openPay)} gym={g} onClose={() => setOpenPay(undefined)} />
          </>
        )}
      </IonContent>
    </IonModal>
  );
}

// ---------------------------------------------------------------- accounts

function AccountsTab() {
  const { t } = useTranslation();
  const { data: accounts = [], isPending, isError, refetch } = usePayTo();
  const { data: support } = useSupportPhone();

  const editSupport = () =>
    presentAlert({
      header: t('admin.supportPhone'),
      message: t('admin.supportHint'),
      inputs: [{ name: 'phone', type: 'tel', value: support ?? '', placeholder: '09 xxx xxx xxx', attributes: { maxlength: 30, 'aria-label': t('admin.supportPhone') } }],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.save'),
          handler: (v: { phone: string }) => {
            if (v.phone.trim() && v.phone.trim().length < 6) {
              toast.warning(t('errors.invalidInput'));
              return false;
            }
            void run(() => adminApi.adminSetSupportPhone(v.phone), { loading: 'toast.saving', success: 'admin.supportSaved' });
            return true;
          },
        },
      ],
    });
  const { run } = useAction();
  const [presentAlert] = useIonAlert();

  const edit = (method: PaymentMethod) => {
    const now = accounts.find((a) => a.method === method);
    void presentAlert({
      header: t(`pay.${method}`),
      inputs: [
        { name: 'name', type: 'text', value: now?.accountName ?? 'Gymo', placeholder: t('admin.accountName'), attributes: { maxlength: 80, 'aria-label': t('admin.accountName') } },
        { name: 'no', type: 'tel', value: now?.accountNo ?? '', placeholder: t('admin.accountNo'), attributes: { maxlength: 40, 'aria-label': t('admin.accountNo') } },
      ],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.save'),
          handler: (v: { name: string; no: string }) => {
            if (!v.name.trim() || v.no.trim().length < 4) {
              toast.warning(t('errors.required'));
              return false;
            }
            void run(() => adminApi.adminSetPayTo({ method, accountName: v.name, accountNo: v.no }), { loading: 'toast.saving', success: 'admin.accountSaved' });
            return true;
          },
        },
      ],
    });
  };

  const remove = (method: PaymentMethod) =>
    presentAlert({
      header: t('admin.removeAccount'),
      message: t('admin.removeAsk', { wallet: t(`pay.${method}`) }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('admin.removeAccount'), role: 'destructive', handler: () => void run(() => adminApi.adminRemovePayTo(method), { success: 'admin.accountRemoved' }) },
      ],
    });

  if (isPending) return <LoadingState />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  return (
    <>
      <IonList inset className="admin-support">
        <IonItem button detail onClick={() => void editSupport()}>
          <IonIcon slot="start" icon={call} aria-hidden="true" />
          <IonLabel>
            <h3>{t('admin.supportPhone')}</h3>
            <p className={support ? 'txn-no' : undefined}>{support ?? t('admin.notSet')}</p>
          </IonLabel>
        </IonItem>
      </IonList>
      <p className="muted pad admin-hint">{t('admin.accountsHint')}</p>
      <IonList inset>
        {WALLETS.map((m) => {
          const a = accounts.find((x) => x.method === m);
          return (
            <IonItem key={m} button detail onClick={() => edit(m)}>
              <IonIcon slot="start" icon={receipt} aria-hidden="true" />
              <IonLabel>
                <h3>{t(`pay.${m}`)}</h3>
                <p className={a ? 'txn-no' : undefined}>{a ? `${a.accountName} · ${a.accountNo}` : t('admin.notSet')}</p>
              </IonLabel>
              {a && (
                <IonButton slot="end" fill="clear" color="danger" onClick={(e) => { e.stopPropagation(); void remove(m); }}>
                  {t('admin.removeAccount')}
                </IonButton>
              )}
            </IonItem>
          );
        })}
      </IonList>
    </>
  );
}
