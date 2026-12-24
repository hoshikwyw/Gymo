import { useMembershipTypes } from '../data/queries';
import type { Gym, MembershipType, Payment, PricingOption } from '../data/types';

/** A member's type: the type of their latest membership payment (null: the standard prices, or never paid). */
export const latestTypeId = (payments: Payment[]): string | null =>
  payments.filter((p) => p.months != null)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0]?.typeId ?? null;

/** The prices of a type, or the gym's standard prices for null. */
export const pricesOf = (gym: Gym | undefined, types: MembershipType[], typeId: string | null): PricingOption[] =>
  typeId ? types.find((k) => k.id === typeId)?.prices ?? [] : gym?.pricing ?? [];

/**
 * The type to offer first when renewing: the member's own type while it is still sold, else standard.
 * `chosen` is what was picked in the form (undefined: nothing picked yet).
 */
export const typeToOffer = (chosen: string | null | undefined, payments: Payment[], types: MembershipType[]): string | null => {
  if (chosen !== undefined) return chosen;
  const own = latestTypeId(payments);
  return own && types.some((k) => k.id === own && k.active) ? own : null;
};

/** Looks up a type's name; null for the standard prices (nothing to show). */
export function useTypeName() {
  const { data: types = [] } = useMembershipTypes();
  return (typeId?: string | null) => (typeId ? types.find((k) => k.id === typeId)?.name ?? null : null);
}
