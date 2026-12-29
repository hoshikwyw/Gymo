/**
 * The attendance leaderboard: members by the days they came to the gym this week (from Monday), this
 * month or this year. A day counts once, however many times they checked in.
 */
import { addDays, todayKey } from './dates';

export type LeaderboardPeriod = 'week' | 'month' | 'year';
export const LEADERBOARD_PERIODS: LeaderboardPeriod[] = ['week', 'month', 'year'];

/** The first day (yyyy-mm-dd) of the period that includes `now`. */
export function periodStart(period: LeaderboardPeriod, now = new Date()) {
  if (period === 'year') return `${now.getFullYear()}-01-01`;
  if (period === 'month') return todayKey(now).slice(0, 8) + '01';
  return todayKey(addDays(now, -((now.getDay() + 6) % 7)));
}
