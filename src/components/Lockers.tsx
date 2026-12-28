import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonSearchbar,
  IonSegment, IonSegmentButton, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useGym, useLockerRentals, useLockers, useMembers, usePayments } from '../data/queries';
import type { Locker, LockerRental, PaymentMethod, User } from '../data/types';
import i18n from '../i18n';
import { useBranchView } from '../lib/branches';
import { daysLeft, formatDay, formatMMK, todayKey } from '../lib/dates';
import { clear, locker as lockerIcon, search } from '../lib/icons';
import {
  LOCKER_MONTHS, lockerViews, memberLockers, nextDay, parseLockerNumbers, rentalUntil, type LockerView,
} from '../lib/lockers';
import { toast, useAction } from '../lib/notify';
import { useDeskAction, useOnline } from '../lib/outbox';
import { useIsOwner } from '../store/session';
import ChipButton from './ChipButton';
import { useRepeatCheck } from './PaymentProof';
import { IconTile, Money } from './Tiles';
import UserAvatar from './UserAvatar';

const METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'ayapay'];

/** What to rent: a locker, a member, or both. Without one, the form asks for it. */
export interface RentTarget { locker?: Locker; member?: User }

/** Renting a locker to a member, or extending the one they have. */
export function RentLockerModal({ target, onClose }: { target?: RentTarget; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={!!target} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.9} breakpoints={[0, 0.9, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{target?.locker ? t('lockers.rentTitle', { number: target.locker.number }) : t('lockers.rentTitleAny')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {target && <RentLockerForm key={`${target.locker?.id}-${target.member?.id}`} target={target} onDone={onClose} />}
      </IonContent>
    </IonModal>
  );
}

function RentLockerForm({ target, onDone }: { target: RentTarget; onDone: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: gym } = useGym();
  const { data: members = [] } = useMembers();
  const { data: lockers = [] } = useLockers();
  const { data: rentals = [] } = useLockerRentals();
  const view = useBranchView();
  const { send, busy } = useDeskAction();
  const { check, checking } = useRepeatCheck();
  const online = useOnline();
  const [member, setMember] = useState(target.member);
  const [lockerId, setLockerId] = useState(target.locker?.id);
  const [query, setQuery] = useState('');
  const [months, setMonths] = useState(1);
  const price = gym?.lockerPrice ?? 0;
  const [amount, setAmount] = useState<number | null>(price || null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [number, setNumber] = useState('');

  const today = todayKey();
  const views = lockerViews(lockers, rentals, today);
  const chosen = views.find((v) => v.locker.id === lockerId);
  // A locker the member already has is extended; one someone else has cannot be rented.
  const mine = chosen && member && chosen.memberId === member.id;
  const takenByOther = chosen && chosen.state !== 'free' && !mine;
  const from = mine && chosen.lastDay ? nextDay(chosen.lastDay) : today;
  const until = rentalUntil(from, months);
  const free = views.filter((v) => v.state === 'free' && view.inView(v.locker));

  const q = query.trim().toLowerCase();
  const matches = q
    ? members.filter((m) => m.name.toLowerCase().includes(q) || m.phone.replace(/\s/g, '').includes(q.replace(/\s/g, ''))).slice(0, 8)
    : [];

  const pickMonths = (n: number) => {
    setMonths(n);
    if (price) setAmount(price * n);
  };

  const save = async () => {
    if (!member || !chosen) return;
    if (amount == null || amount < 0) return void toast.warning(t('lockers.noPrice'));
    const wallet = method !== 'cash';
    const answer = wallet && navigator.onLine ? await check(member.gymId, method, number) : 'new';
    if (!answer) return;
    const no = chosen.locker.number;
    const ok = await send<LockerRental>({
      kind: 'rentLocker', memberId: member.id, lockerId: chosen.locker.id, number: no, months, amount, method,
      transactionNo: wallet ? number : undefined, allowRepeat: answer === 'repeat',
    }, {
      loading: 'toast.saving',
      success: (r) => i18n.t('lockers.rented', { number: no, date: formatDay(r.until, i18n.language) }),
    });
    if (ok) onDone();
  };

  return (
    <div className="stack rent-locker-form">
      <div>
        <p className="card-title">{t('lockers.pickMember')}</p>
        {member ? (
          <IonList inset className="flush">
            <IonItem>
              <UserAvatar slot="start" id={member.id} />
              <IonLabel><h3>{member.name}</h3><p>{member.phone}</p></IonLabel>
              {!target.member && <IonButton slot="end" fill="clear" onClick={() => setMember(undefined)}>{t('lockers.changeMember')}</IonButton>}
            </IonItem>
          </IonList>
        ) : (
          <>
            <IonSearchbar searchIcon={search} clearIcon={clear} placeholder={t('lockers.searchMember')} value={query}
              debounce={100} onIonInput={(e) => setQuery(String(e.detail.value ?? ''))} data-testid="locker-member-search" />
            {matches.length > 0 && (
              <IonList inset className="flush">
                {matches.map((m) => (
                  <IonItem key={m.id} button detail={false} onClick={() => { setMember(m); setQuery(''); }}>
                    <UserAvatar slot="start" id={m.id} />
                    <IonLabel><h3>{m.name}</h3><p>{m.phone}</p></IonLabel>
                  </IonItem>
                ))}
              </IonList>
            )}
          </>
        )}
      </div>

      {!target.locker && (
        <div>
          <p className="card-title">{t('lockers.pickLocker')}</p>
          {free.length === 0 ? <p className="muted">{t('lockers.noFree')}</p> : (
            <div className="chips">
              {free.map((v) => (
                <ChipButton key={v.locker.id} selected={v.locker.id === lockerId} onClick={() => setLockerId(v.locker.id)}>
                  {v.locker.number}
                </ChipButton>
              ))}
            </div>
          )}
        </div>
      )}

      {takenByOther && <p className="locker-warning" role="alert">{t('errors.lockerTaken')}</p>}

      <div>
        <p className="card-title">{t('lockers.months')}</p>
        <div className="chips">
          {LOCKER_MONTHS.map((n) => (
            <ChipButton key={n} selected={n === months} onClick={() => pickMonths(n)}>
              {t('members.months', { count: n })}{price ? ` · ${formatMMK(price * n)}` : ''}
            </ChipButton>
          ))}
        </div>
        {chosen && !takenByOther && (
          <p className="muted locker-dates">
            {mine && <>{t('lockers.extending')} · </>}
            {t('lockers.fromTo', { from: formatDay(from, lang), to: formatDay(until, lang) })}
          </p>
        )}
      </div>

      <IonInput
        label={t('lockers.amount')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
        value={amount ?? ''} onIonInput={(e) => setAmount(e.detail.value ? Number(e.detail.value) || 0 : null)}
        helperText={price ? undefined : t('lockers.noPriceHint')}
      />
      <div>
        <p className="card-title">{t('members.method')}</p>
        <IonSegment value={method} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
          {METHODS.map((m) => (
            <IonSegmentButton key={m} value={m}><IonLabel>{t(`pay.${m}`)}</IonLabel></IonSegmentButton>
          ))}
        </IonSegment>
      </div>
      {method !== 'cash' && (
        <IonInput
          label={t('proof.number')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="characters"
          maxlength={60} helperText={online ? t('proof.numberHint') : t('offline.noProof')} value={number}
          onIonInput={(e) => setNumber(e.detail.value ?? '')}
        />
      )}
      <IonButton expand="block" disabled={busy || checking || !member || !chosen || !!takenByOther || amount == null}
        onClick={() => void save()} data-testid="locker-rent-save">
        {t(mine ? 'lockers.extend' : 'lockers.rent')}{amount != null ? ` · ${formatMMK(amount)}` : ''}
      </IonButton>
    </div>
  );
}

/** A taken locker: who has it until when; extend, take back or open the member. Free: rent or (owner) remove. */
export function LockerSheet({ view, member, onClose, onRent }: {
  view?: LockerView; member?: User; onClose: () => void; onRent: (target: RentTarget) => void;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const isOwner = useIsOwner();
  const number = view?.locker.number ?? '';

  const takeBack = () => view?.rental && presentAlert({
    header: t('lockers.takeBackTitle', { number, name: member?.name ?? '' }),
    message: t('lockers.takeBackHint'),
    buttons: [
      { text: t('lockers.keep'), role: 'cancel' },
      {
        text: t('lockers.takeBackYes'), role: 'destructive',
        handler: () => void run(() => api.endLockerRental(view.rental!.id), { loading: 'toast.working', success: i18n.t('lockers.takenBack', { number }) })
          .then((r) => r && onClose()),
      },
    ],
  });

  const remove = () => view && presentAlert({
    header: t('lockers.removeTitle', { number }),
    buttons: [
      { text: t('lockers.keep'), role: 'cancel' },
      {
        text: t('lockers.removeYes'), role: 'destructive',
        handler: () => void run(() => api.removeLocker(view.locker.id), { loading: 'toast.working', success: i18n.t('lockers.removed', { number }) })
          .then((r) => r && onClose()),
      },
    ],
  });

  return (
    <IonModal isOpen={!!view} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.5} breakpoints={[0, 0.5, 0.8]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
          <IonTitle>{t('lockers.lockerNo', { number })}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {view && (view.state === 'free' ? (
          <div className="stack">
            <p className="locker-state free">{t('lockers.free')}</p>
            <IonButton expand="block" onClick={() => onRent({ locker: view.locker })}>{t('lockers.rent')}</IonButton>
            {isOwner && <IonButton expand="block" fill="outline" color="danger" disabled={busy} onClick={remove}>{t('lockers.remove')}</IonButton>}
          </div>
        ) : (
          <div className="stack">
            {member && (
              <IonList inset className="flush">
                <IonItem routerLink={`/owner/members/${member.id}`} detail onClick={onClose}>
                  <UserAvatar slot="start" id={member.id} />
                  <IonLabel><h3>{member.name}</h3><p>{member.phone}</p></IonLabel>
                </IonItem>
              </IonList>
            )}
            <p className={`locker-state ${view.state}`}>
              {t('lockers.until', { date: formatDay(view.lastDay!, lang) })} · {t('lockers.daysLeft', { count: daysLeft(`${view.lastDay}T12:00:00`) + 1 })}
            </p>
            {member && <IonButton expand="block" onClick={() => onRent({ locker: view.locker, member })}>{t('lockers.extend')}</IonButton>}
            <IonButton expand="block" fill="outline" disabled={busy} onClick={takeBack}>{t('lockers.takeBack')}</IonButton>
          </div>
        ))}
      </IonContent>
    </IonModal>
  );
}

/** The owner's locker setup: the monthly price and adding lockers by number. */
export function LockerSetupModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={0.75} breakpoints={[0, 0.75, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
          <IonTitle>{t('lockers.setup')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">{isOpen && <LockerSetupForm />}</IonContent>
    </IonModal>
  );
}

function LockerSetupForm() {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const view = useBranchView();
  const { run, busy } = useAction();
  const [price, setPrice] = useState<number | null>(gym?.lockerPrice ?? 0);
  const [numbers, setNumbers] = useState('');
  // With several branches, lockers go to the branch in view: one must be chosen at the top.
  const branch = view.multi ? view.current?.id : undefined;

  const savePrice = () => {
    if (!gym || price == null || !Number.isInteger(price) || price < 0) return void toast.warning(t('lockers.priceWrong'));
    void run(() => api.setLockerPrice(gym.id, price), { loading: 'toast.saving', success: 'lockers.priceSaved' });
  };
  const add = () => {
    const list = parseLockerNumbers(numbers);
    if (!gym || !list) return void toast.warning(t('lockers.addWrong'));
    void run(() => api.addLockers(gym.id, list, branch), {
      loading: 'toast.saving', success: (n) => i18n.t('lockers.added', { count: n }),
    }).then((n) => n && setNumbers(''));
  };

  return (
    <div className="stack locker-setup">
      <IonInput
        label={t('lockers.price')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
        helperText={t('lockers.priceHint')} value={price ?? ''} data-testid="locker-price"
        onIonInput={(e) => setPrice(e.detail.value ? Number(e.detail.value) : null)}
      />
      <IonButton expand="block" fill="outline" disabled={busy} onClick={savePrice}>{t('lockers.priceSave')}</IonButton>
      <IonInput
        label={t('lockers.addLabel')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="characters"
        helperText={view.multi && !branch ? t('lockers.addPickBranch') : view.multi ? t('lockers.addAt', { branch: view.current?.name }) : t('lockers.addHint')}
        value={numbers} data-testid="locker-numbers" onIonInput={(e) => setNumbers(e.detail.value ?? '')}
      />
      <IonButton expand="block" disabled={busy || !numbers.trim() || (view.multi && !branch)} onClick={add}>{t('lockers.add')}</IonButton>
    </div>
  );
}

/** On the member's page at the desk: their locker and its last day, or a button to rent one. */
export function MemberLockerRow({ member }: { member: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: lockers = [] } = useLockers();
  const { data: rentals = [] } = useLockerRentals();
  const [target, setTarget] = useState<RentTarget>();
  if (!lockers.some((l) => l.active)) return null;
  const mine = memberLockers(lockers, rentals, member.id);
  return (
    <>
      <IonList inset className="member-locker">
        {mine.length === 0 ? (
          <IonItem button detail onClick={() => setTarget({ member })}>
            <IconTile slot="start" icon={lockerIcon} tone="blue" />
            <IonLabel>{t('lockers.memberRow')}</IonLabel>
            <span slot="end" className="muted">{t('lockers.rentOne')}</span>
          </IonItem>
        ) : mine.map((m) => (
          <IonItem key={m.locker.id} button detail onClick={() => setTarget({ member, locker: m.locker })}>
            <IconTile slot="start" icon={lockerIcon} tone="blue" />
            <IonLabel className="ion-text-wrap">
              <h3>{t('lockers.lockerNo', { number: m.locker.number })}</h3>
              <p>{t('lockers.until', { date: formatDay(m.lastDay, lang) })}</p>
            </IonLabel>
            <span slot="end" className="muted">{t('lockers.extend')}</span>
          </IonItem>
        ))}
      </IonList>
      <RentLockerModal target={target} onClose={() => setTarget(undefined)} />
    </>
  );
}

/** On the member's Me tab: their locker and until when. */
export function MyLockerNote({ member }: { member: User }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: lockers = [] } = useLockers();
  const { data: rentals = [] } = useLockerRentals(member.id);
  const mine = memberLockers(lockers, rentals, member.id);
  if (mine.length === 0) return null;
  return (
    <div className="card my-locker" role="status">
      <IonIcon icon={lockerIcon} aria-hidden="true" />
      <div>
        {mine.map((m) => (
          <p key={m.locker.id}>{t('lockers.me', { number: m.locker.number, date: formatDay(m.lastDay, lang) })}</p>
        ))}
      </div>
    </div>
  );
}

/** The month's report: lockers in use now and the rent paid this month. */
export function LockerReportCard({ month, branch }: { month: string; branch: string | null }) {
  const { t } = useTranslation();
  const { data: lockers = [] } = useLockers();
  const { data: rentals = [] } = useLockerRentals();
  const { data: payments = [] } = usePayments();
  const here = lockers.filter((l) => l.active && (!branch || l.branchId === branch));
  if (here.length === 0) return null;
  const inUse = lockerViews(here, rentals).filter((v) => v.state !== 'free').length;
  const rent = payments.filter((p) => p.lockerMonths && (!branch || p.branchId === branch) && todayKey(new Date(p.paidAt)).startsWith(month));
  return (
    <>
      <h2 className="section-title">{t('lockers.reportTitle')}</h2>
      <div className="card locker-report">
        <div className="row">
          <strong>{t('lockers.reportRent')}</strong>
          <span className="spacer" />
          <Money text={formatMMK(rent.reduce((s, p) => s + p.amount, 0))} />
        </div>
        <p className="muted">{t('lockers.reportPayments', { count: rent.length })}</p>
        <p className="muted" style={{ margin: 0 }}>{t('lockers.reportInUse', { taken: inUse, total: here.length })}</p>
      </div>
    </>
  );
}
