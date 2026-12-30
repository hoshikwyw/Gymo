/** Challenges and badges: which are running, a member's days so far and the badge icons. */
import type { BadgeIcon, Badge, Challenge, CheckIn } from '../data/types';
import { todayKey } from './dates';
import { bolt, flame, medal, star, trophy } from './icons';

export const BADGE_ICONS: BadgeIcon[] = ['medal', 'trophy', 'flame', 'star', 'bolt'];
export const ICON_OF: Record<BadgeIcon, string> = { medal, trophy, flame, star, bolt };

/** Quick goals on the form. */
export const GOALS = [8, 12, 16, 20];

const at = (key: string) => new Date(`${key}T12:00:00`);
const keyOf = (d: Date) => todayKey(d);

/** Days from one date key to another, both included. */
export const spanDays = (starts: string, ends: string) =>
  ends < starts ? 0 : Math.round((at(ends).getTime() - at(starts).getTime()) / 86_400_000) + 1;

export const runningChallenges = (list: Challenge[], today = todayKey()) =>
  list.filter((c) => c.starts <= today && today <= c.ends).sort((a, b) => a.ends.localeCompare(b.ends));
export const upcomingChallenges = (list: Challenge[], today = todayKey()) =>
  list.filter((c) => c.starts > today).sort((a, b) => a.starts.localeCompare(b.starts));
export const pastChallenges = (list: Challenge[], today = todayKey()) =>
  list.filter((c) => c.ends < today).sort((a, b) => b.ends.localeCompare(a.ends));

/** The days (not check-ins) a member came during a challenge. */
export const daysDone = (checkIns: CheckIn[], memberId: string, c: Challenge) =>
  new Set(checkIns.filter((x) => x.memberId === memberId).map((x) => keyOf(new Date(x.at))).filter((d) => d >= c.starts && d <= c.ends)).size;

/** Days left in a challenge, today included. */
export const daysLeft = (c: Challenge, today = todayKey()) => spanDays(today < c.starts ? c.starts : today, c.ends);

export const hasBadge = (badges: Badge[], challengeId: string, memberId: string) =>
  badges.some((b) => b.challengeId === challengeId && b.memberId === memberId);

/** This month (`offset` 0) or next month (1), as first and last day. */
export function monthRange(offset: number, now = new Date()) {
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1, 12);
  const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0, 12);
  return { starts: keyOf(first), ends: keyOf(last) };
}

/** The day a badge was earned, as a date key. */
export const earnedDay = (b: Badge) => keyOf(new Date(b.earnedAt));
