import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonLabel, IonPage, IonSegment, IonSegmentButton, IonTitle, IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { PaymentList, needsProof, repeatedNumbers } from '../../components/PaymentProof';
import { useMembers, usePayments } from '../../data/queries';
import { formatMMK } from '../../lib/dates';

type Period = 'thisMonth' | 'lastMonth';

/** Owner page: KBZPay, WavePay and AYA Pay payments by month, to check against the gym's own wallets. */
export default function WalletPayments() {
  const { t } = useTranslation();
  const { data: payments = [], isPending, isError, refetch } = usePayments();
  const { data: members = [] } = useMembers();
  const [period, setPeriod] = useState<Period>('thisMonth');
  const [filter, setFilter] = useState<'all' | 'missing' | 'same'>('all');

  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() - (period === 'lastMonth' ? 1 : 0), 1);
  const wallet = payments.filter((p) => {
    const paid = new Date(p.paidAt);
    return p.method !== 'cash' && paid.getFullYear() === month.getFullYear() && paid.getMonth() === month.getMonth();
  });
  const missing = wallet.filter(needsProof);
  // Compared with every month: a number from last month must not pay again this month.
  const repeated = repeatedNumbers(payments);
  const same = wallet.filter((p) => repeated.has(p.id));
  const showing = filter === 'same' && !same.length ? 'all' : filter;
  const shown = showing === 'missing' ? missing : showing === 'same' ? same : wallet;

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
          <IonSegment value={showing === 'missing' ? 'missing' : 'all'} onIonChange={(e) => setFilter(e.detail.value as 'all' | 'missing')}>
            <IonSegmentButton value="all"><IonLabel>{t('proof.all')} ({wallet.length})</IonLabel></IonSegmentButton>
            <IonSegmentButton value="missing"><IonLabel>{t('proof.missing')} ({missing.length})</IonLabel></IonSegmentButton>
          </IonSegment>
          {same.length > 0 && (
            <div className="same-number">
              <p>{t('proof.sameCount', { count: same.length })}</p>
              <IonButton size="small" fill="outline" color="warning" onClick={() => setFilter(showing === 'same' ? 'all' : 'same')}>
                {t(showing === 'same' ? 'proof.showAll' : 'proof.onlySame')}
              </IonButton>
            </div>
          )}
        </div>
        {isPending ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : (
          <>
            {shown.length === 0 ? (
              <EmptyState pose={wallet.length ? 'thumbs-up' : 'search'}>{t(wallet.length ? 'proof.noneMissing' : 'proof.empty')}</EmptyState>
            ) : (
              <p className="pad export-summary" aria-live="polite">
                {t('proof.summary', { count: shown.length, total: formatMMK(shown.reduce((sum, p) => sum + p.amount, 0)) })}
              </p>
            )}
            {/* Also when empty: the last missing payment stays open after its screenshot is added. */}
            <PaymentList
              payments={shown} all={payments} editable
              nameOf={(p) => members.find((m) => m.id === p.memberId)?.name ?? t('export.removedMember')}
            />
          </>
        )}
      </IonContent>
    </IonPage>
  );
}
