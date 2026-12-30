/** Free guest visits: which guest passes are open, used or ended, and how many a member has left this month. */
import type { GuestPass } from '../data/types';
import { addDays, todayKey } from './dates';

const month = () => todayKey().slice(0, 7);
const madeThisMonth = (x: GuestPass) => todayKey(new Date(x.createdAt)).slice(0, 7) === month();
const usedThisMonth = (x: GuestPass) => !!x.usedAt && todayKey(new Date(x.usedAt)).slice(0, 7) === month();

/** Passes a friend can still use, soonest to end first. */
export const openPasses = (list: GuestPass[], today = todayKey()) =>
  list.filter((x) => !x.usedAt && x.expiresOn >= today).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));

/** Friends who came this month, latest first. */
export const cameThisMonth = (list: GuestPass[]) =>
  list.filter(usedThisMonth).sort((a, b) => (b.usedAt ?? '').localeCompare(a.usedAt ?? ''));

/** Passes made this month that ended unused. */
export const endedThisMonth = (list: GuestPass[], today = todayKey()) =>
  list.filter((x) => !x.usedAt && x.expiresOn < today && madeThisMonth(x));

/** Free visits a member has left this month: used and still-open passes count, ended ones do not. */
export const passesLeft = (list: GuestPass[], memberId: string, perMonth: number, today = todayKey()) =>
  Math.max(0, perMonth - list.filter((x) => x.memberId === memberId && madeThisMonth(x) && (x.usedAt || x.expiresOn >= today)).length);

/** The day a pass was used, as a date key. */
export const usedDay = (x: GuestPass) => (x.usedAt ? todayKey(new Date(x.usedAt)) : '');

/** Choices on the owner's setting. */
export const PER_MONTH = [0, 1, 2, 3, 4];

/** The last day of a pass made today: 7 days, today included. */
export const newPassEnds = () => todayKey(addDays(new Date(), 6));
