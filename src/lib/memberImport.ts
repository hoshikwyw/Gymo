/**
 * Turns the rows of any member list into members ready to import: finds the columns, tidies phone
 * numbers and dates, and explains what is wrong with the rows that cannot be used.
 */
import { MY_MONTHS, todayKey } from './dates';
import { isMyanmarMobile, phoneKey } from './phone';
import type { Sheet } from './sheet';

export const FIELDS = ['name', 'phone', 'ends', 'joined'] as const;
export type Field = (typeof FIELDS)[number];
/** Which column holds each field; -1 when the list does not have it. */
export type Columns = Record<Field, number>;
export type DateOrder = 'dmy' | 'mdy';

export interface ImportMember { name: string; phone: string; ends: string | null; joined: string | null }

export type Problem = 'noName' | 'badPhone' | 'badDate' | 'repeat';
export interface ImportRow extends ImportMember {
  /** The row number in the person's own file. */
  row: number;
  /** What the file says, for finding the row again. */
  source: string;
  problem?: Problem;
}

/** Most members one import can add. Must match import_members() in the database. */
export const MAX_IMPORT = 2000;

// ---------------------------------------------------------------- cells
/** Burmese digits ၀–၉ → 0–9 */
const latin = (s: string) => s.replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 0x1040));

/** "9250111222", "+95 9 250111222", "၀၉၂၅၀၁၁၁၂၂၂" → "09 250 111 222"; undefined when it is not a Myanmar mobile. */
export function tidyPhone(raw: string): string | undefined {
  // A cell may hold two numbers; the first good one is used.
  for (const part of latin(raw).split(/[/,;|\n]|\bor\b/)) {
    const text = part.trim();
    // Excel writes long numbers as 9.250111222E9.
    let d = /^\d(\.\d+)?e\+?\d+$/i.test(text) ? String(Number(text)) : text.replace(/\.0$/, '').replace(/\D/g, '');
    d = d.replace(/^0095/, '95').replace(/^9509/, '959');
    // Excel drops the zero in front of a number: 09 250… becomes 9250….
    if (/^9\d{7,9}$/.test(d) && !isMyanmarMobile(d)) d = `0${d}`;
    if (!isMyanmarMobile(d)) continue;
    const rest = phoneKey(d).slice(3);
    const first = rest.length === 8 ? 4 : 3;
    return ['09', rest.slice(0, first), ...(rest.slice(first).match(rest.length === 9 ? /.{3}/g : /.+/g) ?? [])].join(' ');
  }
  return undefined;
}

const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** yyyy-mm-dd, or undefined when there is no such day. */
const dayKey = (y: number, m: number, d: number) => {
  const year = y < 100 ? 2000 + y : y;
  const date = new Date(year, m - 1, d, 12);
  return year >= 2000 && year <= 2099 && date.getMonth() === m - 1 && date.getDate() === d ? todayKey(date) : undefined;
};

const NUMERIC_DATE = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4}|\d{2})$/;

const dateText = (raw: string) => latin(raw).trim()
  // The time after a date does not matter.
  .replace(/[T ]\d{1,2}:\d{2}.*$/, '').trim();

export function tidyDate(raw: string, order: DateOrder, dateShift = 0): string | undefined {
  const s = dateText(raw);
  // An Excel date: the number of days since 1900.
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30 + Math.floor(Number(s)) + dateShift));
    return dayKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const iso = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(s);
  if (iso) return dayKey(+iso[1], +iso[2], +iso[3]);
  const n = NUMERIC_DATE.exec(s);
  if (n) return order === 'dmy' ? dayKey(+n[3], +n[2], +n[1]) : dayKey(+n[3], +n[1], +n[2]);
  // "16 Dec 2026", "December 16, 2026", "16 ဒီဇင်ဘာ 2026"
  const my = MY_MONTHS.findIndex((m) => s.includes(m));
  const month = 1 + (my >= 0 ? my : EN_MONTHS.findIndex((m) => new RegExp(`(^|[^a-z])${m}`, 'i').test(s)));
  const numbers = s.match(/\d+/g)?.map(Number) ?? [];
  if (month > 0 && numbers.length === 2) {
    const [a, b] = numbers;
    return a > 31 ? dayKey(a, month, b) : dayKey(b, month, a);
  }
  return undefined;
}

// ---------------------------------------------------------------- columns
/** Column titles, in English and Burmese. Checked in this order, so "Membership ends" is a date, not a name. */
const TITLES: [Field, RegExp][] = [
  ['ends', /expir|\bends?\b|\bend ?date|until|valid|\bdue\b|ကုန်/i],
  ['joined', /\bjoin|\bstart|regist|ဝင်ခဲ့|စတင်|ဝင်သည့်/i],
  ['phone', /phone|mobile|\btel\b|contact (no|num)|viber|ဖုန်း/i],
  ['name', /\bname\b|^full ?name|^members?$|^customers?$|အမည်|နာမည်/i],
];

const fieldOf = (title: string) => TITLES.find(([, pattern]) => pattern.test(title))?.[0];

/** Finds the title row (if any) and the column of each field. */
export function findColumns({ rows, dateShift }: Sheet): { columns: Columns; firstRow: number; titles: string[] } {
  const none = (): Columns => ({ name: -1, phone: -1, ends: -1, joined: -1 });
  // Lists often start with the gym's name or a blank line, so look a little further down.
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const columns = none();
    rows[i].forEach((title, c) => {
      const field = title.length <= 40 ? fieldOf(title) : undefined;
      if (field && columns[field] < 0) columns[field] = c;
    });
    const isData = rows[i].some((v) => tidyPhone(v));
    if (!isData && (columns.name >= 0 || columns.phone >= 0)) {
      return { columns: guess(rows.slice(i + 1), columns, dateShift), firstRow: i + 1, titles: rows[i] };
    }
  }
  return { columns: guess(rows, none(), dateShift), firstRow: 0, titles: [] };
}

/** Fills in name, phone and end date from what the cells look like, for columns the titles did not give away. */
function guess(rows: string[][], columns: Columns, dateShift: number): Columns {
  const sample = rows.slice(0, 50);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const best = (looksRight: (v: string) => boolean) => {
    let column = -1;
    let most = 0;
    for (let c = 0; c < width; c++) {
      if (Object.values(result).includes(c)) continue;
      const n = sample.filter((r) => r[c] && looksRight(r[c])).length;
      if (n > most) { most = n; column = c; }
    }
    return column;
  };
  const result = { ...columns };
  const isDate = (v: string) => !!(tidyDate(v, 'dmy', dateShift) ?? tidyDate(v, 'mdy', dateShift));
  if (result.phone < 0) result.phone = best((v) => !!tidyPhone(v));
  // Dates without a title could mean anything, so they are only used when nothing else is known.
  if (Object.values(columns).every((c) => c < 0)) result.ends = best(isDate);
  if (result.name < 0) result.name = best((v) => /\p{L}{2}/u.test(v) && !isDate(v));
  return result;
}

/**
 * Whether 3/4/2027 means 3 April or 4 March. Any day above 12 in the list settles it; otherwise
 * day first, as people write in Myanmar, and `unsure` lets the person correct it.
 */
export function findDateOrder(rows: string[][], columns: Columns): { order: DateOrder; unsure: boolean } {
  const found = rows
    .flatMap((r) => [columns.ends, columns.joined].map((c) => NUMERIC_DATE.exec(dateText(r[c] ?? ''))))
    .filter((m) => m !== null);
  const dayFirst = found.some((m) => Number(m[1]) > 12);
  const monthFirst = found.some((m) => Number(m[2]) > 12);
  return { order: monthFirst && !dayFirst ? 'mdy' : 'dmy', unsure: found.length > 0 && dayFirst === monthFirst };
}

// ---------------------------------------------------------------- rows
/** Checks every row. Rows without a name and phone (blank lines, totals) are left out. */
export function readMembers({ rows, dateShift }: Sheet, firstRow: number, columns: Columns, order: DateOrder): ImportRow[] {
  const today = todayKey();
  const result: ImportRow[] = [];
  const byPhone = new Map<string, ImportRow>();
  rows.forEach((cells, i) => {
    if (i < firstRow) return;
    const cell = (f: Field) => cells[columns[f]] ?? '';
    // Our own export puts an apostrophe before names that look like a formula.
    const name = cell('name').replace(/^'(?=[=+\-@])/, '').replace(/\s+/g, ' ').trim();
    const rawPhone = cell('phone');
    const rawEnds = /^[\s\-–—.]*$/.test(cell('ends')) ? '' : cell('ends');
    if (!name && !rawPhone) return;
    const phone = tidyPhone(rawPhone);
    const ends = rawEnds ? tidyDate(rawEnds, order, dateShift) : undefined;
    const joined = tidyDate(cell('joined'), order, dateShift);
    const row: ImportRow = {
      row: i + 1, name, phone: phone ?? rawPhone, ends: ends ?? null,
      joined: joined && joined <= today ? joined : null,
      source: [name, rawPhone, ends ?? rawEnds].filter(Boolean).join(' · '),
    };
    if (!name || name.length > 80) row.problem = 'noName';
    else if (!phone) row.problem = 'badPhone';
    else if (rawEnds && !ends) row.problem = 'badDate';
    else {
      // A renewal book has one line per payment: keep the line that ends last.
      const key = phoneKey(phone);
      const other = byPhone.get(key);
      if (other && (other.ends ?? '') >= (row.ends ?? '')) row.problem = 'repeat';
      else {
        if (other) other.problem = 'repeat';
        byPhone.set(key, row);
      }
    }
    result.push(row);
  });
  return result;
}
