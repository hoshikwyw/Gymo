/**
 * Reads the rows of a spreadsheet: .xlsx, .csv, .tsv, or cells pasted from Excel or Google Sheets.
 * Only the cell text matters here, so a small reader does the job without a spreadsheet library.
 */
import { AppError } from '../data/errors';

export interface Sheet {
  rows: string[][];
  /** Old Mac Excel files count dates from 1904, not 1900: the days to add to their date numbers. */
  dateShift: number;
}

const MAX_BYTES = 5 * 1024 * 1024;

export async function readSheetFile(file: File): Promise<Sheet> {
  if (file.size > MAX_BYTES) throw new AppError('errors.fileTooBig');
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Every .xlsx is a zip file, and those start with "PK".
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      return await readXlsx(bytes);
    } catch (e) {
      throw e instanceof AppError ? e : Object.assign(new AppError('errors.fileUnreadable'), { cause: e });
    }
  }
  // Old .xls files, pictures and PDFs hold zero bytes; UTF-16 text does too, but starts with a mark.
  const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
  if (!utf16 && (bytes.subarray(0, 4096).includes(0) || (bytes[0] === 0x25 && bytes[1] === 0x50))) {
    throw new AppError('errors.fileUnreadable');
  }
  const text = new TextDecoder(utf16 ? (bytes[0] === 0xff ? 'utf-16le' : 'utf-16be') : 'utf-8').decode(bytes);
  return { rows: parseDelimited(text), dateShift: 0 };
}

/** CSV, semicolon CSV or tab-separated text, with quoted cells. */
export function parseDelimited(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  // The separator is whichever appears most on the first lines. Pasted cells always have tabs.
  const head = text.split(/\r?\n/, 5).join('\n').replace(/"[^"]*"/g, '');
  const count = (c: string) => head.split(c).length;
  const separator = head.includes('\t') ? '\t' : count(';') > count(',') ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; } else if (c === separator) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

// ---------------------------------------------------------------------------
// .xlsx: a zip of XML files
// ---------------------------------------------------------------------------

/** The files inside a zip, unpacked when asked for. */
function openZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The list of files is found through a record at the very end.
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file');
  const files = new Map<string, { method: number; size: number; at: number }>();
  let p = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const nameLength = view.getUint16(p + 28, true);
    files.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength)), {
      method: view.getUint16(p + 10, true), size: view.getUint32(p + 20, true), at: view.getUint32(p + 42, true),
    });
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return async (name: string): Promise<Document | null> => {
    const file = files.get(name);
    if (!file) return null;
    const start = file.at + 30 + view.getUint16(file.at + 26, true) + view.getUint16(file.at + 28, true);
    const packed = new Blob([bytes.slice(start, start + file.size)]);
    const plain = file.method === 0 ? packed.stream() : packed.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const xml = new DOMParser().parseFromString(await new Response(plain).text(), 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error(`bad xml in ${name}`);
    return xml;
  };
}

const tags = (parent: Document | Element, name: string) => [...parent.getElementsByTagNameNS('*', name)];

/** The text of a cell or shared string, without the reading hints some Asian files carry. */
const textOf = (e: Element) => tags(e, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent).join('');

/** "C7" → 2 */
const columnOf = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function readXlsx(bytes: Uint8Array): Promise<Sheet> {
  const open = openZip(bytes);
  const book = await open('xl/workbook.xml');
  if (!book) throw new AppError('errors.fileUnreadable');
  const sheets = tags(book, 'sheet');
  const first = sheets.find((s) => !s.getAttribute('state')) ?? sheets[0];
  const relId = [...first.attributes].find((a) => a.localName === 'id' && a.name.includes(':'))?.value;
  const rels = await open('xl/_rels/workbook.xml.rels');
  const target = rels && tags(rels, 'Relationship').find((r) => r.getAttribute('Id') === relId)?.getAttribute('Target');
  const path = target ? (target.startsWith('/') ? target.slice(1) : `xl/${target}`) : 'xl/worksheets/sheet1.xml';
  const [sheet, strings] = await Promise.all([open(path), open('xl/sharedStrings.xml')]);
  if (!sheet) throw new AppError('errors.fileUnreadable');
  const shared = strings ? tags(strings, 'si').map(textOf) : [];

  const rows: string[][] = [];
  for (const r of tags(sheet, 'row')) {
    const cells: string[] = [];
    for (const c of tags(r, 'c')) {
      const ref = c.getAttribute('r');
      const value = tags(c, 'v')[0]?.textContent ?? '';
      const type = c.getAttribute('t');
      cells[ref ? columnOf(ref) : cells.length] = (
        type === 's' ? shared[Number(value)] ?? '' : type === 'inlineStr' ? textOf(c) : value
      ).trim();
    }
    // Empty rows are left out of the file; keep the numbers the person sees in Excel.
    const at = Number(r.getAttribute('r')) || rows.length + 1;
    while (rows.length < at - 1 && rows.length < 20_000) rows.push([]);
    rows.push(Array.from(cells, (v) => v ?? ''));
  }
  const old = /^(1|true)$/.test(tags(book, 'workbookPr')[0]?.getAttribute('date1904') ?? '');
  return { rows, dateShift: old ? 1462 : 0 };
}
