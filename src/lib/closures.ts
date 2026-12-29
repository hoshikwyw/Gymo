/** Gym closed days: which are coming up, how long they are and who gets days added. */
import type { ClosureKind, GymClosure, User } from '../data/types';
import { addDays, formatWeekdayDate, todayKey } from './dates';

export const CLOSURE_KINDS: ClosureKind[] = ['holiday', 'power', 'repairs', 'other'];

/** The most days one closure can have, like the database. */
export const MAX_CLOSURE_DAYS = 31;

const DAY = 86_400_000;
const at = (key: string) => new Date(`${key}T12:00:00`);

/** Days from one date key to another, both included (0 if they are the wrong way round). */
export const spanDays = (starts: string, ends: string) =>
  !starts || !ends || ends < starts ? 0 : Math.round((at(ends).getTime() - at(starts).getTime()) / DAY) + 1;

/** Closures not over yet, soonest first. */
export const currentClosures = (list: GymClosure[], today = todayKey()) =>
  list.filter((c) => c.ends >= today).sort((a, b) => a.starts.localeCompare(b.starts));

/** Closures that are over, latest first. */
export const pastClosures = (list: GymClosure[], today = todayKey()) =>
  list.filter((c) => c.ends < today).sort((a, b) => b.starts.localeCompare(a.starts));

/** The closure going on now or starting within `within` days, for the cards on Today and Home. */
export function nextClosure(list: GymClosure[], within = 14, today = todayKey()) {
  const until = todayKey(addDays(at(today), within));
  return currentClosures(list, today).find((c) => c.starts <= until);
}

export const isOngoing = (c: GymClosure, today = todayKey()) => c.starts <= today && today <= c.ends;

/** Whether a new closure would overlap one the gym already has. */
export const overlaps = (list: GymClosure[], starts: string, ends: string) =>
  list.some((c) => c.starts <= ends && c.ends >= starts);

/**
 * Before the owner saves: about how many members get days, and the most days one gets. Paused days
 * are not taken off here, so the real numbers can be a little lower.
 */
export function closurePreview(members: User[], starts: string, ends: string) {
  const span = spanDays(starts, ends);
  let count = 0;
  let most = 0;
  if (span === 0) return { members: 0, days: 0 };
  for (const m of members) {
    if (!m.membershipEnd) continue;
    const end = todayKey(new Date(m.membershipEnd));
    if (end < starts) continue;
    count += 1;
    most = Math.max(most, Math.min(span, spanDays(starts, end < ends ? end : ends)));
  }
  return { members: count, days: most };
}

/** "Mon 13 Apr" or "Mon 13 Apr – Thu 16 Apr". */
export const formatRange = (c: { starts: string; ends: string }, lang: string) => c.starts === c.ends
  ? formatWeekdayDate(at(c.starts), lang)
  : `${formatWeekdayDate(at(c.starts), lang)} – ${formatWeekdayDate(at(c.ends), lang)}`;

/** The day after a closure, when the gym opens again. */
export const reopensOn = (c: GymClosure, lang: string) => formatWeekdayDate(addDays(at(c.ends), 1), lang);

/** The days in total all members got from a closure. */
export const daysGiven = (c: GymClosure) => c.extensions.reduce((s, e) => s + e.days, 0);

/** The date key `n` days from today. */
export const dayFromToday = (n: number) => todayKey(addDays(new Date(), n));
