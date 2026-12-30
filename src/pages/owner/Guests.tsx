import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonTitle, IonToolbar, useIonAlert,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { GuestSetting } from '../../components/Guests';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { IconTile } from '../../components/Tiles';
import { api } from '../../data/api';
import { useGuestPasses, useGym, useMembers } from '../../data/queries';
import type { GuestPass } from '../../data/types';
import { formatDay } from '../../lib/dates';
import { cameThisMonth, endedThisMonth, openPasses, usedDay } from '../../lib/guests';
import { check, cross, ticket } from '../../lib/icons';
import { useAction } from '../../lib/notify';
import { useBranchView } from '../../lib/branches';
import { useIsOwner, useSession } from '../../store/session';

/**
 * Friends members bring for a free visit: expected (the desk lets them in, which saves them as an
 * enquiry), came this month and passes that ended unused. The owner sets how many a month.
 */
export default function GuestsPage() {
  const { t, i18n: { language: lang } } = useTranslation();
  const qc = useQueryClient();
  const query = useGuestPasses();
  const { data: gym } = useGym();
  const { data: members = [] } = useMembers();
  const isOwner = useIsOwner();
  const userId = useSession((s) => s.userId) ?? '';
  const { at } = useBranchView();
  const { run } = useAction();
  const [presentAlert] = useIonAlert();
  const list = query.data ?? [];
  const on = (gym?.guestPasses ?? 0) > 0;
  const host = (x: GuestPass) => members.find((m) => m.id === x.memberId)?.name ?? '';
  const sections = [
    { key: 'expected', items: openPasses(list), tone: 'orange', icon: ticket },
    { key: 'cameThisMonth', items: cameThisMonth(list), tone: 'green', icon: check },
    { key: 'ended', items: endedThisMonth(list), tone: 'gray', icon: cross },
  ] as const;

  const letIn = (x: GuestPass) => void presentAlert({
    header: t('guests.letInTitle', { name: x.name }),
    message: t('guests.letInHint', { member: host(x), phone: x.phone }),
    buttons: [
      { text: t('common.cancel'), role: 'cancel' },
      { text: t('guests.letIn'), handler: () => void run(() => api.useGuest(x.id, userId, at), { loading: 'toast.saving', success: () => t('guests.lettedIn', { name: x.name }) }) },
    ],
  });

  const row = (x: GuestPass, key: string, tone: 'orange' | 'green' | 'gray', icon: string) => (
    <IonItem key={x.id} data-testid="guest-row">
      <IconTile slot="start" icon={icon} tone={tone} />
      <IonLabel className="ion-text-wrap">
        <h3>{x.name}</h3>
        <p>{t('guests.guestOf', { name: host(x) })}</p>
        <p className="muted">
          {key === 'expected' ? `${x.phone} · ${t('guests.until', { date: formatDay(x.expiresOn, lang) })}`
            : key === 'cameThisMonth' ? t('guests.came', { date: formatDay(usedDay(x), lang) })
            : t('guests.expired', { date: formatDay(x.expiresOn, lang) })}
        </p>
      </IonLabel>
      {key === 'expected' && (
        <IonButton slot="end" onClick={() => letIn(x)} data-testid="guest-let-in">{t('guests.letIn')}</IonButton>
      )}
    </IonItem>
  );

  const shown = sections.filter((s) => s.items.length > 0);
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/owner/dashboard" text={t('tabs.dashboard')} /></IonButtons>
          <IonTitle>{t('guests.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries(); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        {isOwner && <GuestSetting />}
        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : shown.length === 0 ? (
          <EmptyState pose="coach">{t(on ? 'guests.none' : isOwner ? 'guests.noneOff' : 'guests.noneOffDesk')}</EmptyState>
        ) : shown.map((s) => (
          <div key={s.key}>
            <h2 className="section-title">{t(`guests.${s.key}`)}</h2>
            <IonList inset>{s.items.map((x) => row(x, s.key, s.tone, s.icon))}</IonList>
          </div>
        ))}
      </IonContent>
    </IonPage>
  );
}
