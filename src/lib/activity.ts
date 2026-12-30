import type { TFunction } from 'i18next';
import type { Activity, ActivityKind } from '../data/types';
import { formatMMK, todayKey } from './dates';

/** "Who did what" filters: everything, the lines to check, or one kind of change. */
export type ActivityFilter = 'all' | 'flagged' | 'money' | 'days' | 'members';
export const ACTIVITY_FILTERS: ActivityFilter[] = ['all', 'flagged', 'money', 'days', 'members'];

const GROUP: Record<ActivityKind, Exclude<ActivityFilter, 'all' | 'flagged'>> = {
  payment: 'money', owedPaid: 'money', saleUndone: 'money', expenseAdded: 'money', expenseChanged: 'money',
  expenseDeleted: 'money', cashClose: 'money', ptUndone: 'days', pause: 'days', resume: 'days', guestIn: 'days',
  memberEdited: 'members', memberRemoved: 'members', passwordReset: 'members',
};
export const groupOf = (kind: ActivityKind) => GROUP[kind] ?? 'members';

/** Lines for this filter and person (null: everyone). */
export const filterActivity = (list: Activity[], filter: ActivityFilter, person: string | null) =>
  list.filter((a) => (filter === 'all' || (filter === 'flagged' ? a.flagged : groupOf(a.kind) === filter))
    && (person === null || a.actorId === person));

/** The people in a month's log, the most active first. */
export function activityPeople(list: Activity[]) {
  const seen = new Map<string, { id: string; name: string; count: number }>();
  for (const a of list) {
    if (!a.actorId) continue;
    const p = seen.get(a.actorId) ?? { id: a.actorId, name: a.actorName, count: 0 };
    p.count++;
    seen.set(a.actorId, p);
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Newest day first, each day's lines newest first. */
export function activityByDay(list: Activity[]) {
  const days = new Map<string, Activity[]>();
  for (const a of [...list].sort((x, y) => y.at.localeCompare(x.at))) {
    const day = todayKey(new Date(a.at));
    days.set(day, [...(days.get(day) ?? []), a]);
  }
  return [...days].map(([day, items]) => ({ day, items }));
}

/** Flagged lines in the last 7 days (today included). */
export const flaggedThisWeek = (list: Activity[]) => {
  const from = todayKey(new Date(Date.now() - 6 * 86_400_000));
  return list.filter((a) => a.flagged && todayKey(new Date(a.at)) >= from).length;
};

/** The time of day a line happened, like 14:05. */
export const activityTime = (a: Activity) => {
  const d = new Date(a.at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0;
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** What happened (the title) and its details, in the reader's words. */
export function activityWords(a: Activity, t: TFunction): { title: string; lines: string[] } {
  const d = a.detail;
  const member = a.memberName || t('activity.someone');
  const amount = formatMMK(a.amount ?? 0);
  const method = d.method ? t(`pay.${str(d.method)}`) : '';
  const category = d.category ? t(`expenses.cat.${str(d.category)}`) : '';
  switch (a.kind) {
    case 'payment': {
      const what = [
        d.months && t('activity.months', { count: num(d.months) }),
        d.lockerMonths && t('activity.locker', { count: num(d.lockerMonths) }),
        d.ptSessions && t('activity.pt', { count: num(d.ptSessions) }),
        d.family && t('activity.family'),
        method,
      ];
      const extra = [
        d.off && t('activity.off', { amount: formatMMK(num(d.off)) }),
        d.comeback && t('activity.comeback'),
        d.owed && t('activity.owes', { amount: formatMMK(num(d.owed)) }),
      ];
      return {
        title: t('activity.k.payment', { member, amount }),
        lines: [[...what, ...extra].filter(Boolean).join(' · '), d.price ? t('activity.priceIs', { amount: formatMMK(num(d.price)) }) : '']
          .filter(Boolean),
      };
    }
    case 'owedPaid':
      return { title: t('activity.k.owedPaid', { member, amount }), lines: [method].filter(Boolean) };
    case 'saleUndone':
      return { title: t('activity.k.saleUndone', { amount }), lines: [method] };
    case 'ptUndone':
      return { title: t('activity.k.ptUndone', { member }), lines: d.coach ? [t('activity.coach', { name: str(d.coach) })] : [] };
    case 'pause':
      return { title: t('activity.k.pause', { member, count: num(d.days) }), lines: d.reason ? [str(d.reason)] : [] };
    case 'resume':
      return { title: t('activity.k.resume', { member }), lines: [t('activity.daysBack', { count: num(d.days) })] };
    case 'memberEdited':
      return d.oldPhone !== undefined
        ? { title: t('activity.k.phone', { member }), lines: [`${str(d.oldPhone)} → ${str(d.newPhone)}`] }
        : { title: t('activity.k.renamed', { member }), lines: [`${str(d.oldName)} → ${str(d.newName)}`] };
    case 'memberRemoved':
      return {
        title: t('activity.k.memberRemoved', { member }),
        lines: [str(d.phone), num(d.payments) > 0 ? t('activity.hadPaid', { amount, count: num(d.payments) }) : ''].filter(Boolean),
      };
    case 'passwordReset':
      return { title: t('activity.k.passwordReset', { member }), lines: [] };
    case 'expenseAdded':
    case 'expenseDeleted':
    case 'expenseChanged':
      return {
        title: t(`activity.k.${a.kind}`, { what: category, amount }),
        lines: [
          d.oldAmount !== undefined ? t('activity.was', { amount: formatMMK(num(d.oldAmount)) }) : '',
          d.oldCategory ? t('activity.wasFor', { what: t(`expenses.cat.${str(d.oldCategory)}`) }) : '',
          d.drawer ? t('activity.fromDrawer') : '',
          str(d.note),
        ].filter(Boolean),
      };
    case 'guestIn':
      return { title: t('activity.k.guestIn', { guest: str(d.guest), member }), lines: [str(d.phone)].filter(Boolean) };
    case 'cashClose': {
      const diff = num(d.difference);
      return {
        title: t('activity.k.cashClose', { amount }),
        lines: [diff === 0 ? t('cash.matched') : t(diff < 0 ? 'cash.short' : 'cash.over', { amount: formatMMK(Math.abs(diff)) })],
      };
    }
    default:
      return { title: a.kind, lines: [] };
  }
}
