/** Leads and enquiries: who to call today, and how many who asked became members. */
import type { Lead, LeadSource } from '../data/types';
import i18n from '../i18n';
import { addDays, formatDayMonth, todayKey } from './dates';

export const LEAD_SOURCES: LeadSource[] = ['walkin', 'phone', 'facebook', 'viber', 'friend', 'other'];

/** Quick follow-up days on the form and after a call: tomorrow, in 3 days, in a week. */
export const FOLLOW_UP_DAYS = [1, 3, 7];

export const dayFromToday = (n: number) => todayKey(addDays(new Date(), n));

export const isOpen = (l: Lead) => l.status === 'new' || l.status === 'contacted';

/** Open leads to call today or earlier, the longest waiting first. */
export const dueLeads = (list: Lead[], today = todayKey()) =>
  list.filter((l) => isOpen(l) && l.followUp && l.followUp <= today).sort((a, b) => a.followUp!.localeCompare(b.followUp!));

/** Open leads not due yet: the soonest follow-up first, those without a day last. */
export const laterLeads = (list: Lead[], today = todayKey()) =>
  list.filter((l) => isOpen(l) && !(l.followUp && l.followUp <= today))
    .sort((a, b) => (a.followUp ?? '9999').localeCompare(b.followUp ?? '9999') || b.createdAt.localeCompare(a.createdAt));

/** Joined or not interested, latest first. */
export const closedLeads = (list: Lead[]) =>
  list.filter((l) => !isOpen(l)).sort((a, b) => (b.closedAt ?? b.createdAt).localeCompare(a.closedAt ?? a.createdAt));

/**
 * One month (YYYY-MM): how many asked, how many of them joined (whenever they did), and the
 * sources with the most first.
 */
export function leadMonth(list: Lead[], month: string) {
  const asked = list.filter((l) => todayKey(new Date(l.createdAt)).startsWith(month));
  const joined = asked.filter((l) => l.status === 'joined').length;
  const bySource = LEAD_SOURCES
    .map((source) => {
      const of = asked.filter((l) => l.source === source);
      return { source, asked: of.length, joined: of.filter((l) => l.status === 'joined').length };
    })
    .filter((s) => s.asked > 0)
    .sort((a, b) => b.asked - a.asked || b.joined - a.joined);
  return { asked: asked.length, joined, rate: asked.length ? Math.round((joined / asked.length) * 100) : 0, bySource };
}

/** "Call today", "Call since 3 Jan" or "Call 9 Jan" for an open lead with a day; else its status. */
export function leadWhen(l: Lead, lang: string) {
  const t = i18n.t.bind(i18n);
  if (!isOpen(l)) return t(`leads.status.${l.status}`);
  if (!l.followUp) return t(`leads.status.${l.status}`);
  const today = todayKey();
  return l.followUp === today ? t('leads.callToday')
    : l.followUp < today ? t('leads.callLate', { date: formatDayMonth(new Date(`${l.followUp}T12:00:00`), lang) })
    : t('leads.callOn', { date: formatDayMonth(new Date(`${l.followUp}T12:00:00`), lang) });
}
