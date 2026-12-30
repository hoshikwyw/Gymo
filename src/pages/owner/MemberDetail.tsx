import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel,
  IonList, IonModal, IonPage, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonTitle,
  IonToolbar, useIonAlert, useIonRouter,
} from '@ionic/react';
import ChipButton from '../../components/ChipButton';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import ContactButtons from '../../components/ContactButtons';
import LiftList from '../../components/LiftList';
import { PaymentList, ProofPicker, useRepeatCheck } from '../../components/PaymentProof';
import { PauseControls } from '../../components/MembershipPause';
import ReminderModal from '../../components/ReminderModal';
import StatusBadge from '../../components/StatusBadge';
import { IconTile } from '../../components/Tiles';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { api } from '../../data/api';
import ClassRecord from '../../components/ClassRecord';
import { PtFrontDesk } from '../../components/PersonalTraining';
import { ReferralDesk } from '../../components/Referrals';
import { OwedDeskCard } from '../../components/Owed';
import { BirthdayRow } from '../../components/Celebrations';
import { MemberLockerRow } from '../../components/Lockers';
import { MemberFamilyCard } from '../../components/Families';
import { TypePicker } from '../../components/MembershipTypes';
import { latestTypeId, pricesOf, typeToOffer, useTypeName } from '../../lib/membershipTypes';
import { useCheckIns, useDiscounts, useGym, useGymUsers, useMember, useMemberWorkoutLogs, useMembershipTypes, usePayments, usePlans, useReminders } from '../../data/queries';
import { lastReminder, offerRuns, offerWords, reminderLine } from '../../lib/reminder';
import { discountOff, offWords as discountWords, runningDiscounts } from '../../lib/discounts';
import type { Lang } from '../../i18n';
import type { Payment, PaymentMethod, User } from '../../data/types';
import { addDays, addMonths, formatDate, formatMMK, membershipStatus, membershipText, todayKey } from '../../lib/dates';
import { toast, useAction } from '../../lib/notify';
import { actionText, useDeskAction, useOnline, useWaitingFor } from '../../lib/outbox';
import DeskSyncBanner from '../../components/DeskSyncBanner';
import i18n from '../../i18n';
import { useIsOwner } from '../../store/session';
import { AvatarButton } from '../../components/AvatarPicker';
import { useBranchView } from '../../lib/branches';
import { bell, checkCircle, clock, flag, key, personAdd, phone, trash, turnstile, unlink } from '../../lib/icons';

const METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'ayapay'];

export default function MemberDetail() {
  const { t, i18n: { language: lang } } = useTranslation();
  const { id } = useParams();
  const router = useIonRouter();
  const isOwner = useIsOwner();
  const [presentAlert] = useIonAlert();
  const { data: workoutLogs = [] } = useMemberWorkoutLogs(id);
  // Its own hook: one hook shows one alert at a time, and the confirm alert is still closing when the code arrives.
  const [presentCode] = useIonAlert();
  const { data: member, isPending, error, refetch } = useMember(id);
  const typeName = useTypeName();
  const { data: plans = [] } = usePlans();
  const { data: payments = [] } = usePayments(id);
  const { data: checkIns = [] } = useCheckIns();
  const { data: reminders = [] } = useReminders();
  const { data: people = [] } = useGymUsers();
  const [reminding, setReminding] = useState(false);
  const last = id ? lastReminder(reminders, id) : undefined;
  const { run, busy } = useAction();
  const view = useBranchView();
  const status = membershipStatus(member?.membershipEnd, member?.pausedUntil);
  const canTrain = status === 'active' || status === 'expiring';
  const waiting = useWaitingFor(id);
  const checkInWaiting = waiting.some((i) => i.action.kind === 'checkIn');
  const checkedInToday = checkIns.some((c) => c.memberId === id && todayKey(new Date(c.at)) === todayKey());
  const desk = useDeskAction();

  const checkIn = () =>
    desk.send({ kind: 'checkIn', memberId: id!, branchId: view.at }, { loading: 'toast.working', success: 'toast.memberCheckedIn' });
  const [renewing, setRenewing] = useState(false);

  const confirmRemove = () =>
    presentAlert({
      header: t('members.remove'),
      message: t('common.confirmDelete'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          handler: () => {
            void run(() => api.removeMember(id!), { success: 'toast.memberRemoved' }).then((ok) => {
              if (ok === undefined) return;
              // Go back the way the owner came (dashboard or list); fall back to the list on a deep link.
              if (router.canGoBack()) router.goBack();
              else router.push('/owner/members', 'back', 'replace');
            });
          },
        },
      ],
    });

  const confirmUnlink = () =>
    presentAlert({
      header: t('members.unlinkApp'),
      message: t('members.unlinkConfirm'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('members.unlinkApp'),
          role: 'destructive',
          handler: () => void run(() => api.unlinkApp(id!), { success: 'toast.appUnlinked' }),
        },
      ],
    });

  const showCode = (code: string, name: string) =>
    presentCode({
      cssClass: 'code-alert',
      header: t('members.resetCodeTitle'),
      subHeader: `${code.slice(0, 4)} ${code.slice(4)}`,
      message: t('members.resetCodeHint', { name }),
      buttons: [{ text: t('common.done'), role: 'cancel' }],
    });

  const confirmReset = () =>
    presentAlert({
      header: t('members.resetPassword'),
      message: t('members.resetConfirm', { name: member?.name }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('members.resetPassword'),
          handler: () => {
            const name = member?.name ?? '';
            void run(() => api.resetMemberPassword(id!), { success: 'toast.passwordReset' }).then((code) => {
              if (code) void showCode(code, name);
            });
          },
        },
      ],
    });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/members" text="" />
          </IonButtons>
          <IonTitle>{member?.name ?? ''}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        {isPending && <LoadingState />}
        {!member && error && (error.message === 'errors.notFound'
          ? <EmptyState pose="search">{t('members.notFound')}</EmptyState>
          : <ErrorState onRetry={() => void refetch()} />)}
        {member && (
          <>
            {/* Like a card in iOS Contacts: avatar, name, details, then Call and Viber. */}
            <div className="profile-head">
              <AvatarButton person={member} self={false} />
              <h2>{member.name}</h2>
              <p className="muted">
                {member.phone}
                <br />
                <small>{t('members.joined', { date: formatDate(member.createdAt, lang) })}</small>
              </p>
              <ContactButtons phone={member.phone} />
            </div>

            <DeskSyncBanner />
            {waiting.length > 0 && (
              <div className="card desk-waiting">
                <p className="card-title">{t('offline.waitingHere')}</p>
                {waiting.map((i) => (
                  <div key={i.id} className="row">
                    <IonIcon icon={clock} aria-hidden="true" />
                    <span>{actionText(i)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="card">
              <div className="row">
                <p className="card-title" style={{ margin: 0 }}>{t('members.membership')}</p>
                {typeName(latestTypeId(payments)) && <span className="type-tag">{typeName(latestTypeId(payments))}</span>}
                <span className="spacer" />
                <StatusBadge end={member.membershipEnd} pausedUntil={member.pausedUntil} />
              </div>
              <div className="big-number member-days">{membershipText(t, member.membershipEnd)}</div>
              {member.membershipEnd && (
                <div className="muted">{t('members.endsOn', { date: formatDate(member.membershipEnd, lang) })}</div>
              )}
              <div className="action-stack">
                <IonButton expand="block" onClick={() => setRenewing(true)}>
                  {t('members.renew')}
                </IonButton>
                {canTrain && checkedInToday && (
                  <div className="row checkin-status">
                    <IonIcon icon={checkCircle} color="success" aria-hidden="true" />
                    <span className="muted">{t('today.checkedIn')}</span>
                  </div>
                )}
                {canTrain && !checkedInToday && checkInWaiting && (
                  <div className="row checkin-status">
                    <IonIcon icon={clock} aria-hidden="true" />
                    <span className="muted">{t('offline.checkInWaiting')}</span>
                  </div>
                )}
                {canTrain && !checkedInToday && !checkInWaiting && (
                  <IonButton expand="block" fill="outline" disabled={busy || desk.busy} onClick={checkIn}>
                    <IonIcon slot="start" icon={turnstile} />
                    {t('members.checkInNow')}
                  </IonButton>
                )}
                {(status === 'expiring' || status === 'expired') && (
                  <>
                    <IonButton expand="block" fill="outline" onClick={() => setReminding(true)}>
                      <IonIcon slot="start" icon={bell} />
                      {t('reminder.open')}
                    </IonButton>
                    {last && (
                      <div className="row reminder-last">
                        <IonIcon icon={clock} aria-hidden="true" />
                        <span>{reminderLine(last, people)}</span>
                      </div>
                    )}
                  </>
                )}
                <PauseControls member={member} />
              </div>
            </div>

            <OwedDeskCard member={member} payments={payments} />
            <MemberFamilyCard member={member} />
            <BirthdayRow member={member} />
            <MemberLockerRow member={member} />

            {view.multi && (
              <IonList inset>
                <IonItem>
                  <IonSelect
                    interface="action-sheet"
                    label={t('branch.home')}
                    value={member.branchId ?? ''}
                    disabled={busy}
                    cancelText={t('common.cancel')}
                    onIonChange={(e) => {
                      const branchId = e.detail.value as string;
                      if (!branchId || branchId === member.branchId) return;
                      void run(() => api.setHomeBranch(member.id, branchId), { loading: 'toast.saving', success: 'toast.saved' });
                    }}
                  >
                    {view.branches.map((b) => (
                      <IonSelectOption key={b.id} value={b.id}>{b.name}</IonSelectOption>
                    ))}
                  </IonSelect>
                </IonItem>
              </IonList>
            )}

            <div className="card">
              <p className="card-title">{t('members.plan')}</p>
              <IonSelect
                interface="action-sheet"
                label={t('members.assignPlan')}
                value={member.planId ?? ''}
                disabled={busy}
                cancelText={t('common.cancel')}
                onIonChange={(e) => {
                  const planId = (e.detail.value as string) || null;
                  if (planId === (member.planId ?? null)) return;
                  void run(() => api.assignPlan(member.id, planId), { loading: 'toast.saving', success: 'toast.planAssigned' });
                }}
              >
                <IonSelectOption value="">{t('members.noPlan')}</IonSelectOption>
                {plans.map((p) => (
                  <IonSelectOption key={p.id} value={p.id}>{p.name}</IonSelectOption>
                ))}
              </IonSelect>
              {member.goal && (
                <>
                  <p className="card-title" style={{ marginTop: 16 }}>{t('members.goal')}</p>
                  <div><IonIcon className="inline-icon" icon={flag} color="primary" aria-hidden="true" />{member.goal}</div>
                </>
              )}
            </div>

            <PtFrontDesk member={member} />
            <ReferralDesk member={member} />

            <ClassRecord memberId={member.id} />

            <h2 className="section-title">{t('lifts.ownerTitle')}</h2>
            <LiftList logs={workoutLogs} emptyText={t('lifts.ownerEmpty')} limit={3} />

            <h2 className="section-title">{t('members.payments')}</h2>
            {payments.length === 0 ? (
              <div className="empty">{t('members.noPayments')}</div>
            ) : (
              <PaymentList payments={payments} editable />
            )}

            {/* Only the server backend has app accounts; the offline demo leaves this undefined. */}
            {member.appLinked !== undefined && (
              <>
                <h2 className="section-title">{t('members.appTitle')}</h2>
                <IonList inset>
                  <IonItem className="app-status">
                    <IconTile slot="start" icon={member.appLinked ? phone : personAdd} tone={member.appLinked ? 'green' : 'gray'} />
                    <IonLabel className="ion-text-wrap">{t(member.appLinked ? 'members.appLinked' : 'members.appNotLinked')}</IonLabel>
                  </IonItem>
                  {member.appLinked && (
                    <IonItem button detail={false} disabled={busy} onClick={confirmReset}>
                      <IconTile slot="start" icon={key} tone="orange" />
                      <IonLabel>{t('members.resetPassword')}</IonLabel>
                    </IonItem>
                  )}
                  {member.appLinked && isOwner && (
                    <IonItem button detail={false} disabled={busy} onClick={confirmUnlink} className="danger-row">
                      <IconTile slot="start" icon={unlink} tone="red" />
                      <IonLabel>{t('members.unlinkApp')}</IonLabel>
                    </IonItem>
                  )}
                </IonList>
              </>
            )}

            {isOwner ? (
              <div className="pad" style={{ margin: '24px 0 40px' }}>
                <IonButton expand="block" fill="outline" color="danger" disabled={busy} onClick={confirmRemove}>
                  <IonIcon slot="start" icon={trash} />
                  {t('members.remove')}
                </IonButton>
              </div>
            ) : (
              <div style={{ height: 40 }} />
            )}

            <RenewModal member={member} payments={payments} isOpen={renewing} onClose={() => setRenewing(false)} />
            <ReminderModal member={reminding ? member : null} onClose={() => setReminding(false)} />
          </>
        )}
      </IonContent>
    </IonPage>
  );
}

function RenewModal({ member, payments, isOpen, onClose }: { member: User; payments: Payment[]; isOpen: boolean; onClose: () => void }) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: gym } = useGym();
  const { data: types = [] } = useMembershipTypes();
  // undefined until the desk picks one: then the member's own type is offered.
  const [type, setType] = useState<string | null>();
  const typeId = typeToOffer(type, payments, types);
  const { send, busy } = useDeskAction();
  const online = useOnline();
  const { at } = useBranchView();
  const pricing = pricesOf(gym, types, typeId);
  const [pickedMonths, setMonths] = useState(1);
  // A type may not sell the months picked before: then its first price.
  const months = pricing.some((p) => p.months === pickedMonths) ? pickedMonths : pricing[0]?.months ?? pickedMonths;
  const [amount, setAmount] = useState<number | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [proof, setProof] = useState<string>();
  const [number, setNumber] = useState('');
  const { check, checking } = useRepeatCheck();

  // The comeback offer: for a membership that has ended, while the offer runs.
  const offer = gym && offerRuns(gym.comeback) && membershipStatus(member.membershipEnd, member.pausedUntil) === 'expired' ? gym.comeback : null;
  const [useOffer, setUseOffer] = useState(false);
  const applied = !!offer && useOffer;
  // A running discount the desk picked: one offer at a time, so not with the comeback offer.
  const { data: allDiscounts = [] } = useDiscounts();
  const discounts = runningDiscounts(allDiscounts);
  const [discountId, setDiscountId] = useState<string | null>(null);
  const discount = !applied ? discounts.find((d) => d.id === discountId) : undefined;
  const priceFor = (m: number) => pricing.find((p) => p.months === m)?.price ?? 0;
  const takenOff = discount ? Math.min(discountOff(discount, priceFor(months)), priceFor(months) - 1) : 0;
  const offerPrice = (base: number) => discount ? base - takenOff : !applied || offer.kind === 'days' ? base
    : offer.kind === 'percent' ? Math.round((base * (100 - offer.value)) / 100) : Math.max(0, base - offer.value);
  const shownAmount = amount ?? offerPrice(priceFor(months));
  // Paying in parts: part of the price now, the rest owed.
  const [parts, setParts] = useState(false);
  const [paidNow, setPaidNow] = useState<number | null>(null);
  const inParts = parts && !!gym?.allowOwing;
  const owe = inParts ? shownAmount - (paidNow ?? 0) : 0;
  const partsWrong = inParts && (!paidNow || paidNow < 1 || paidNow >= shownAmount);

  // Same rule as the API: extend from the current end date if it is still in the future.
  const current = member.membershipEnd ? new Date(member.membershipEnd) : new Date(0);
  const newEnd = addDays(addMonths(current > new Date() ? current : new Date(), months), applied && offer.kind === 'days' ? offer.value : 0);

  // A screenshot and its number belong to this payment only: never carry them over to the next one.
  const forget = () => { setProof(undefined); setNumber(''); };

  const save = async () => {
    if (partsWrong) return void toast.warning(t('owed.paidNowWrong'));
    const wallet = method !== 'cash';
    // Offline the number can't be checked against earlier payments; the server still refuses a repeat.
    const answer = wallet && navigator.onLine ? await check(member.gymId, method, number) : 'new';
    if (!answer) return;
    const ok = await send<User>({
      kind: 'renew', memberId: member.id, months, amount: inParts ? paidNow! : shownAmount, method, typeId,
      ...(applied ? { comeback: true } : {}), ...(inParts ? { owed: owe } : {}),
      ...(discount && takenOff > 0 ? { discountId: discount.id, discountOff: takenOff } : {}),
      transactionNo: wallet ? number : undefined, allowRepeat: answer === 'repeat', branchId: at,
      ...(wallet && navigator.onLine && proof ? { proof } : {}),
    }, {
      loading: 'toast.saving',
      success: (m) => i18n.t('toast.renewed', { date: formatDate(m.membershipEnd!, lang) }),
    });
    if (ok) {
      setAmount(null);
      setType(undefined);
      setUseOffer(false);
      setDiscountId(null);
      setParts(false);
      setPaidNow(null);
      forget();
      onClose();
    }
  };

  return (
    <IonModal
      isOpen={isOpen} expandToScroll={false} initialBreakpoint={0.75}  breakpoints={[0, 0.75, 1]}
      onDidDismiss={() => { forget(); onClose(); }}
    >
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{t('common.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('members.renew')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy || checking || shownAmount <= 0 || partsWrong} onClick={save}>{t('common.save')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="stack">
          <TypePicker value={typeId} onChange={(id) => { setType(id); setAmount(null); }} />
          <div className="chips">
            {pricing.map((p) => (
              <ChipButton
                key={p.months}
                selected={p.months === months}
                onClick={() => {
                  setMonths(p.months);
                  setAmount(null);
                }}
              >
                {p.months === 1 ? t('members.month') : t('members.months', { count: p.months })} · {formatMMK(p.price)}
              </ChipButton>
            ))}
          </div>

          {offer && (
            <div className="comeback-chip">
              <ChipButton selected={useOffer} onClick={() => { setUseOffer(!useOffer); setDiscountId(null); setAmount(null); }}>
                {t('winback.apply', { offer: offerWords(offer, lang as Lang) })}
              </ChipButton>
            </div>
          )}

          {discounts.length > 0 && (
            <div>
              <div className="field-label">{t('discounts.pick')}</div>
              <div className="chips" role="radiogroup" aria-label={t('discounts.pick')} data-testid="renew-discounts">
                <ChipButton selected={!discount} onClick={() => { setDiscountId(null); setAmount(null); }}>{t('discounts.none_short')}</ChipButton>
                {discounts.map((d) => (
                  <ChipButton key={d.id} selected={discount?.id === d.id} onClick={() => { setDiscountId(d.id); setUseOffer(false); setAmount(null); }}>
                    {d.name} · {discountWords(d, t)}
                  </ChipButton>
                ))}
              </div>
            </div>
          )}

          <IonInput
            label={t(inParts ? 'owed.price' : 'members.amount')}
            labelPlacement="stacked"
            fill="outline"
            type="number"
            inputmode="numeric"
            value={shownAmount}
            onIonInput={(e) => setAmount(Number(e.detail.value) || 0)}
          />

          {gym?.allowOwing && (
            <div className="owe-toggle">
              <ChipButton selected={parts} onClick={() => { setParts(!parts); setPaidNow(null); }}>{t('owed.payInParts')}</ChipButton>
            </div>
          )}
          {inParts && (
            <>
              <IonInput
                className="owe-paid-now" label={t('owed.paidNow')} labelPlacement="stacked" fill="outline" type="number" inputmode="numeric"
                value={paidNow ?? ''} helperText={t('owed.paidNowHint')}
                onIonInput={(e) => setPaidNow(e.detail.value ? Number(e.detail.value) || 0 : null)}
              />
              {!partsWrong && <p className="owe-left">{t('owed.stillOwes', { amount: formatMMK(owe) })}</p>}
            </>
          )}

          <div>
            <p className="card-title">{t('members.method')}</p>
            <IonSegment value={method} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
              {METHODS.map((m) => (
                <IonSegmentButton key={m} value={m}>
                  <IonLabel>{t(`pay.${m}`)}</IonLabel>
                </IonSegmentButton>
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

          <div className="card">
            <div className="muted">{t('members.newEnd')}</div>
            <div style={{ fontSize: 'var(--fs-h2)', fontWeight: 700 }}>{formatDate(newEnd.toISOString(), lang)}</div>
          </div>
        </div>
      </IonContent>
    </IonModal>
  );
}
