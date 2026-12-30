/** Discounts: which are running, what one takes off a price, and how to say it. */
import type { TFunction } from 'i18next';
import type { Discount } from '../data/types';
import { formatMMK, todayKey } from './dates';

/** What a discount takes off a price (the same rounding as the server). */
export const discountOff = (d: Pick<Discount, 'kind' | 'value'>, price: number) =>
  d.kind === 'percent' ? Math.round((price * d.value) / 100) : Math.min(d.value, price);

const isEnded = (d: Discount, today: string) => !!d.stoppedAt || d.ends < today;

export const runningDiscounts = (list: Discount[], today = todayKey()) =>
  list.filter((d) => !isEnded(d, today) && d.starts <= today).sort((a, b) => a.ends.localeCompare(b.ends));
export const upcomingDiscounts = (list: Discount[], today = todayKey()) =>
  list.filter((d) => !d.stoppedAt && d.starts > today).sort((a, b) => a.starts.localeCompare(b.starts));
export const endedDiscounts = (list: Discount[], today = todayKey()) =>
  list.filter((d) => isEnded(d, today)).sort((a, b) => b.ends.localeCompare(a.ends));

/** The running discount without a code that takes the most off `price`, as the server picks it. */
export const bestOpenDiscount = (list: Discount[], price: number, today = todayKey()) =>
  runningDiscounts(list, today).filter((d) => !d.code).sort((a, b) => discountOff(b, price) - discountOff(a, price))[0];

/** "20% off" / "5,000 Ks off". */
export const offWords = (d: Pick<Discount, 'kind' | 'value'>, t: TFunction) =>
  d.kind === 'percent' ? t('discounts.percentOff', { value: d.value }) : t('discounts.amountOff', { amount: formatMMK(d.value) });
