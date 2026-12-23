/**
 * The Gymo admin dashboard's numbers, worked out from the gym list the console already loads.
 * Pure functions, so the same numbers come out for the demo and for Supabase.
 */
import type { AdminGym, PlanId, SubscriptionPlan } from '@gymo/data/types';
import { REMIND_DAYS, subscriptionState, type SubscriptionStatus } from '@gymo/lib/subscription';

const DAY = 24 * 60 * 60 * 1000;
/** A gym with no check-in for this many days may have stopped using Gymo. */
export const QUIET_DAYS = 14;
/** A new gym gets this long to record its first check-in before it counts as quiet. */
const QUIET_NEW_DAYS = 7;
/** Share of the plan's member limit at which the owner may need the next plan. */
export const NEAR_LIMIT = 0.9;
/** How many items each attention list shows before "Show all". */
export const ATTENTION_SHOWN = 5;

/** Gyms that need a call: paying late, paid time ending, no check-ins, or close to the plan's limit. */
export type Attention =
  | { kind: 'late'; gym: AdminGym; status: 'grace' | 'locked'; days: number }
  | { kind: 'ending'; gym: AdminGym; trial: boolean; days: number }
  | { kind: 'quiet'; gym: AdminGym; days: number; never: boolean }
  | { kind: 'limit'; gym: AdminGym; limit: number; next?: PlanId };

export interface PlatformOverview {
  /** Gyms in each state. */
  status: Record<SubscriptionStatus, number>;
  /** Gyms that pay (not on the free trial) and are not read-only. */
  paying: number;
  /** Ks a month those gyms' plans are worth. */
  monthly: number;
  /** The part of `monthly` from gyms that are late. */
  monthlyLate: number;
  /** Paying gyms on each plan. */
  byPlan: Record<PlanId, number>;
  newThisMonth: number;
  /** Paid at least once, out of the gyms whose free trial is over. Null before any trial ended. */
  conversion: { paid: number; ended: number; rate: number } | null;
  late: Attention[];
  ending: Attention[];
  quiet: Attention[];
  limit: Attention[];
}

const daysBetween = (from: number, to: number) => Math.max(0, Math.floor((to - from) / DAY));

export function platformOverview(gyms: AdminGym[], plans: SubscriptionPlan[], now = new Date()): PlatformOverview {
  const t = now.getTime();
  const price = (id: PlanId) => plans.find((p) => p.id === id)?.price ?? 0;
  const status: Record<SubscriptionStatus, number> = { trial: 0, active: 0, grace: 0, locked: 0 };
  const byPlan: Record<PlanId, number> = { starter: 0, growth: 0, multi: 0 };
  let paying = 0;
  let monthly = 0;
  let monthlyLate = 0;
  let newThisMonth = 0;
  let paid = 0;
  let unpaidEnded = 0;
  const late: Attention[] = [];
  const ending: Attention[] = [];
  const quiet: Attention[] = [];
  const limit: Attention[] = [];

  for (const gym of gyms) {
    const s = subscriptionState(gym, now);
    status[s.status] += 1;
    const created = new Date(gym.createdAt);
    if (created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth()) newThisMonth += 1;

    // Once Gymo confirms a payment the gym is no longer on the trial.
    if (!gym.onTrial) paid += 1;
    else if (s.status === 'grace' || s.status === 'locked') unpaidEnded += 1;

    if (!gym.onTrial && (s.status === 'active' || s.status === 'grace')) {
      paying += 1;
      monthly += price(gym.plan);
      byPlan[gym.plan] += 1;
      if (s.status === 'grace') monthlyLate += price(gym.plan);
    }

    if (s.status === 'grace') late.push({ kind: 'late', gym, status: 'grace', days: s.daysLeft });
    if (s.status === 'locked') late.push({ kind: 'late', gym, status: 'locked', days: daysBetween(new Date(s.lockDate).getTime(), t) });
    if ((s.status === 'trial' || s.status === 'active') && s.daysLeft <= REMIND_DAYS) {
      ending.push({ kind: 'ending', gym, trial: s.status === 'trial', days: s.daysLeft });
    }

    if (s.status !== 'locked') {
      if (gym.lastCheckIn) {
        const days = daysBetween(new Date(gym.lastCheckIn).getTime(), t);
        if (days >= QUIET_DAYS) quiet.push({ kind: 'quiet', gym, days, never: false });
      } else {
        const days = daysBetween(created.getTime(), t);
        if (days >= QUIET_NEW_DAYS) quiet.push({ kind: 'quiet', gym, days, never: true });
      }
    }

    const plan = plans.find((p) => p.id === gym.plan);
    if (plan?.memberLimit && s.status !== 'locked' && gym.activeMembers >= plan.memberLimit * NEAR_LIMIT) {
      const next = plans
        .filter((p) => p.memberLimit === null || p.memberLimit > plan.memberLimit!)
        .sort((a, b) => a.price - b.price)[0];
      limit.push({ kind: 'limit', gym, limit: plan.memberLimit, next: next?.id });
    }
  }

  const ended = paid + unpaidEnded;
  const byDays = (a: Attention, b: Attention) => ('days' in a && 'days' in b ? a.days - b.days : 0);
  return {
    status, paying, monthly, monthlyLate, byPlan, newThisMonth,
    conversion: ended > 0 ? { paid, ended, rate: paid / ended } : null,
    // Gyms about to lock first, then the ones locked longest ago last.
    late: late.sort((a, b) => {
      if (a.kind !== 'late' || b.kind !== 'late') return 0;
      return a.status !== b.status ? (a.status === 'grace' ? -1 : 1) : a.days - b.days;
    }),
    ending: ending.sort(byDays),
    quiet: quiet.sort((a, b) => -byDays(a, b)),
    limit: limit.sort((a, b) => b.gym.activeMembers - a.gym.activeMembers),
  };
}

/** "250k", "1.2M": short enough for a chart's axis. */
export const shortKs = (n: number) => {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(0)}k`;
  return String(n);
};
