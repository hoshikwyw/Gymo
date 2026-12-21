/**
 * CSV files that open cleanly in Excel and Google Sheets, Burmese text included.
 */
export type Cell = string | number | { code: string } | null | undefined;

/**
 * One cell. Quotes text with commas, quotes or line breaks. Text that starts like a formula
 * (= + - @) gets a leading apostrophe, so a member's name can never run as an Excel formula.
 * A `code` (letters and digits only) is written as ="0100…": otherwise Excel drops its leading
 * zeros and rounds long numbers.
 */
function cell(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'object') return `"=""${v.code.replace(/[^0-9A-Za-z]/g, '')}"""`;
  const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The whole file. Starts with a byte order mark: without it Excel reads the file as the
 * computer's local code page and Burmese turns into gibberish. Lines end in CRLF, as Excel expects.
 */
export const toCsv = (header: string[], rows: Cell[][]) =>
  '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
