import type { TFunction } from 'i18next';
import type { StaffShift } from '../data/types';
import { todayKey } from './dates';

/** Whole minutes a closed shift lasted; a forgotten one (never clocked out) counts nothing. */
export const shiftMinutes = (s: StaffShift) =>
  s.clockOut && !s.forgot ? Math.max(0, Math.floor((new Date(s.clockOut).getTime() - new Date(s.clockIn).getTime()) / 60_000)) : 0;

/** "38 h 20 min", "45 min". */
export const hoursText = (t: TFunction, minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? t('shift.hm', { h, m }) : t('shift.m', { m });
};

/** "08:05" in the phone's time. */
export const clockTime = (iso: string, lang: string) =>
  new Date(iso).toLocaleTimeString(lang === 'my' ? 'my-MM' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

/** A month of shifts summed up like the owner sees it: days worked, minutes, late days. */
export const sumShifts = (shifts: StaffShift[], month: string) => {
  const inMonth = shifts.filter((s) => todayKey(new Date(s.clockIn)).startsWith(month));
  return {
    days: new Set(inMonth.map((s) => todayKey(new Date(s.clockIn)))).size,
    minutes: inMonth.reduce((n, s) => n + shiftMinutes(s), 0),
    lateDays: inMonth.filter((s) => s.lateMinutes > 0).length,
  };
};
