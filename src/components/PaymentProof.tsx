import {
  IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonModal, IonNote, IonTitle,
  IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState, LoadingState } from './Mascot';
import { api } from '../data/api';
import type { Payment } from '../data/types';
import { formatDate, formatMMK } from '../lib/dates';
import { camera, clear, receipt } from '../lib/icons';
import { compressImage } from '../lib/image';
import { runAction, useAction } from '../lib/notify';
import { useIsOwner } from '../store/session';

/** Phone screenshots are tall, and the small print (transaction number) must stay readable. */
const shrink = (file: File) => compressImage(file, 1600, 0.75);

/** Wallet payments should have a screenshot; cash has nothing to show. */
export const needsProof = (p: Payment) => p.method !== 'cash' && !p.proof;

/** Picks the payment screenshot while recording a payment. Optional: the member may send it later. */
export function ProofPicker({ photo, onChange }: { photo?: string; onChange: (photo?: string) => void }) {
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
      <p className="muted" style={{ fontSize: 'var(--fs-caption)', marginBottom: 0 }}>{t('proof.hint')}</p>
    </div>
  );
}

/**
 * Payments with their screenshots: tap one to see it. With `editable` (front desk), tapping a wallet
 * payment without a screenshot adds one. `nameOf` shows whose payment each one is.
 */
export function PaymentList({ payments, editable = false, nameOf }: {
  payments: Payment[]; editable?: boolean; nameOf?: (p: Payment) => string;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  const { run, busy } = useAction();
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

  return (
    <>
      <input ref={picker} type="file" accept="image/*" hidden data-testid="proof-file" onChange={(e) => void onFile(e.target.files?.[0])} />
      <IonList inset>
        {payments.map((p) => {
          const missing = editable && needsProof(p);
          const tap = p.proof ? () => setOpenId(p.id) : missing ? () => pick(p.id) : undefined;
          return (
            <IonItem
              key={p.id} className={`payment-row${missing ? ' missing' : ''}`} button={!!tap} detail={false}
              disabled={busy && missing} onClick={tap}
            >
              <IonLabel>
                <h3>{nameOf ? nameOf(p) : formatMMK(p.amount)}</h3>
                <p>
                  {nameOf && `${formatMMK(p.amount)} · `}
                  {t(`pay.${p.method}`)}
                  {!nameOf && ` · ${t('members.months', { count: p.months })}`}
                </p>
                {missing && <p className="proof-missing">{t('proof.missing')}</p>}
              </IonLabel>
              <IonNote slot="end">{formatDate(p.paidAt, lang)}</IonNote>
              {tap && (
                <IonIcon
                  slot="end" className="proof-icon" icon={missing ? camera : receipt}
                  aria-label={t(missing ? 'proof.add' : 'proof.view')}
                />
              )}
            </IonItem>
          );
        })}
      </IonList>
      <ProofViewer
        payment={payments.find((p) => p.id === openId && p.proof)} name={nameOf} onClose={() => setOpenId(undefined)}
        onReplace={editable ? pick : undefined}
      />
    </>
  );
}

/** The screenshot, full size, next to what was recorded. Only the owner can replace or remove it. */
function ProofViewer({ payment, name, onClose, onReplace }: {
  payment?: Payment; name?: (p: Payment) => string; onClose: () => void; onReplace?: (id: string) => void;
}) {
  const { t, i18n: { language: lang } } = useTranslation();
  const isOwner = useIsOwner();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  // Keep showing the payment while the sheet slides away.
  const [shown, setShown] = useState(payment);
  if (payment && payment !== shown) setShown(payment);
  const { data: url, isError, refetch } = useQuery({
    queryKey: ['proof', shown?.proof], queryFn: () => api.proofUrl(shown!.proof!), enabled: !!payment?.proof,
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
    <IonModal isOpen={!!payment} onDidDismiss={onClose} className="photo-viewer">
      <IonHeader>
        <IonToolbar>
          <IonTitle>{shown && formatMMK(shown.amount)}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>{t('common.close')}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {url && <img className="viewer-img" src={url} alt={t('proof.screenshot')} />}
        {!url && (isError ? <ErrorState onRetry={() => void refetch()} /> : <LoadingState />)}
      </IonContent>
      <IonFooter>
        <IonToolbar>
          <p className="proof-facts">
            {shown && [name?.(shown), t(`pay.${shown.method}`), formatDate(shown.paidAt, lang)].filter(Boolean).join(' · ')}
          </p>
          {isOwner && onReplace && shown && (
            <div className="proof-actions">
              <IonButton fill="outline" disabled={busy} onClick={() => onReplace(shown.id)}>{t('proof.replace')}</IonButton>
              <IonButton fill="outline" color="danger" disabled={busy} onClick={remove}>{t('proof.remove')}</IonButton>
            </div>
          )}
        </IonToolbar>
      </IonFooter>
    </IonModal>
  );
}
