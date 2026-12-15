import { IonBadge } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { membershipStatus, type MembershipStatus } from '../lib/dates';

export const statusColor: Record<MembershipStatus, string> = {
  active: 'success',
  expiring: 'warning',
  expired: 'danger',
  none: 'medium',
};

/** Coloured pill for a membership: Active / Expiring / Expired / Not paid. */
export default function StatusBadge({ end, slot }: { end?: string | null; slot?: string }) {
  const { t } = useTranslation();
  const status = membershipStatus(end);
  return (
    <IonBadge slot={slot} color={statusColor[status]}>
      {t(`status.${status}`)}
    </IonBadge>
  );
}
