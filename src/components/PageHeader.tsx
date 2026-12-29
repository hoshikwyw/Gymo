import { IonHeader, IonTitle, IonToolbar, useIonRouter } from '@ionic/react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useGym, useMe } from '../data/queries';
import UserAvatar from './UserAvatar';
import { NotificationBell } from './Notifications';

/**
 * Large titles for tab screens. Use both: `TabHeader` above `IonContent fullscreen`, and `LargeTitle`
 * as the content's first child. At the top of the page only the big title shows; once it scrolls
 * away, the small one fades in on the glass bar. Extra toolbars (a segmented control, search) go in
 * `LargeTitle` and scroll away with it.
 */
export function TabHeader({ title }: { title: string }) {
  return (
    // Repeats the big title, so screen readers skip it.
    <IonHeader translucent className="tab-header" aria-hidden="true">
      <IonToolbar>
        <IonTitle>{title}</IonTitle>
      </IonToolbar>
    </IonHeader>
  );
}

/**
 * The big title with a small line above it (`above`, the gym's name by default), the notifications
 * bell and the user's avatar, which opens their own tab. `plain` leaves out the line and the avatar,
 * for that tab itself; the bell stays.
 */
export function LargeTitle({ title, above, plain = false, children }: {
  title: string; above?: string; plain?: boolean; children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const router = useIonRouter();
  const isMember = useLocation().pathname.startsWith('/member');
  const { data: gym } = useGym();
  const { data: me } = useMe();
  const row = useRef<HTMLDivElement>(null);

  // Marks the page as scrolled once the title is under the bar; the CSS then fades the bar in.
  useEffect(() => {
    const el = row.current;
    const page = el?.closest<HTMLElement>('.ion-page');
    if (!el || !page) return;
    const observer = new IntersectionObserver(([entry]) => {
      // A hidden tab has no size: keep its state for when it is shown again.
      if (entry.boundingClientRect.height) page.toggleAttribute('data-scrolled', !entry.isIntersecting);
    }, { rootMargin: '-48px 0px 0px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="page-top">
      <div className="page-title" ref={row}>
        <div className="page-title-text">
          {!plain && <p>{above ?? gym?.name ?? '\u00a0'}</p>}
          <h1 className={title.length > 12 ? 'long' : undefined}>{title}</h1>
        </div>
        {me && <NotificationBell member={isMember} />}
        {!plain && me && (
          <button
            type="button" className="page-avatar" aria-label={t(isMember ? 'tabs.me' : 'tabs.more')}
            onClick={() => router.push(isMember ? '/member/me' : '/owner/more', 'none')}
          >
            <UserAvatar id={me.id} size={40} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
