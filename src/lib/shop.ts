/** Helpers for the gym shop (src/pages/owner/Shop.tsx). */
import type { Product, Sale } from '../data/types';
import type { OutboxItem } from './outbox';

/** "2 × Water, Towel hire" */
export const saleText = (s: Pick<Sale, 'items'>) => s.items.map((i) => (i.qty > 1 ? `${i.qty} × ${i.name}` : i.name)).join(', ');

/**
 * How many are left to sell: the stock, less what sales saved offline took and what is already in
 * the cart. Infinity for something whose stock is not counted.
 */
export function stockLeft(x: Product, queued: OutboxItem[], inCart: number) {
  if (x.stock === null) return Infinity;
  const waiting = queued.reduce((n, i) => n + (i.action.kind === 'sale'
    ? i.action.lines.filter((l) => l.productId === x.id).reduce((m, l) => m + l.qty, 0) : 0), 0);
  return Math.max(0, x.stock - waiting - inCart);
}
