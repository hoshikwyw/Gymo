import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonModal, IonNote, IonSpinner,
  IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../data/api';
import { useMembers, useRenewalRequests } from '../data/queries';
import type { RenewalRequest } from '../data/types';
import i18n from '../i18n';
import { useBranchView } from '../lib/branches';
import { formatDate, formatMMK, monthsText, timeAgo } from '../lib/dates';
import { useAction } from '../lib/notify';
import { checkCircle, info } from '../lib/icons';
import UserAvatar from './UserAvatar';
import { useTypeName } from '../lib/membershipTypes';

/** Home for the owner and front desk: renewals members sent from the app, waiting to be checked. */
export function PendingRenewals() {
  const { t } = useTranslation();
  const typeName = useTypeName();
  const { data: requests = [] } = useRenewalRequests(true);
  const { data: members = [] } = useMembers();
  const [open, setOpen] = useState<RenewalRequest | null>(null);
  const pending = requests.filter((r) => r.status === 'pending').reverse(); // oldest first: first come, first served
  if (pending.length === 0) return null;
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '—';

  return (
    <>
      <h2 className="section-title">{t('renew.deskTitle')}</h2>
      <IonList inset className="renewal-list">
        {pending.map((r) => (
          <IonItem key={r.id} button detail onClick={() => setOpen(r)}>
            <UserAvatar slot="start" id={r.memberId} />
            <IonLabel>
              <h3>{nameOf(r.memberId)}</h3>
              <p>{typeName(r.typeId) && `${typeName(r.typeId)} · `}{monthsText(r.months)} · {formatMMK(r.amount)} · {t(`pay.${r.method}`)}</p>
            </IonLabel>
            <IonNote slot="end">{timeAgo(r.createdAt)}</IonNote>
          </IonItem>
        ))}
      </IonList>
      <ReviewModal request={open} name={open ? nameOf(open.memberId) : ''} onClose={() => setOpen(null)} />
    </>
  );
}

/** The screenshot and number next to each other, then Confirm (renews) or Turn down (with a reason). */
function ReviewModal({ request, name, onClose }: { request: RenewalRequest | null; name: string; onClose: () => void }) {
  const { t, i18n: { language } } = useTranslation();
  const typeName = useTypeName();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();
  const { at } = useBranchView();
  const { data: proofUrl } = useQuery({
    queryKey: ['proofUrl', request?.proof], queryFn: () => api.proofUrl(request!.proof), enabled: !!request,
    staleTime: 50 * 60 * 1000,
  });

  const confirm = () =>
    request && run(() => api.approveRenewal(request.id, at), {
      loading: 'toast.saving',
      success: (m) => i18n.t('renew.confirmed', { name, date: formatDate(m.membershipEnd!, language) }),
    }).then((ok) => ok && onClose());

  const reject = () =>
    request && presentAlert({
      header: t('renew.reject'),
      message: t('renew.rejectAsk', { name }),
      inputs: [{ type: 'textarea', name: 'reason', placeholder: t('renew.rejectPlaceholder'), attributes: { maxlength: 200 } }],
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('renew.reject'), role: 'destructive',
          handler: (v: { reason?: string }) => {
            const reason = (v.reason ?? '').trim();
            if (!reason) return false; // keep the alert open: a reason is needed
            void run(() => api.rejectRenewal(request.id, reason), { loading: 'toast.working', success: 'renew.rejectedToast' })
              .then((ok) => ok && onClose());
          },
        },
      ],
    });

  return (
    <IonModal isOpen={!!request} onDidDismiss={onClose} expandToScroll={false} initialBreakpoint={1} breakpoints={[0, 1]}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>{t('common.close')}</IonButton></IonButtons>
          <IonTitle>{t('renew.review')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding renewal-review">
        {request && (
          <div className="stack">
            <div className="row">
              <UserAvatar id={request.memberId} />
              <strong className="renewal-name">{name}</strong>
            </div>
            <dl className="renewal-facts">
              {typeName(request.typeId) && <><dt>{t('types.type')}</dt><dd>{typeName(request.typeId)}</dd></>}
              <dt>{t('renew.months')}</dt><dd>{monthsText(request.months)}</dd>
              <dt>{t('renew.amount')}</dt><dd>{formatMMK(request.amount)}</dd>
              <dt>{t('members.method')}</dt><dd>{t(`pay.${request.method}`)}</dd>
              <dt>{t('renew.number')}</dt><dd className="txn-no">{request.transactionNo}</dd>
              <dt>{t('renew.sentAt')}</dt><dd>{timeAgo(request.createdAt)}</dd>
            </dl>
            <p className="row renewal-check">
              <IonIcon icon={info} color="primary" aria-hidden="true" />
              <span>{t('renew.checkWallet', { method: t(`pay.${request.method}`) })}</span>
            </p>
            <div className="proof-view">
              {proofUrl ? <img src={proofUrl} alt={t('proof.screenshot')} /> : <IonSpinner />}
            </div>
            <IonButton expand="block" disabled={busy} onClick={confirm}>
              <IonIcon slot="start" icon={checkCircle} aria-hidden="true" />{t('renew.confirm')}
            </IonButton>
            <IonButton expand="block" fill="outline" color="danger" disabled={busy} onClick={reject}>{t('renew.reject')}</IonButton>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}
