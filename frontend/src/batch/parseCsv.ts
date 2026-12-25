import type { AccountFeatures } from '../types';

export interface CsvAccount {
  handle: string;
  /** null when the row has no followers or following, so it can't be drawn or scored. */
  features: AccountFeatures | null;
}

export const NEEDED = ['followers', 'following'] as const;
const OPTIONAL = ['post_count', 'verified', 'account_age_days', 'description_length', 'has_profile_pic', 'bio_length'] as const;

// What pandas reads as empty; the API then treats it as unknown.
const BLANK = new Set(['', 'n/a', 'N/A', 'NA', '#N/A', 'null', 'NULL', 'NaN', 'nan', 'None']);

/** Splits the way pandas does: quoted commas and newlines, CRLF, BOM, blank lines skipped. */
export function parseCsv(text: string): Array<Array<string>> {
  const rows: Array<Array<string>> = [];
  let row: Array<string> = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.length > 1 || row[0].trim()) { rows.push(row); }
    row = [];
    cell = '';
  };
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') { cell += c; }
      else if (source[i + 1] === '"') { cell += '"'; i += 1; }
      else { quoted = false; }
    } else if (c === '"' && cell === '') { quoted = true; }
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { endRow(); }
    else if (c !== '\r') { cell += c; }
  }
  if (cell || row.length > 0) { endRow(); }
  return rows;
}

export function readAccounts(text: string) {
  const [header = [], ...lines] = parseCsv(text);
  const accounts = lines.map((line, i): CsvAccount => {
    const cells = new Map(header.map((name, c) => [name, line[c]?.trim() ?? '']));
    const number = (name: string) => {
      const cell = cells.get(name);
      return cell === undefined || BLANK.has(cell) ? Number.NaN : Number(cell);
    };
    const username = cells.get('username') || cells.get('account_id');
    const handle = username || `row ${i + 1}`;
    const [followers, following] = NEEDED.map(number);
    if (!Number.isFinite(followers) || !Number.isFinite(following)) { return { handle, features: null }; }
    const extra = Object.fromEntries(OPTIONAL.flatMap((n) => (Number.isFinite(number(n)) ? [[n, number(n)]] : [])));
    return { handle, features: { followers, following, ...extra, username } };
  });
  return { columns: header, accounts };
}
