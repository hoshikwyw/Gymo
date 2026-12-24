import type { TFunction } from 'i18next';
import i18n from '../i18n';

const DAY = 24 * 60 * 60 * 1000;

export const todayKey = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
/** The month (yyyy-mm) `by` months after `month`. */
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  return todayKey(new Date(y, m - 1 + by, 1)).slice(0, 7);
};

export const addMonths = (d: Date, n: number) => {
  const r = new Date(d);
  r.setMonth(r.getMonth() + n);
  return r;
};

/** Whole days from today until `iso` (negative when it has passed). */
export const daysLeft = (iso?: string | null) => {
  if (!iso) return -Infinity;
  const start = new Date(todayKey()).getTime();
  const end = new Date(todayKey(new Date(iso))).getTime();
  return Math.round((end - start) / DAY);
};

export type MembershipStatus = 'active' | 'paused' | 'expiring' | 'expired' | 'none';

/** Whether the membership is on hold today (pausedUntil is the last paused day). */
export const isPaused = (pausedUntil?: string | null) => !!pausedUntil && pausedUntil >= todayKey();

export const membershipStatus = (iso?: string | null, pausedUntil?: string | null): MembershipStatus => {
  if (!iso) return 'none';
  const left = daysLeft(iso);
  if (left < 0) return 'expired';
  if (isPaused(pausedUntil)) return 'paused';
  if (left <= 7) return 'expiring';
  return 'active';
};

/**
 * Burmese month names. Browsers and Android WebViews often have no Burmese date data and fall
 * back to English, so Burmese dates are built from these.
 */
export const MY_MONTHS = ['ဇန်နဝါရီ', 'ဖေဖော်ဝါရီ', 'မတ်', 'ဧပြီ', 'မေ', 'ဇွန်', 'ဇူလိုင်', 'ဩဂုတ်', 'စက်တင်ဘာ', 'အောက်တိုဘာ', 'နိုဝင်ဘာ', 'ဒီဇင်ဘာ'];
export const MY_WEEKDAYS = ['တနင်္ဂနွေ', 'တနင်္လာ', 'အင်္ဂါ', 'ဗုဒ္ဓဟူး', 'ကြာသပတေး', 'သောကြာ', 'စနေ'];

/** "16 Dec 2026" / "16 ဒီဇင်ဘာ 2026" */
export const formatDate = (iso: string, lang: string) => {
  const d = new Date(iso);
  if (lang === 'my') return `${d.getDate()} ${MY_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** "16 Dec" / "16 ဒီဇင်ဘာ", for chart labels. */
/** A yyyy-mm-dd day key, read as noon local time so no time zone can move it to another date. */
export const formatDay = (key: string, lang: string) => formatDate(`${key}T12:00:00`, lang);

export const formatDayMonth = (d: Date, lang: string) =>
  lang === 'my' ? `${d.getDate()} ${MY_MONTHS[d.getMonth()]}` : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** "Wed 16 Dec" / "ဗုဒ္ဓဟူး 16 ဒီဇင်ဘာ" */
export const formatWeekdayDate = (d: Date, lang: string) =>
  lang === 'my'
    ? `${MY_WEEKDAYS[d.getDay()]} ${d.getDate()} ${MY_MONTHS[d.getMonth()]}`
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** "December 2026" / "ဒီဇင်ဘာ 2026" */
export const formatMonth = (d: Date, lang: string) =>
  lang === 'my' ? `${MY_MONTHS[d.getMonth()]} ${d.getFullYear()}` : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/**
 * "just now" / "5 minutes ago" / "yesterday" / "3 days ago", then a date after a week.
 * Built from our own translations: browsers and Android WebViews often lack Burmese relative-time data.
 */
export const timeAgo = (iso: string) => {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return i18n.t('time.justNow');
  if (mins < 60) return i18n.t('time.minutesAgo', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return i18n.t('time.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return i18n.t('time.yesterday');
  if (days < 7) return i18n.t('time.daysAgo', { count: days });
  return formatDate(iso, i18n.language);
};

export const formatMMK = (n: number) => `${n.toLocaleString('en-US')} Ks`;

/** "12 days left" / "Ends today" / "Expired 3 days ago" / "Not paid". `t` is i18next's translate function. */
/** "1 month" / "3 months". */
export const monthsText = (months: number) =>
  months === 1 ? i18n.t('members.month') : i18n.t('members.months', { count: months });

export const membershipText = (t: TFunction, iso?: string | null) => {
  if (!iso) return t('status.none');
  const left = daysLeft(iso);
  if (left > 0) return t('dashboard.daysLeft', { count: left });
  if (left === 0) return t('dashboard.endsToday');
  return t('dashboard.expiredAgo', { count: -left });
};

/** The seven yyyy-mm-dd keys of the current week, Monday first. */
export const thisWeekKeys = (now = new Date()) => {
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => todayKey(addDays(monday, i)));
};

/** Visits a week needed to keep a streak going. Two, not seven: rest days are part of training. */
export const STREAK_VISITS = 2;

/**
 * Weeks in a row (Monday to Sunday) with at least STREAK_VISITS gym visits.
 * The current week only adds to the streak once it reaches the target, and never breaks it while it is still running.
 */
export const weekStreak = (visitIsos: string[], now = new Date()) => {
  const perWeek = new Map<string, number>();
  for (const iso of visitIsos) {
    const week = thisWeekKeys(new Date(iso))[0];
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
  }
  const monday = new Date(`${thisWeekKeys(now)[0]}T12:00:00`);
  const thisWeek = perWeek.get(todayKey(monday)) ?? 0;
  let weeks = thisWeek >= STREAK_VISITS ? 1 : 0;
  for (let back = 1; (perWeek.get(todayKey(addDays(monday, -7 * back))) ?? 0) >= STREAK_VISITS; back++) weeks++;
  return { weeks, thisWeek };
};
