/** The renewal reminder message a gym sends by SMS or Viber, and who was reminded last. */
import i18n, { type Lang } from '../i18n';
import type { ComebackOffer, Gym, Reminder, User } from '../data/types';
import { daysLeft, formatDate, timeAgo, todayKey } from './dates';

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

/** The message about what a member still owes, in `lang`: greeting, how much, how to pay. */
export function owedText(member: User, gym: Gym, lang: Lang, amount: number): string {
  const t = i18n.getFixedT(lang);
  return [
    t('reminder.msgHello', { name: member.name }),
    t('owed.msgOwes', { gym: gym.name, amount: price(amount, lang) }),
    t('owed.msgPay', { phone: gym.phone }),
    t('app.slogan'),
  ].join('\n');
}

/** The comeback offer in words, in `lang`: "7 free days" / "10% off" / "5,000 Ks off". */
export function offerWords(offer: ComebackOffer, lang: Lang): string {
  const t = i18n.getFixedT(lang);
  if (offer.kind === 'days') return t('winback.offerDays', { count: offer.value });
  if (offer.kind === 'percent') return t('winback.offerPercent', { value: offer.value });
  return t('winback.offerAmount', { amount: price(offer.value, lang) });
}

/** Whether the offer still runs today. */
export const offerRuns = (offer: ComebackOffer | null | undefined): offer is ComebackOffer => !!offer && offer.until >= todayKey();

/**
 * The win-back message, in `lang`. Sent to one member it greets them by name; to several (one SMS)
 * it greets everyone. Then: we miss you, the comeback offer while it runs, the prices, how to pay.
 */
export function winbackText(gym: Gym, lang: Lang, name?: string): string {
  const t = i18n.getFixedT(lang);
  const prices = gym.pricing
    .slice(0, 3)
    .map((p) => `${t('members.months', { count: p.months })} ${price(p.price, lang)}`)
    .join(lang === 'my' ? '၊ ' : ', ');
  return [
    name ? t('reminder.msgHello', { name }) : t('winback.msgHelloAll'),
    t('winback.msgMiss', { gym: gym.name }),
    offerRuns(gym.comeback) && t('winback.msgOffer', { offer: offerWords(gym.comeback, lang), date: formatDate(gym.comeback.until, lang) }),
    prices && t('reminder.msgPrices', { prices }),
    t('reminder.msgPay', { phone: gym.phone }),
    t('app.slogan'),
  ].filter(Boolean).join('\n');
}

/**
 * The newest reminder for a member (the list comes newest first): about what they owe, or any other
 * (renewal and win-back messages both chase a membership).
 */
export const lastReminder = (reminders: Reminder[], memberId: string, kind: 'renewal' | 'owed' = 'renewal') =>
  reminders.find((r) => r.memberId === memberId && (r.kind === 'owed') === (kind === 'owed'));

/** "Reminded 2 days ago by Ma Hnin" */
export const reminderLine = (r: Reminder, people: { id: string; name: string }[]) => {
  const name = people.find((p) => p.id === r.sentBy)?.name;
  return name
    ? i18n.t('reminder.last', { when: timeAgo(r.createdAt), name })
    : i18n.t('reminder.lastNoName', { when: timeAgo(r.createdAt) });
};

/**
 * The message to a paid-up member who has not come lately (or to several at once, without a name),
 * in the member's language: we miss you, the membership still runs, come this week.
 */
export function missingText(gym: Gym, lang: Lang, name?: string): string {
  const t = i18n.getFixedT(lang);
  return [
    name ? t('reminder.msgHello', { name }) : t('winback.msgHelloAll'),
    t('missing.msgMiss', { gym: gym.name }),
    t('missing.msgCome'),
    t('missing.msgPhone', { phone: gym.phone }),
    t('app.slogan'),
  ].join('\n');
}
