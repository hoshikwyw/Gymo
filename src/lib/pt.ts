import type { PtPack, PtPackage, PtSession } from '../data/types';
import i18n from '../i18n';
import { addDays, todayKey } from './dates';

/** "10 sessions · use within 60 days", without the count when the name already says it ("10 sessions"). */
export function ptPackageLine(k: Pick<PtPackage, 'name' | 'sessions' | 'days'>) {
  const days = k.days ? i18n.t('pt.withinDays', { count: k.days }) : i18n.t('pt.noLimit');
  return new RegExp(`(^|\\D)${k.sessions}(\\D|$)`).test(k.name) ? days : `${i18n.t('pt.sessionsCount', { count: k.sessions })} · ${days}`;
}

/** The last day of a pack sold today that lasts `days` days. */
export const endsOnFor = (days: number, now = new Date()) => todayKey(addDays(now, days - 1));

export type PackState = 'open' | 'usedUp' | 'expired';
export const packState = (k: PtPack, today = todayKey()): PackState =>
  k.used >= k.sessions ? 'usedUp' : k.endsOn && k.endsOn < today ? 'expired' : 'open';

/** Packs that can still be used first, then the newest. */
export const sortPacks = (packs: PtPack[]) =>
  [...packs].sort((a, b) => Number(packState(a) !== 'open') - Number(packState(b) !== 'open') || b.createdAt.localeCompare(a.createdAt));

/** The sessions the front desk can still take back: the latest of each pack, within a day. */
export function undoable(sessions: PtSession[], now = Date.now()) {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const s of [...sessions].sort((a, b) => b.at.localeCompare(a.at))) {
    if (seen.has(s.packId)) continue;
    seen.add(s.packId);
    if (now - new Date(s.at).getTime() <= 86_400_000) out.add(s.id);
  }
  return out;
}
