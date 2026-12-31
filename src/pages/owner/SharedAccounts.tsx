import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import BranchPicker from '../../components/BranchPicker';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import UserAvatar from '../../components/UserAvatar';
import { api } from '../../data/api';
import { useMembers, useSharedAccounts } from '../../data/queries';
import type { User } from '../../data/types';
import { useBranchView } from '../../lib/branches';
import { timeAgo } from '../../lib/dates';
import { useAction } from '../../lib/notify';

/**
 * Accounts that checked in from 2 or more phones in the last 30 days: maybe one membership used by
 * friends. The desk looks at who comes next time; a new phone is fine and is remembered.
 */
export default function SharedAccounts() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const query = useSharedAccounts();
  const { data: members = [] } = useMembers();
  const view = useBranchView();
  const { run, busy } = useAction();
  const [presentAlert] = useIonAlert();

  const rows = (query.data ?? []).flatMap((s) => {
    const member = members.find((m) => m.id === s.memberId);
    return member && view.inView(member) ? [{ member, s }] : [];
  });

  const fine = (member: User) =>
    presentAlert({
      header: t('sharing.fine'),
      message: t('sharing.fineConfirm', { name: member.name }),
      buttons: [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('sharing.remember'),
          handler: () => void run(() => api.phonesAreFine(member.id), {
            loading: 'toast.saving', success: () => t('toast.phonesFine', { name: member.name }),
          }),
        },
      ],
    });

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('sharing.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <BranchPicker />
        <p className="muted pad">{t('sharing.intro')}</p>

        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : rows.length === 0 ? (
          <EmptyState pose="thumbs-up">{t('sharing.none')}</EmptyState>
        ) : (
          <IonList inset>
            {rows.map(({ member, s }) => (
              <IonItem key={member.id} data-testid="sharing-row">
                <UserAvatar slot="start" id={member.id} avatar={member.avatar} size={48} />
                <IonLabel className="ion-text-wrap">
                  <h3>{member.name}</h3>
                  <p>{t('sharing.phones', { count: s.phones })}</p>
                  {s.lastNew && (
                    <p className="muted">
                      {view.multi && s.lastBranch
                        ? t('sharing.lastNewAt', { when: timeAgo(s.lastNew), branch: view.nameOf(s.lastBranch) })
                        : t('sharing.lastNew', { when: timeAgo(s.lastNew) })}
                    </p>
                  )}
                </IonLabel>
                <div slot="end" className="sharing-actions">
                  <IonButton size="small" fill="outline" routerLink={`/owner/members/${member.id}`}>{t('sharing.open')}</IonButton>
                  <IonButton size="small" disabled={busy} onClick={() => fine(member)} data-testid="sharing-fine">{t('sharing.fine')}</IonButton>
                </div>
              </IonItem>
            ))}
          </IonList>
        )}
        <div style={{ height: 24 }} />
      </IonContent>
    </IonPage>
  );
}
