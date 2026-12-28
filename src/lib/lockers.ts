/**
 * Locker rental. The owner adds numbered lockers and sets one monthly price; the front desk rents a free
 * locker to a member for some months, extends it or takes it back. A rental runs from its first to its
 * last day (inclusive); extending adds a rental from the day after. A locker is free once all of a
 * member's rentals of it have passed or were taken back.
 */
import { addDays, addMonths, todayKey } from './dates';
import type { Locker, LockerRental } from '../data/types';

/** How many months the desk can rent a locker for at once. */
export const LOCKER_MONTHS = [1, 3, 6, 12] as const;
/** A taken locker shows as ending soon this many days before its last day. */
export const ENDING_SOON_DAYS = 7;

/** The last day (yyyy-mm-dd) of a rental of `months` months from `from`. */
export const rentalUntil = (from: string, months: number) => todayKey(addDays(addMonths(new Date(`${from}T12:00:00`), months), -1));

/** The day after `day` (yyyy-mm-dd). */
export const nextDay = (day: string) => todayKey(addDays(new Date(`${day}T12:00:00`), 1));

/** Lockers in the order people count them: 2 before 10, A1 before A2. */
export const sortLockers = (lockers: Locker[]) =>
  [...lockers].sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true, sensitivity: 'base' }));

export type LockerState = 'free' | 'taken' | 'ending';
export interface LockerView {
  locker: Locker;
  state: LockerState;
  /** While taken: the rental running today, the member and the last day of all their rentals of it. */
  rental?: LockerRental;
  memberId?: string;
  lastDay?: string;
}

/** Rentals not taken back that are still running or still to come. */
export const liveRentals = (rentals: LockerRental[], today = todayKey()) =>
  rentals.filter((r) => !r.endedAt && r.until >= today);

/** Each locker with who has it, if anyone, today. */
export function lockerViews(lockers: Locker[], rentals: LockerRental[], today = todayKey()): LockerView[] {
  const live = liveRentals(rentals, today);
  return sortLockers(lockers.filter((l) => l.active)).map((locker) => {
    const rental = live.find((r) => r.lockerId === locker.id && r.fromDate <= today);
    if (!rental) return { locker, state: 'free' };
    const lastDay = live.filter((r) => r.lockerId === locker.id && r.memberId === rental.memberId)
      .reduce((max, r) => (r.until > max ? r.until : max), rental.until);
    const soon = todayKey(addDays(new Date(`${today}T12:00:00`), ENDING_SOON_DAYS));
    return { locker, state: lastDay <= soon ? 'ending' : 'taken', rental, memberId: rental.memberId, lastDay };
  });
}

/** A member's lockers today: number and last day, soonest first. */
export function memberLockers(lockers: Locker[], rentals: LockerRental[], memberId: string, today = todayKey()) {
  return lockerViews(lockers, rentals, today).filter((v) => v.memberId === memberId)
    .map((v) => ({ locker: v.locker, rental: v.rental!, lastDay: v.lastDay! }))
    .sort((a, b) => a.lastDay.localeCompare(b.lastDay));
}

/**
 * The locker numbers in what the owner typed: "1-20", "A1-A10, B1-B5", "25 26". A range keeps the
 * letters in front and counts the number (zeros in front kept: 01-10). Null when it cannot be read or
 * is more than 200 lockers.
 */
export function parseLockerNumbers(text: string): string[] | null {
  const out: string[] = [];
  for (const part of text.split(/[,\s،၊]+/).filter(Boolean)) {
    const range = /^([A-Za-z]*)(\d+)-([A-Za-z]*)(\d+)$/.exec(part);
    if (range) {
      const [, p1, a, p2, b] = range;
      if (p2 && p2.toUpperCase() !== p1.toUpperCase()) return null;
      const from = Number(a);
      const to = Number(b);
      if (to < from || to - from >= 200) return null;
      const width = a.startsWith('0') ? a.length : 0;
      for (let n = from; n <= to; n++) out.push(`${p1}${String(n).padStart(width, '0')}`);
    } else {
      out.push(part);
    }
    if (out.length > 200) return null;
  }
  if (out.length === 0 || out.some((n) => n.length > 10)) return null;
  return out;
}
