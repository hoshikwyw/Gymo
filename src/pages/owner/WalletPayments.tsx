import {
  IonBackButton, IonButtons, IonContent, IonHeader, IonLabel, IonPage, IonSegment, IonSegmentButton, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { PaymentList, needsProof } from '../../components/PaymentProof';
import { useMembers, usePayments } from '../../data/queries';
import { formatMMK } from '../../lib/dates';

type Period = 'thisMonth' | 'lastMonth';

/** Owner page: KBZPay, WavePay and AYA Pay payments by month, to check against the gym's own wallets. */
export default function WalletPayments() {
  const { t } = useTranslation();
  const { data: payments = [], isPending, isError, refetch } = usePayments();
  const { data: members = [] } = useMembers();
  const [period, setPeriod] = useState<Period>('thisMonth');
  const [onlyMissing, setOnlyMissing] = useState(false);

  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() - (period === 'lastMonth' ? 1 : 0), 1);
  const wallet = payments.filter((p) => {
    const paid = new Date(p.paidAt);
    return p.method !== 'cash' && paid.getFullYear() === month.getFullYear() && paid.getMonth() === month.getMonth();
  });
  const missing = wallet.filter(needsProof);
  const shown = onlyMissing ? missing : wallet;

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/owner/more" text={t('tabs.more')} />
          </IonButtons>
          <IonTitle>{t('proof.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <p className="muted pad export-intro">{t('proof.intro')}</p>
        <div className="pad proof-filters">
          <IonSegment value={period} onIonChange={(e) => setPeriod(e.detail.value as Period)}>
            {(['thisMonth', 'lastMonth'] as const).map((p) => (
              <IonSegmentButton key={p} value={p}><IonLabel>{t(`proof.${p}`)}</IonLabel></IonSegmentButton>
            ))}
          </IonSegment>
          <IonSegment value={onlyMissing ? 'missing' : 'all'} onIonChange={(e) => setOnlyMissing(e.detail.value === 'missing')}>
            <IonSegmentButton value="all"><IonLabel>{t('proof.all')} ({wallet.length})</IonLabel></IonSegmentButton>
            <IonSegmentButton value="missing"><IonLabel>{t('proof.missing')} ({missing.length})</IonLabel></IonSegmentButton>
          </IonSegment>
        </div>
        {isPending ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState pose={wallet.length ? 'thumbs-up' : 'search'}>{t(wallet.length ? 'proof.noneMissing' : 'proof.empty')}</EmptyState>
        ) : (
          <>
            <p className="pad export-summary" aria-live="polite">
              {t('proof.summary', { count: shown.length, total: formatMMK(shown.reduce((sum, p) => sum + p.amount, 0)) })}
            </p>
            <PaymentList
              payments={shown} editable
              nameOf={(p) => members.find((m) => m.id === p.memberId)?.name ?? t('export.removedMember')}
            />
          </>
        )}
      </IonContent>
    </IonPage>
  );
}
