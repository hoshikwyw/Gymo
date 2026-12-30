import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonRadio,
  IonRadioGroup, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useDiscounts, useGym, useGymPayTo, useMe, useMembershipTypes, usePayments, useRenewalRequests } from '../data/queries';
import { bestOpenDiscount, discountOff, offWords } from '../lib/discounts';
import type { PaymentMethod } from '../data/types';
import { formatMMK, monthsText, timeAgo } from '../lib/dates';
import { toast, useAction } from '../lib/notify';
import { cleanTransactionNo, isTransactionNo } from '../lib/transactionNo';
import { clock, copy, phone as walletIcon } from '../lib/icons';
import ChipButton from './ChipButton';
import { ProofPicker } from './PaymentProof';
import { TypePicker } from './MembershipTypes';
import { pricesOf, typeToOffer } from '../lib/membershipTypes';



/**
 * The member's way to renew without going to the counter: shows a renewal that waits for the front
 * desk, the reason the last one was turned down, or the button to send one. Hidden while the gym has
 * no wallet accounts.
 */
export default function RenewInApp({ card = false }: { card?: boolean }) {
  const { t } = useTranslation();
  const { data: accounts = [] } = useGymPayTo();
  const { data: requests = [] } = useRenewalRequests();
  const { data: me } = useMe();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const [open, setOpen] = useState(false);
  if (accounts.length === 0 || me?.role !== 'member') return null;

  const last = requests[0];
  const pending = last?.status === 'pending' ? last : undefined;
  const rejected = last?.status === 'rejected' ? last : undefined;

  const takeBack = () =>
    pending && presentAlert({
      header: t('renew.takeBack'),
      message: t('renew.takeBackAsk'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        { text: t('renew.takeBack'), role: 'destructive', handler: () => void run(() => api.cancelRenewal(pending.id), { success: 'renew.takenBack' }) },
      ],
    });

  return (
    <div className={`renew-app${card ? ' card' : ''}`}>
      {pending ? (
        <div className="renew-pending">
          <div className="row">
            <IonIcon icon={clock} color="warning" aria-hidden="true" />
            <strong>{t('renew.pendingTitle')}</strong>
          </div>
          <p className="muted">
            {t('renew.pending', {
              what: `${monthsText(pending.months)} · ${formatMMK(pending.amount)}`,
              method: t(`pay.${pending.method}`), when: timeAgo(pending.createdAt),
            })}
          </p>
          <IonButton size="small" fill="outline" color="medium" disabled={busy} onClick={takeBack}>{t('renew.takeBack')}</IonButton>
        </div>
      ) : (
        <>
          {rejected && (
            <p className="renew-rejected" role="status">
              <strong>{t('renew.rejectedTitle')}.</strong> {t('renew.rejected', { note: rejected.note ?? '' })}
            </p>
          )}
          <IonButton expand="block" onClick={() => setOpen(true)}>
            <IonIcon slot="start" icon={walletIcon} aria-hidden="true" />
            {t(rejected ? 'renew.sendAgain' : 'renew.open')}
          </IonButton>
          {!rejected && <p className="muted renew-hint">{t('renew.hint')}</p>}
        </>
      )}
      <RenewModal isOpen={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Pick the months, pay the gym's price to one of its wallets, then send the screenshot and number. */
function RenewModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  const { data: me } = useMe();
  const { data: accounts = [] } = useGymPayTo();
  const { run, busy } = useAction();
  const { data: types = [] } = useMembershipTypes();
  const { data: payments = [] } = usePayments(me?.id);
  // undefined until the member picks one: then their own type is offered.
  const [type, setType] = useState<string | null>();
  const typeId = typeToOffer(type, payments, types);
  const pricing = pricesOf(gym, types, typeId);
  const [months, setMonths] = useState<number>();
  const [method, setMethod] = useState<PaymentMethod>();
  const [proof, setProof] = useState<string>();
  const [number, setNumber] = useState('');
  const chosenMonths = months && pricing.some((p) => p.months === months) ? months : pricing[0]?.months;
  const chosenMethod = method ?? accounts[0]?.method;
  const price = pricing.find((p) => p.months === chosenMonths)?.price ?? 0;
  // A promo code the member checked, else the best discount that needs none (the server works it out the same way).
  const { data: discounts = [] } = useDiscounts();
  const [code, setCode] = useState('');
  const [coded, setCoded] = useState<{ name: string; code: string; kind: 'percent' | 'amount'; value: number }>();
  const discount = coded ?? bestOpenDiscount(discounts, price);
  const off = discount && price > 0 ? Math.min(discountOff(discount, price), price - 1) : 0;
  const toPay = price - off;

  const checkCode = async () => {
    const found = await run(() => api.checkDiscountCode(me?.gymId ?? '', code), { loading: 'toast.working', success: (d) => t('discounts.codeOk', { name: d.name, off: offWords(d, t) }) });
    if (found) setCoded(found);
  };
  const reset = () => { setType(undefined); setMonths(undefined); setMethod(undefined); setProof(undefined); setNumber(''); setCode(''); setCoded(undefined); };
  const copyNo = (no: string) => run(() => navigator.clipboard.writeText(no), { success: 'renew.copied' });

  const send = async () => {
    if (!me || !chosenMonths || !chosenMethod) return;
    if (!proof) return void toast.warning(t('errors.proofRequired'));
    if (!isTransactionNo(cleanTransactionNo(number))) return void toast.warning(t('errors.transactionNo'));
    const ok = await run(() => api.requestRenewal(me.id, { months: chosenMonths, method: chosenMethod, proof, transactionNo: number, typeId, discountCode: coded?.code }), {
      loading: 'toast.saving', success: 'renew.sent',
    });
    if (ok) onClose();
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={() => { reset(); onClose(); }} expandToScroll={false} initialBreakpoint={1} breakpoints={[0, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.cancel')}</IonButton></IonButtons>
          <IonTitle>{t('renew.open')}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={busy || !proof || !number.trim()} onClick={send}>{t('renew.send')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding renew-form">
        <div className="stack">
          <TypePicker value={typeId} onChange={setType} />
          <div>
            <p className="card-title">{t('renew.how')}</p>
            <div className="chips">
              {pricing.map((p) => (
                <ChipButton key={p.months} selected={p.months === chosenMonths} onClick={() => setMonths(p.months)}>
                  {monthsText(p.months)} · {formatMMK(p.price)}
                </ChipButton>
              ))}
            </div>
          </div>

          <div className="renew-discount">
            <div className="renew-code">
              <IonInput label={t('discounts.codeField')} labelPlacement="stacked" fill="outline" maxlength={16} autocapitalize="characters"
                spellcheck={false} autocomplete="off" value={code} data-testid="renew-code"
                onIonInput={(e) => { setCode(String(e.detail.value ?? '').toUpperCase()); setCoded(undefined); }} />
              <IonButton fill="outline" disabled={code.trim().length < 3 || busy} onClick={() => void checkCode()} data-testid="renew-code-check">
                {t('discounts.check')}
              </IonButton>
            </div>
            {discount && off > 0 ? (
              <p className="renew-off" data-testid="renew-off">
                {t('discounts.codeOk', { name: discount.name, off: offWords(discount, t) })}
                <span><s>{formatMMK(price)}</s> → <strong>{formatMMK(toPay)}</strong></span>
              </p>
            ) : <p className="muted renew-code-hint">{t('discounts.codeFieldHint')}</p>}
          </div>

          <div>
            <p className="card-title">{t('renew.payTo', { amount: formatMMK(toPay) })}</p>
            <IonList inset className="renew-accounts">
              <IonRadioGroup value={chosenMethod} onIonChange={(e) => setMethod(e.detail.value as PaymentMethod)}>
                {accounts.map((a) => (
                  <IonItem key={a.method}>
                    <IonRadio slot="start" value={a.method} aria-label={t(`pay.${a.method}`)} />
                    <IonLabel>
                      <h3>{t(`pay.${a.method}`)} · {a.accountName}</h3>
                      <p className="txn-no">{a.accountNo}</p>
                    </IonLabel>
                    <IonButton slot="end" fill="clear" aria-label={`${t('renew.copy')}: ${a.accountNo}`} onClick={() => void copyNo(a.accountNo)}>
                      <IonIcon slot="icon-only" icon={copy} />
                    </IonButton>
                  </IonItem>
                ))}
              </IonRadioGroup>
            </IonList>
          </div>

          <ProofPicker photo={proof} onChange={setProof} hint={t('renew.proofHint')} />
          <IonInput
            label={t('renew.number')} labelPlacement="stacked" fill="outline" autocomplete="off" autocapitalize="characters"
            spellcheck={false} helperText={t('renew.numberHint')} value={number}
            onIonInput={(e) => setNumber(String(e.detail.value ?? ''))}
          />
        </div>
      </IonContent>
    </IonModal>
  );
}
