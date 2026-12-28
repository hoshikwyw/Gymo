import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonSearchbar, IonTitle, IonToolbar,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import ReminderModal from '../../components/ReminderModal';
import { Money } from '../../components/Tiles';
import { useGym, useMembers, usePayments } from '../../data/queries';
import type { User } from '../../data/types';
import { useBranchView } from '../../lib/branches';
import { formatDate, formatMMK } from '../../lib/dates';
import { clear, search } from '../../lib/icons';
import { owingMembers, useOwingsNow } from '../../lib/owed';
import { phoneKey } from '../../lib/phone';

/**
 * Members who still owe for a membership they paid part of, longest owing first. Tap one to take a
 * payment on their page, or send a payment reminder from here.
 */
export default function MoneyOwed() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const { data: gym } = useGym();
  const paymentsQuery = usePayments();
  const { data: members = [] } = useMembers();
  const view = useBranchView();
  const [find, setFind] = useState('');
  const [reminding, setReminding] = useState<{ member: User; owed: number }>();
  const open = useOwingsNow(paymentsQuery.data ?? []);
  const rows = owingMembers([], open)
    .map((o) => ({ ...o, member: members.find((m) => m.id === o.memberId) }))
    .filter((o): o is typeof o & { member: User } => !!o.member && view.inView(o.member));
  const words = find.trim().toLowerCase();
  const digits = phoneKey(find);
  const found = rows.filter((o) => !words || o.member.name.toLowerCase().includes(words)
    || (digits.length >= 3 && phoneKey(o.member.phone).includes(digits)));
  const total = rows.reduce((s, o) => s + o.left, 0);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('owed.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />

        {paymentsQuery.isPending ? <LoadingState /> : paymentsQuery.isError && !paymentsQuery.data ? (
          <ErrorState onRetry={() => void paymentsQuery.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState pose="coach">{t(gym?.allowOwing ? 'owed.none' : 'owed.off')}</EmptyState>
        ) : (
          <>
            <div className="card owed-top">
              <p className="card-title">{t('owed.total')}</p>
              <Money text={formatMMK(total)} />
              <p className="muted" style={{ margin: 0 }}>{t('owed.members', { count: rows.length })}</p>
            </div>
            {rows.length > 5 && (
              <IonSearchbar searchIcon={search} clearIcon={clear} placeholder={t('owed.find')} value={find}
                onIonInput={(e) => setFind(e.detail.value ?? '')} />
            )}
            <IonList inset className="owed-list">
              {found.map((o) => (
                <IonItem key={o.memberId} className="owed-row" routerLink={`/owner/members/${o.memberId}`} detail>
                  <IonLabel className="ion-text-wrap">
                    <h3>{o.member.name}</h3>
                    <p className="owed-row-amount">{t('owed.owes', { amount: formatMMK(o.left) })}</p>
                    <p>{o.member.phone} · {t('owed.since', { date: formatDate(o.since, lang) })}</p>
                  </IonLabel>
                  <IonButton slot="end" size="small" fill="outline"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); setReminding({ member: o.member, owed: o.left }); }}>
                    {t('owed.remind')}
                  </IonButton>
                </IonItem>
              ))}
            </IonList>
          </>
        )}
        <ReminderModal member={reminding?.member ?? null} owed={reminding?.owed} onClose={() => setReminding(undefined)} />
      </IonContent>
    </IonPage>
  );
}
