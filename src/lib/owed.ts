/**
 * Paying in parts: a renewal keeps what was left to pay later (Payment.owed), and later payments toward
 * it point at it (Payment.paysOff). What is left on a renewal is its owed amount less those payments.
 */
import type { Payment } from '../data/types';
import { useMyOutbox } from './outbox';

/** A renewal with something still to pay. */
export interface Owing {
  payment: Payment;
  left: number;
}

/** The renewals with something left to pay, oldest first. */
export function owings(payments: Payment[]): Owing[] {
  const paid = new Map<string, number>();
  for (const p of payments) if (p.paysOff) paid.set(p.paysOff, (paid.get(p.paysOff) ?? 0) + p.amount);
  return payments
    .filter((p) => (p.owed ?? 0) > 0 && p.memberId)
    .map((payment) => ({ payment, left: Math.max(0, payment.owed! - (paid.get(payment.id) ?? 0)) }))
    .filter((o) => o.left > 0)
    .sort((a, b) => a.payment.paidAt.localeCompare(b.payment.paidAt));
}

/** What is owed, less the payments toward it this phone took offline and has not sent yet. */
export function useOwingsNow(payments: Payment[]): Owing[] {
  const waiting = new Map<string, number>();
  for (const i of useMyOutbox()) {
    if (!i.failed && i.action.kind === 'payOwed') waiting.set(i.action.paymentId, (waiting.get(i.action.paymentId) ?? 0) + i.action.amount);
  }
  return owings(payments).map((o) => ({ ...o, left: o.left - (waiting.get(o.payment.id) ?? 0) })).filter((o) => o.left > 0);
}

/** What one member still owes: in all, since when, and the oldest renewal to pay toward first. */
export interface MemberOwing {
  memberId: string;
  left: number;
  since: string;
  oldest: Owing;
}

/** Each member who owes something, longest owing first. Pass `open` to use owings already worked out. */
export function owingMembers(payments: Payment[], open = owings(payments)): MemberOwing[] {
  const by = new Map<string, MemberOwing>();
  for (const o of open) {
    const id = o.payment.memberId!;
    const m = by.get(id);
    if (m) m.left += o.left;
    else by.set(id, { memberId: id, left: o.left, since: o.payment.paidAt, oldest: o });
  }
  return [...by.values()];
}

/** The month's numbers, `month` as YYYY-MM by the local date paid: left to pay later, and paid toward it. */
export function owedMonth(payments: Payment[], month: string, dayOf: (iso: string) => string) {
  let given = 0;
  let collected = 0;
  for (const p of payments) {
    if (!dayOf(p.paidAt).startsWith(month)) continue;
    if (p.paysOff) collected += p.amount;
    else given += p.owed ?? 0;
  }
  return { given, collected };
}
