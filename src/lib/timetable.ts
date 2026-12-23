import type { GymClass, WeekHours } from '../data/types';
import { MY_WEEKDAYS, addDays, todayKey } from './dates';

/** 1 = Monday … 7 = Sunday, like the timetable. */
export const isoWeekday = (d = new Date()) => ((d.getDay() + 6) % 7) + 1;

/** Monday first, as gyms write their timetable. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

/** "Wednesday" / "Wed" / "ဗုဒ္ဓဟူး". */
export function weekdayName(weekday: number, lang: string, short = false) {
  if (lang === 'my') return MY_WEEKDAYS[weekday % 7];
  // 2024-01-01 was a Monday.
  return new Date(2024, 0, weekday).toLocaleDateString('en-GB', { weekday: short ? 'short' : 'long' });
}

export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const toHHMM = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Burmese says the part of the day instead of AM/PM. */
const myPeriod = (h: number) => (h < 12 ? 'မနက်' : h < 16 ? 'နေ့လယ်' : h < 19 ? 'ညနေ' : 'ည');

/** "6:00 PM" / "ညနေ 6:00". */
export function formatClock(hhmm: string, lang: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(m).padStart(2, '0');
  return lang === 'my' ? `${myPeriod(h)} ${h12}:${mm}` : `${h12}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
}

/** The day's classes, earliest first. */
export const classesOn = (classes: GymClass[], weekday: number) =>
  classes.filter((c) => c.weekday === weekday).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

export type ClassState = 'done' | 'now' | 'later';

/** Whether a class today has finished, is on now, or is still to come. */
export function classState(c: GymClass, now = new Date()): ClassState {
  const t = now.getHours() * 60 + now.getMinutes();
  const start = minutesOf(c.startsAt);
  if (t >= start + c.minutes) return 'done';
  return t >= start ? 'now' : 'later';
}

/** The front desk can mark who came from half an hour before a session (`date`, yyyy-mm-dd) on. */
export function canMarkClass(c: GymClass, date: string, now = new Date()) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (date !== today) return date < today;
  return now.getHours() * 60 + now.getMinutes() >= minutesOf(c.startsAt) - 30;
}

export type GymState =
  | { kind: 'open'; until: string }
  | { kind: 'later'; opens: string } // opens later today
  | { kind: 'closed' }; // closed for the rest of today

/** Open now? Null when the owner has not set opening hours. */
export function gymState(hours: WeekHours | null | undefined, now = new Date()): GymState | null {
  if (!hours) return null;
  const today = hours[isoWeekday(now) - 1];
  if (!today) return { kind: 'closed' };
  const t = now.getHours() * 60 + now.getMinutes();
  if (t < minutesOf(today.open)) return { kind: 'later', opens: today.open };
  if (t < minutesOf(today.close)) return { kind: 'open', until: today.close };
  return { kind: 'closed' };
}

/** The day ("YYYY-MM-DD") of the next session on a weekday: today, or within the next 6 days. */
export const nextDateOn = (weekday: number, now = new Date()) =>
  todayKey(addDays(now, (weekday - isoWeekday(now) + 7) % 7));

/** Each class must fit in the day; also used to check the owner's form. */
export const classEnd = (c: Pick<GymClass, 'startsAt' | 'minutes'>) => toHHMM(minutesOf(c.startsAt) + c.minutes);
