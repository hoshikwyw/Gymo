/**
 * Birthdays and milestones: which members to celebrate around today, and the greeting. The same rules as
 * private.occasions() in supabase/migrations/20270123000000_birthdays.sql: birthdays and anniversaries
 * of the first membership payment from 2 days ago to 7 days ahead, and visit milestones reached in the
 * last 7 days. A 29 February birthday is kept on 28 February in other years.
 */
import type { Celebration, CheckIn, Gym, OccasionKind, Payment, User } from '../data/types';
import i18n, { type Lang } from '../i18n';
import { addDays, MY_MONTHS, todayKey } from './dates';

export const VISIT_MILESTONES = [50, 100, 250, 500, 1000];

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The days in a month (February: 29, a birthday can be on the 29th). */
export const daysInMonth = (month: number) => (month === 2 ? 29 : [4, 6, 9, 11].includes(month) ? 30 : 31);

/** Whether a member's birthday falls on `key` (YYYY-MM-DD). */
export function birthdayOn(member: Pick<User, 'birthMonth' | 'birthDay'>, key: string) {
  if (!member.birthMonth || !member.birthDay) return false;
  const [y, m, d] = key.split('-').map(Number);
  const day = member.birthMonth === 2 && member.birthDay === 29 && !isLeap(y) ? 28 : member.birthDay;
  return m === member.birthMonth && d === day;
}

/** "12 March" / "12 မတ်" */
export function birthdayText(member: Pick<User, 'birthMonth' | 'birthDay'>, lang: string) {
  if (!member.birthMonth || !member.birthDay) return '';
  const month = lang === 'my' ? MY_MONTHS[member.birthMonth - 1]
    : new Date(2000, member.birthMonth - 1, 1).toLocaleDateString('en-GB', { month: 'long' });
  return `${member.birthDay} ${month}`;
}

/** The demo's version of private.occasions(): the gym's occasions around `now`, by day. */
export function findOccasions(members: User[], checkIns: CheckIn[], payments: Payment[], now = new Date()): Celebration[] {
  const today = todayKey(now);
  const days = Array.from({ length: 10 }, (_, i) => todayKey(addDays(now, i - 2)));
  const out: Celebration[] = [];
  for (const m of members) {
    if (m.role !== 'member') continue;
    for (const day of days) if (birthdayOn(m, day)) out.push({ memberId: m.id, kind: 'birthday', value: Number(day.slice(0, 4)), onDate: day });

    const visits = checkIns.filter((c) => c.memberId === m.id).map((c) => c.at).sort();
    const weekAgo = todayKey(addDays(now, -7));
    for (const n of VISIT_MILESTONES) {
      const at = visits[n - 1];
      if (at && todayKey(new Date(at)) >= weekAgo && todayKey(new Date(at)) <= today) {
        out.push({ memberId: m.id, kind: 'visits', value: n, onDate: todayKey(new Date(at)) });
      }
    }

    const first = payments.filter((p) => p.memberId === m.id && p.months != null).map((p) => todayKey(new Date(p.paidAt))).sort()[0];
    if (first) {
      for (const day of days) {
        const years = Number(day.slice(0, 4)) - Number(first.slice(0, 4));
        if (years > 0 && day.slice(5) === first.slice(5)) out.push({ memberId: m.id, kind: 'anniversary', value: years, onDate: day });
      }
    }
  }
  return out.sort((a, b) => a.onDate.localeCompare(b.onDate) || a.kind.localeCompare(b.kind));
}

/** What it is, in words: "Birthday", "100 visits", "1 year as a member". */
export function occasionTitle(kind: OccasionKind, value: number, lang?: Lang) {
  const t = lang ? i18n.getFixedT(lang) : i18n.t;
  if (kind === 'birthday') return t('celebrate.birthday');
  if (kind === 'visits') return t('celebrate.visits', { count: value });
  return t('celebrate.years', { count: value });
}

/** When, from today: "Today", "Tomorrow", "In 3 days", "Yesterday", "2 days ago". */
export function whenText(onDate: string, now = new Date()) {
  const diff = Math.round((new Date(`${onDate}T12:00:00`).getTime() - new Date(`${todayKey(now)}T12:00:00`).getTime()) / 86_400_000);
  if (diff === 0) return i18n.t('celebrate.today');
  if (diff === 1) return i18n.t('celebrate.tomorrow');
  if (diff === -1) return i18n.t('celebrate.yesterday');
  return diff > 0 ? i18n.t('celebrate.inDays', { count: diff }) : i18n.t('celebrate.daysAgo', { count: -diff });
}

/** The greeting in `lang`, for the member: hello, the wish for the occasion, the gift if given, the gym. */
export function greetingText(member: User, gym: Gym, c: Pick<Celebration, 'kind' | 'value'>, lang: Lang, giftDays = 0) {
  const t = i18n.getFixedT(lang);
  return [
    t('reminder.msgHello', { name: member.name }),
    c.kind === 'birthday' ? t('celebrate.msgBirthday', { gym: gym.name })
      : c.kind === 'visits' ? t('celebrate.msgVisits', { gym: gym.name, count: c.value })
      : t('celebrate.msgYears', { gym: gym.name, count: c.value }),
    giftDays > 0 && t('celebrate.msgGift', { count: giftDays }),
    t('app.slogan'),
  ].filter(Boolean).join('\n');
}

/** The visit milestones a member has reached, for their Me tab. */
export const milestonesReached = (visits: number) => VISIT_MILESTONES.filter((n) => visits >= n);
