import { IonBadge } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { membershipStatus, type MembershipStatus } from '../lib/dates';

export const statusColor: Record<MembershipStatus, string> = {
  active: 'success',
  paused: 'tertiary',
  expiring: 'warning',
  expired: 'danger',
  none: 'medium',
};

/** Coloured pill for a membership: Active / Paused / Expiring / Expired / Not paid. */
export default function StatusBadge({ end, pausedUntil, slot }: { end?: string | null; pausedUntil?: string | null; slot?: string }) {
  const { t } = useTranslation();
  const status = membershipStatus(end, pausedUntil);
  return (
    <IonBadge slot={slot} color={statusColor[status]}>
      {t(`status.${status}`)}
    </IonBadge>
  );
}
