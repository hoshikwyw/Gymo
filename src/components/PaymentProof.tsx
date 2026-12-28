import {
  IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonModal, IonTitle,
  IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, LoadingState } from './Mascot';
import { api } from '../data/api';
import { useMembers } from '../data/queries';
import type { Payment, PaymentMethod } from '../data/types';
import { formatDate, formatMMK } from '../lib/dates';
import { camera, clear, edit, receipt } from '../lib/icons';
import { compressImage } from '../lib/image';
import { runAction, toast, useAction } from '../lib/notify';
import { cleanTransactionNo, isTransactionNo } from '../lib/transactionNo';
import { useIsOwner } from '../store/session';
import { useTypeName } from '../lib/membershipTypes';

/** Phone screenshots are tall, and the small print (transaction number) must stay readable. */
const shrink = (file: File) => compressImage(file, 1600, 0.75);

/** Wallet payments should have a screenshot; cash has nothing to show. */
export const needsProof = (p: Payment) => p.method !== 'cash' && !p.proof;

/** Ids of payments whose transaction number another payment of the same wallet also has. */
export function repeatedNumbers(payments: Payment[]): Set<string> {
  const byNumber = new Map<string, string[]>();
  for (const p of payments) {
    if (!p.transactionNo) continue;
    const key = `${p.method} ${p.transactionNo}`;
    byNumber.set(key, [...(byNumber.get(key) ?? []), p.id]);
  }
  return new Set([...byNumber.values()].filter((ids) => ids.length > 1).flat());
}

/**
 * Checks a typed transaction number before saving. Resolves to 'new' (never used, or left empty),
 * 'repeat' (used before, and the front desk confirmed it) or undefined (do not save).
 */
export function useRepeatCheck() {
  const { t, i18n: { language: lang } } = useTranslation();
  const { data: members = [] } = useMembers();
  const [presentAlert] = useIonAlert();
  const [checking, setChecking] = useState(false);

  const check = async (gymId: string, method: PaymentMethod, typed: string, exceptId?: string): Promise<'new' | 'repeat' | undefined> => {
    const number = cleanTransactionNo(typed);
    if (!number && !typed.trim()) return 'new';
    if (!isTransactionNo(number)) {
      toast.warning(t('errors.transactionNo'));
      return undefined;
    }
    setChecking(true);
    // Without an answer (no internet) just go on: the server refuses a repeated number by itself.
    const used = (await api.listPaymentsByNumber(gymId, method, number).catch(() => [])).filter((p) => p.id !== exceptId);
    setChecking(false);
    if (!used.length) return 'new';
    const last = used.reduce((a, b) => (a.paidAt > b.paidAt ? a : b));
    const before = t('proof.usedBefore', {
      number, amount: formatMMK(last.amount), date: formatDate(last.paidAt, lang),
      name: members.find((m) => m.id === last.memberId)?.name ?? t('export.removedMember'),
      interpolation: { escapeValue: false },
    });
    return new Promise((resolve) => {
      void presentAlert({
        header: t('proof.usedTitle'),
        message: `${before} ${t('proof.usedAsk')}`,
        buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('proof.useAnyway'), role: 'confirm' }],
        onDidDismiss: (e) => resolve(e.detail.role === 'confirm' ? 'repeat' : undefined),
      });
    });
  };

  return { check, checking };
}

/** Picks the payment screenshot while recording a payment. Optional: the member may send it later. */
export function ProofPicker({ photo, onChange, hint }: { photo?: string; onChange: (photo?: string) => void; hint?: string }) {
  const { t } = useTranslation();
  const picker = useRef<HTMLInputElement>(null);

  const onFile = async (file?: File) => {
    if (picker.current) picker.current.value = '';
    if (!file) return;
    try {
      onChange(await runAction(() => shrink(file), { loading: 'toast.compressing', success: 'toast.photoReady' }));
    } catch {
      // The error toast is already shown.
    }
  };

  return (
    <div>
      <p className="card-title">{t('proof.screenshot')}</p>
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      {photo ? (
        <div className="photo-preview proof-preview">
          <img src={photo} alt={t('proof.screenshot')} />
          <IonButton fill="clear" color="light" aria-label={t('proof.remove')} onClick={() => onChange(undefined)}>
            <IonIcon slot="icon-only" icon={clear} />
          </IonButton>
        </div>
      ) : (
        <IonButton expand="block" fill="outline" onClick={() => picker.current?.click()}>
          <IonIcon slot="start" icon={camera} aria-hidden="true" />
          {t('proof.add')}
        </IonButton>
      )}
      <p className="muted" style={{ fontSize: 'var(--fs-caption)', marginBottom: 0 }}>{hint ?? t('proof.hint')}</p>
    </div>
  );
}

/**
 * Payments with their screenshots and transaction numbers: tap one to see them. With `editable`
 * (front desk) every wallet payment opens, to add what is missing. `nameOf` shows whose payment each
 * one is. `all` holds the whole gym's payments: numbers used twice are then marked, and the open
 * payment stays open when a filter no longer lists it.
 */
export function PaymentList({ payments, all, editable = false, nameOf }: {
  payments: Payment[]; all?: Payment[]; editable?: boolean; nameOf?: (p: Payment) => string;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { run } = useAction();
  const typeName = useTypeName();
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef<string>(undefined);
  const [openId, setOpenId] = useState<string>();

  const pick = (id: string) => {
    target.current = id;
    picker.current?.click();
  };
  const onFile = async (file?: File) => {
    if (picker.current) picker.current.value = '';
    const id = target.current;
    if (file && id) {
      await run(async () => api.setPaymentProof(id, await shrink(file)), { loading: 'toast.saving', success: 'proof.saved' });
    }
  };

  const repeated = all && repeatedNumbers(all);

  return (
    <>
      <input ref={picker} type="file" accept="image/*" hidden data-testid="proof-file" onChange={(e) => void onFile(e.target.files?.[0])} />
      {payments.length > 0 && <IonList inset>
        {payments.map((p) => {
          const missing = editable && needsProof(p);
          const tap = p.proof || p.transactionNo || missing ? () => setOpenId(p.id) : undefined;
          return (
            <IonItem
              key={p.id} className={`payment-row${missing ? ' missing' : ''}`} button={!!tap} detail={false} onClick={tap}
            >
              <IonLabel>
                <h3>{nameOf ? nameOf(p) : formatMMK(p.amount)}</h3>
                <p>
                  {nameOf && `${formatMMK(p.amount)} · `}
                  {t(`pay.${p.method}`)}
                  {typeName(p.typeId) && ` · ${typeName(p.typeId)}`}
                  {!nameOf && ` · ${p.months ? t('members.months', { count: p.months }) : p.paysOff ? t('owed.part') : p.lockerMonths ? t('lockers.paymentWhat', { count: p.lockerMonths }) : t('pt.paymentWhat', { count: p.ptSessions })}`}
                  {!!p.familySize && ` · ${t('family.paymentWhat', { count: p.familySize })}`}
                  {!!p.owed && ` · ${t('owed.partOf', { owed: formatMMK(p.owed) })}`}
                  {` · ${formatDate(p.paidAt, lang)}`}
                </p>
                {p.transactionNo && <p className="txn-no">{p.transactionNo}</p>}
                {repeated?.has(p.id) && <p className="same-number-mark">{t('proof.sameNumber')}</p>}
                {missing && <p className="proof-missing">{t('proof.missing')}</p>}
              </IonLabel>
              {tap && (
                <IonIcon
                  slot="end" className="proof-icon" icon={missing ? camera : receipt}
                  aria-label={t('proof.view')}
                />
              )}
            </IonItem>
          );
        })}
      </IonList>}
      <PaymentSheet
        payment={(all ?? payments).find((p) => p.id === openId)} name={nameOf} onClose={() => setOpenId(undefined)}
        onPick={editable ? pick : undefined}
      />
    </>
  );
}

/**
 * The screenshot, full size, next to what was recorded. The front desk (`onPick`) can add a missing
 * screenshot or number; only the owner can change or remove one.
 */
function PaymentSheet({ payment, name, onClose, onPick }: {
  payment?: Payment; name?: (p: Payment) => string; onClose: () => void; onPick?: (id: string) => void;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  const isOwner = useIsOwner();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const { check, checking } = useRepeatCheck();
  // Keep showing the payment while the sheet slides away.
  const [shown, setShown] = useState(payment);
  if (payment && payment !== shown) setShown(payment);
  const { data: url, isError, refetch } = useQuery({
    queryKey: ['proof', shown?.proof], queryFn: () => api.proofUrl(shown!.proof!), enabled: !!payment?.proof,
  });

  const saveNumber = async (p: Payment, typed: string) => {
    const answer = await check(p.gymId, p.method, typed, p.id);
    if (!answer) return;
    await run(() => api.setTransactionNo(p.id, typed || null, answer === 'repeat'), {
      loading: 'toast.saving', success: typed ? 'proof.numberSaved' : 'proof.numberCleared',
    });
  };

  const askNumber = (p: Payment) =>
    presentAlert({
      header: t('proof.number'),
      message: p.transactionNo ? t('proof.clearHint') : undefined,
      inputs: [{
        name: 'number', type: 'text', value: p.transactionNo ?? '', placeholder: t('proof.number'),
        attributes: { maxlength: 60, autocomplete: 'off', 'aria-label': t('proof.number') },
      }],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.save'),
          handler: (v: { number: string }) => {
            const number = cleanTransactionNo(v.number);
            if (v.number.trim() && !isTransactionNo(number)) {
              toast.warning(t('errors.transactionNo'));
              return false;
            }
            if (number !== (p.transactionNo ?? '')) void saveNumber(p, number);
            return true;
          },
        },
      ],
    });

  const remove = () =>
    presentAlert({
      header: t('proof.remove'),
      message: t('proof.removeConfirm'),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('proof.remove'), role: 'destructive',
          handler: () => void run(() => api.setPaymentProof(shown!.id, null), { loading: 'toast.working', success: 'proof.removed' }),
        },
      ],
    });

  return (
    <IonModal isOpen={!!payment} onDidDismiss={onClose} className={`photo-viewer${shown?.proof ? '' : ' no-photo'}`}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>{shown && formatMMK(shown.amount)}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {shown && !shown.proof ? (
          <EmptyState pose="search">{t('proof.missing')}</EmptyState>
        ) : url ? (
          <img className="viewer-img" src={url} alt={t('proof.screenshot')} />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : (
          <LoadingState />
        )}
      </IonContent>
      <IonFooter>
        <IonToolbar>
          <p className="proof-facts">
            {shown && [name?.(shown), t(`pay.${shown.method}`), formatDate(shown.paidAt, lang)].filter(Boolean).join(' · ')}
          </p>
          {shown && (shown.transactionNo || onPick) && (
            <div className="proof-number">
              <div>
                <p>{t('proof.number')}</p>
                <p className="txn-no">{shown.transactionNo ?? t('proof.noNumber')}</p>
              </div>
              {onPick && !shown.transactionNo && (
                <IonButton size="small" fill="outline" disabled={busy || checking} onClick={() => askNumber(shown)}>
                  {t('proof.addNumber')}
                </IonButton>
              )}
              {/* An icon only: a long number needs the room to stay on one line. */}
              {onPick && isOwner && shown.transactionNo && (
                <IonButton
                  className="edit-number" fill="clear" aria-label={t('proof.editNumber')} disabled={busy || checking} onClick={() => askNumber(shown)}
                >
                  <IonIcon slot="icon-only" icon={edit} aria-hidden="true" />
                </IonButton>
              )}
            </div>
          )}
          {onPick && shown && !shown.proof && (
            <IonButton className="proof-add" color="primary" expand="block" disabled={busy} onClick={() => onPick(shown.id)}>
              <IonIcon slot="start" icon={camera} aria-hidden="true" />
              {t('proof.add')}
            </IonButton>
          )}
          {isOwner && onPick && shown?.proof && (
            <div className="proof-actions">
              <IonButton fill="outline" disabled={busy} onClick={() => onPick(shown.id)}>{t('proof.replace')}</IonButton>
              <IonButton fill="outline" color="danger" disabled={busy} onClick={remove}>{t('proof.remove')}</IonButton>
            </div>
          )}
        </IonToolbar>
      </IonFooter>
    </IonModal>
  );
}
