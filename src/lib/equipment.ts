/**
 * Equipment and repairs. A machine is out of order while brokenAt is set. One with a service schedule is
 * due its service serviceMonths after its last service; it shows as due a week before.
 */
import { addDays, addMonths, todayKey } from './dates';
import type { Equipment } from '../data/types';

/** Service choices the owner picks from (months); null: no schedule. */
export const SERVICE_MONTHS = [1, 3, 6, 12] as const;
/** A service shows as due this many days before its day. */
export const SERVICE_SOON_DAYS = 7;

/** The day (yyyy-mm-dd) the next service is due, or null with no schedule. */
export const nextService = (e: Equipment) =>
  e.serviceMonths && e.lastService ? todayKey(addMonths(new Date(`${e.lastService}T12:00:00`), e.serviceMonths)) : null;

/** Whether a machine's service is due within a week (or overdue). */
export function serviceDue(e: Equipment, today = todayKey()) {
  const next = nextService(e);
  return !!next && next <= todayKey(addDays(new Date(`${today}T12:00:00`), SERVICE_SOON_DAYS));
}

/** Machines that are working or out of order, sorted by area then name ('' area last). */
export const activeEquipment = (list: Equipment[]) =>
  list.filter((e) => e.active).sort((a, b) =>
    (a.area ? 0 : 1) - (b.area ? 0 : 1) || a.area.localeCompare(b.area) || a.name.localeCompare(b.name, 'en', { numeric: true }));

/** The areas in use, for the owner's picker. */
export const areasOf = (list: Equipment[]) => [...new Set(list.filter((e) => e.active && e.area).map((e) => e.area))].sort();
