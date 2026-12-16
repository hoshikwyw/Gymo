/** The renewal reminder message a gym sends by SMS or Viber, and who was reminded last. */
import i18n, { type Lang } from '../i18n';
import type { Gym, Reminder, User } from '../data/types';
import { daysLeft, formatDate, timeAgo } from './dates';

/** A price as people write it in a text message: "50,000 Ks" / "50,000 ကျပ်". */
const price = (n: number, lang: Lang) => `${n.toLocaleString('en-US')} ${lang === 'my' ? 'ကျပ်' : 'Ks'}`;

/**
 * The message in the member's language (not the sender's): greeting, the end date, the
 * gym's first three prices, how to pay and the gym phone.
 */
export function reminderText(member: User, gym: Gym, lang: Lang): string {
  const t = i18n.getFixedT(lang);
  const ended = daysLeft(member.membershipEnd) < 0;
  const prices = gym.pricing
    .slice(0, 3)
    .map((p) => `${t('members.months', { count: p.months })} ${price(p.price, lang)}`)
    .join(lang === 'my' ? '၊ ' : ', ');
  return [
    t('reminder.msgHello', { name: member.name }),
    member.membershipEnd
      ? t(ended ? 'reminder.msgEnded' : 'reminder.msgEnds', { gym: gym.name, date: formatDate(member.membershipEnd, lang) })
      : t('reminder.msgNone', { gym: gym.name }),
    prices && t('reminder.msgPrices', { prices }),
    t('reminder.msgPay', { phone: gym.phone }),
    t('app.slogan'),
  ].filter(Boolean).join('\n');
}

/** The newest reminder for a member (the list comes newest first). */
export const lastReminder = (reminders: Reminder[], memberId: string) => reminders.find((r) => r.memberId === memberId);

/** "Reminded 2 days ago by Ma Hnin" */
export const reminderLine = (r: Reminder, people: { id: string; name: string }[]) => {
  const name = people.find((p) => p.id === r.sentBy)?.name;
  return name
    ? i18n.t('reminder.last', { when: timeAgo(r.createdAt), name })
    : i18n.t('reminder.lastNoName', { when: timeAgo(r.createdAt) });
};
