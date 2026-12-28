import type { DayPassOption } from '../data/types';
import i18n from '../i18n';

/** "1 visit, today only" / "10 visits within 60 days" */
export function optionText(o: DayPassOption) {
  const t = i18n.t.bind(i18n);
  if (o.days === 1) return t('dayPass.oneDay', { count: o.visits });
  return t('dayPass.within', { visits: t('dayPass.visits', { count: o.visits }), days: t('common.days', { count: o.days }) });
}
