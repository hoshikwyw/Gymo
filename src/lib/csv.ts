/**
 * CSV files that open cleanly in Excel and Google Sheets, Burmese text included.
 */
export type Cell = string | number | null | undefined;

/**
 * One cell. Quotes text with commas, quotes or line breaks. Text that starts like a formula
 * (= + - @) gets a leading apostrophe, so a member's name can never run as an Excel formula.
 */
function cell(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The whole file. Starts with a byte order mark: without it Excel reads the file as the
 * computer's local code page and Burmese turns into gibberish. Lines end in CRLF, as Excel expects.
 */
export const toCsv = (header: string[], rows: Cell[][]) =>
  '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
