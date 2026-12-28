/**
 * Family memberships: 2 to 5 members renewed together, paid by one of them. Everyone ends on the same
 * day: some months after the latest end among them that is still ahead (so nobody loses days), else
 * after today. The owner's family prices are by how many people and months.
 */
import { addMonths } from './dates';
import type { FamilyPrice, Gym, Payment, User } from '../data/types';

export const FAMILY_MIN = 2;
export const FAMILY_MAX = 5;
/** Months offered when the owner set no family price for this many people. */
export const FAMILY_MONTHS = [1, 3, 6, 12];

/** The owner's prices for a family of `people`, fewest months first. */
export const familyPricesFor = (gym: Gym | undefined, people: number): FamilyPrice[] =>
  (gym?.familyPricing ?? []).filter((p) => p.people === people).sort((a, b) => a.months - b.months);

/** The day everyone's membership will end after renewing `months` (same rule as the server). */
export function familyEnd(members: User[], months: number, now = new Date()) {
  const latest = Math.max(now.getTime(), ...members.map((m) => (m.membershipEnd ? new Date(m.membershipEnd).getTime() : 0)));
  return addMonths(new Date(latest), months);
}

/**
 * Members whose membership ends more than a week before the latest one in the family: lining everyone up
 * gives them extra days, which the desk should know before taking the money.
 */
export function gainingDays(members: User[], now = new Date()) {
  const end = (m: User) => Math.max(now.getTime(), m.membershipEnd ? new Date(m.membershipEnd).getTime() : 0);
  const latest = Math.max(...members.map(end));
  return members.filter((m) => latest - end(m) > 7 * 86_400_000);
}

/** A family's members, the payer first. */
export const familyMembers = (members: User[], familyId: string, payerId: string | null) =>
  members.filter((m) => m.familyId === familyId).sort((a, b) => Number(b.id === payerId) - Number(a.id === payerId) || a.name.localeCompare(b.name));

/** The month's family renewals: how many, what they brought in and how many people they covered. */
export function familyMonth(payments: Payment[], month: string, dayOf: (iso: string) => string) {
  const rows = payments.filter((p) => p.familySize && dayOf(p.paidAt).startsWith(month));
  return { count: rows.length, amount: rows.reduce((s, p) => s + p.amount, 0), people: rows.reduce((s, p) => s + (p.familySize ?? 0), 0) };
}
