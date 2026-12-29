import { IonIcon, useIonRouter } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useNotifications } from '../data/queries';
import { bell } from '../lib/icons';
import { unreadCount } from '../lib/notifications';

/** The bell next to the avatar on each tab: opens Notifications and shows how many are unread. */
export function NotificationBell({ member }: { member: boolean }) {
  const { t } = useTranslation();
  const router = useIonRouter();
  const { data } = useNotifications();
  const unread = unreadCount(data);
  const label = unread > 0 ? t('notifications.bellUnread', { count: unread }) : t('notifications.title');
  return (
    <button
      type="button" className="page-bell" aria-label={label} data-testid="bell"
      onClick={() => router.push(member ? '/member/notifications' : '/owner/notifications', 'forward')}
    >
      <IonIcon icon={bell} aria-hidden="true" />
      {unread > 0 && <span className="page-bell-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
  );
}
