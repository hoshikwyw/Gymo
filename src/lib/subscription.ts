/**
 * The gym's Gymo subscription. Must match private.gym_status() in the database:
 *   trial / active  until paidUntil
 *   grace           GRACE_DAYS more: everything still works, the owner is reminded
 *   locked          read-only: nothing new can be recorded, nothing is deleted, export still works
 */
import type { Gym, SubscriptionPayment } from '../data/types';

export const GRACE_DAYS = 7;
/** How many days before the end the owner starts being reminded. */
export const REMIND_DAYS = 7;
export const MONTH_OPTIONS = [1, 3, 6, 12] as const;

export type SubscriptionStatus = 'trial' | 'active' | 'grace' | 'locked';

const DAY = 24 * 60 * 60 * 1000;

export function subscriptionState(gym: Pick<Gym, 'onTrial' | 'paidUntil'>, now = new Date()) {
  const end = new Date(gym.paidUntil).getTime();
  const lockAt = end + GRACE_DAYS * DAY;
  const t = now.getTime();
  const status: SubscriptionStatus = t < end ? (gym.onTrial ? 'trial' : 'active') : t < lockAt ? 'grace' : 'locked';
  return {
    status,
    /** Whole days until the paid time ends (trial or active), or until the gym locks (grace). */
    daysLeft: Math.max(0, Math.ceil(((status === 'grace' ? lockAt : end) - t) / DAY)),
    lockDate: new Date(lockAt).toISOString(),
  };
}

export const subStatusColor: Record<SubscriptionStatus, string> = {
  trial: 'tertiary', active: 'success', grace: 'warning', locked: 'danger',
};

/** A new payment adds its months from here: the paid end, or today when that has passed. */
export const renewFrom = (gym: Pick<Gym, 'paidUntil'>, now = new Date()) =>
  new Date(Math.max(new Date(gym.paidUntil).getTime(), now.getTime()));

/** Ks Gymo confirmed this calendar month. */
export const confirmedThisMonth = (payments: SubscriptionPayment[], now = new Date()) =>
  payments
    .filter((p) => p.status === 'approved' && p.decidedAt && new Date(p.decidedAt).getMonth() === now.getMonth()
      && new Date(p.decidedAt).getFullYear() === now.getFullYear())
    .reduce((sum, p) => sum + p.amount, 0);

/** Whether the owner should see a reminder: the end is near, or already passed. */
export const needsReminder = (s: ReturnType<typeof subscriptionState>) =>
  s.status === 'grace' || s.status === 'locked' || s.daysLeft <= REMIND_DAYS;
