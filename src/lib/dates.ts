import type { TFunction } from 'i18next';

const DAY = 24 * 60 * 60 * 1000;

export const todayKey = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);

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

export type MembershipStatus = 'active' | 'expiring' | 'expired' | 'none';

export const membershipStatus = (iso?: string | null): MembershipStatus => {
  if (!iso) return 'none';
  const left = daysLeft(iso);
  if (left < 0) return 'expired';
  if (left <= 7) return 'expiring';
  return 'active';
};

export const formatDate = (iso: string, lang: string) =>
  new Date(iso).toLocaleDateString(lang === 'my' ? 'my-MM' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export const timeAgo = (iso: string, lang: string) => {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang === 'my' ? 'my' : 'en', { numeric: 'auto' });
  if (diff < 60) return rtf.format(0, 'second');
  if (diff < 3600) return rtf.format(-Math.floor(diff / 60), 'minute');
  if (diff < 86400) return rtf.format(-Math.floor(diff / 3600), 'hour');
  return rtf.format(-Math.floor(diff / 86400), 'day');
};

export const formatMMK = (n: number) => `${n.toLocaleString('en-US')} Ks`;

/** "12 days left" / "Ends today" / "Expired 3 days ago" / "Not paid". `t` is i18next's translate function. */
export const membershipText = (t: TFunction, iso?: string | null) => {
  if (!iso) return t('status.none');
  const left = daysLeft(iso);
  if (left > 0) return t('dashboard.daysLeft', { count: left });
  if (left === 0) return t('dashboard.endsToday');
  return t('dashboard.expiredAgo', { count: -left });
};
