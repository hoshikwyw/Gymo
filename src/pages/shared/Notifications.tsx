import {
  IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonRefresher,
  IonRefresherContent, IonSegment, IonSegmentButton, IonTitle, IonToolbar, useIonRouter, useIonViewDidEnter,
} from '@ionic/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, LoadingState } from '../../components/Mascot';
import { api } from '../../data/api';
import { useNotifications } from '../../data/queries';
import type { AppNotification } from '../../data/types';
import { timeAgo } from '../../lib/dates';
import { bell, megaphone } from '../../lib/icons';
import { NOTIFICATION_FILTERS, notificationWords, type NotificationFilter } from '../../lib/notifications';
import { useSession } from '../../store/session';

/**
 * Notifications: everything sent to me, newest first: messages from my gym (announcements, renewals,
 * classes…) and from the Gymo platform. Opening the page marks them read; the ones that were new
 * stay marked "new" while the page is open. A tap opens the screen it is about.
 */
export default function Notifications() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const router = useIonRouter();
  const { userId, role } = useSession();
  const query = useNotifications();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const member = role === 'member';
  const here = member ? '/member/notifications' : '/owner/notifications';

  // Marks everything read on the way in, remembering what was new to highlight it.
  useIonViewDidEnter(() => {
    const list = qc.getQueryData<AppNotification[]>(['notifications', userId]) ?? [];
    const unread = list.filter((n) => !n.readAt).map((n) => n.id);
    setFresh(new Set(unread));
    if (!userId || unread.length === 0) return;
    void api.markNotificationsRead(userId).then(
      () => qc.invalidateQueries({ queryKey: ['notifications'] }),
      () => undefined, // Offline: they stay unread and are marked next time.
    );
  }, [userId]);

  const all = (query.data ?? [])
    .map((n) => ({ n, words: notificationWords(n, i18n.language, here) }))
    .filter((x): x is { n: AppNotification; words: NonNullable<typeof x.words> } => !!x.words);
  const shown = all.filter(({ n }) => filter === 'all' || n.sender === filter);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref={member ? '/member/today' : '/owner/dashboard'} text={t('notifications.back')} />
          </IonButtons>
          <IonTitle>{t('notifications.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={async (e) => { await qc.invalidateQueries({ queryKey: ['notifications'] }); e.detail.complete(); }}>
          <IonRefresherContent />
        </IonRefresher>
        <div className="pad">
          <IonSegment value={filter} onIonChange={(e) => setFilter(e.detail.value as NotificationFilter)} data-testid="notif-filter">
            {NOTIFICATION_FILTERS.map((f) => (
              <IonSegmentButton key={f} value={f}><IonLabel>{t(`notifications.filter.${f}`)}</IonLabel></IonSegmentButton>
            ))}
          </IonSegment>
        </div>

        {query.isPending ? <LoadingState /> : query.isError && !query.data ? <ErrorState onRetry={() => void query.refetch()} /> : shown.length === 0 ? (
          <EmptyState pose="coach">{t(`notifications.empty.${filter}`)}</EmptyState>
        ) : (
          <IonList inset className="notif-list">
            {shown.map(({ n, words }) => {
              const isNew = fresh.has(n.id);
              return (
                <IonItem
                  key={n.id} className={`notif${isNew ? ' new' : ''}`} detail={!!words.path} button={!!words.path}
                  onClick={words.path ? () => router.push(words.path!, 'forward') : undefined} data-testid="notif"
                >
                  <span slot="start" className={`notif-icon ${n.sender}`} aria-hidden="true">
                    {n.sender === 'gymo'
                      ? <img src="/brand/logo.webp" alt="" width={26} height={29} />
                      : <IonIcon icon={n.kind === 'announcement' ? megaphone : bell} />}
                  </span>
                  <IonLabel className="ion-text-wrap">
                    <p className="notif-from">
                      {t(n.sender === 'gymo' ? 'notifications.fromGymo' : 'notifications.fromGym')} · {timeAgo(n.createdAt)}
                      {isNew && <span className="notif-new"> · {t('notifications.new')}</span>}
                    </p>
                    <h3>{words.title}</h3>
                    {words.body && <p className="notif-body">{words.body}</p>}
                  </IonLabel>
                </IonItem>
              );
            })}
          </IonList>
        )}
      </IonContent>
    </IonPage>
  );
}
