import { IonButton, IonIcon } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useGym } from '../data/queries';
import { storeRules } from '../native';
import { hourglass, lock } from '../lib/icons';
import { needsReminder, subscriptionState } from '../lib/subscription';

/**
 * The Gymo plan at the top of the home page. The owner sees it when the end is near, late or
 * locked, with a button to pay (in the phone apps, a button to see the plan: see storeRules). Staff and members only see it when the gym is read-only, so they
 * know why nothing saves.
 */
export default function SubscriptionBanner({ who }: { who: 'owner' | 'staff' | 'member' }) {
  const { t } = useTranslation();
  const { data: gym } = useGym();
  if (!gym?.paidUntil) return null;
  const state = subscriptionState(gym);
  if (who !== 'owner' ? state.status !== 'locked' : !needsReminder(state)) return null;

  const text = who === 'staff' ? t('sub.banner.staffLocked')
    : who === 'member' ? t('sub.banner.memberLocked')
      : storeRules && state.status === 'grace' ? t('sub.store.bannerGrace', { count: state.daysLeft })
        : storeRules && state.status === 'locked' ? t('sub.store.bannerLocked')
          : t(`sub.banner.${state.status}`, { count: state.daysLeft });
  const urgent = state.status === 'grace' || state.status === 'locked';

  return (
    <div className={`sub-banner sub-${state.status}`} role={urgent ? 'alert' : 'status'}>
      <IonIcon icon={state.status === 'locked' ? lock : hourglass} aria-hidden="true" />
      <div>
        <p>{text}</p>
        {who === 'owner' && (
          <IonButton size="small" color={state.status === 'locked' ? 'danger' : 'primary'} routerLink="/owner/more/subscription">
            {t(urgent && !storeRules ? 'sub.banner.pay' : 'sub.banner.open')}
          </IonButton>
        )}
      </div>
    </div>
  );
}
