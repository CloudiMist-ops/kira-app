/**
 * Money is always an integer number of sen inside the app.
 * Postgres stores numeric(12,2); convert only at the edges with toSen / toDb.
 */
export type Sen = number;

export const MAX_SEN: Sen = 999_999_999_99;

/** Parses "1,250.5", "RM 12", 24.9. Returns null when it is not a valid amount. */
export function toSen(input: string | number | null | undefined): Sen | null {
  if (input === null || input === undefined) return null;
  const text = String(input).trim().replace(/^RM\s*/i, '').replace(/\s/g, '');
  // Commas are accepted only as thousands separators, so "12,50" is rejected and never read as 1250.
  if (!/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d{0,2})?$/.test(text)) return null;
  const negative = text.startsWith('-');
  const [ringgit = '0', cents = ''] = text.replace('-', '').replace(/,/g, '').split('.');
  const sen = Number(ringgit) * 100 + Number(cents.padEnd(2, '0'));
  if (!Number.isSafeInteger(sen) || sen > MAX_SEN) return null;
  return negative && sen !== 0 ? -sen : sen;
}

/** For amounts that came from the database. Throws instead of silently showing RM0. */
export function fromDb(value: string | number): Sen {
  const sen = toSen(value);
  if (sen === null) throw new Error(`Invalid amount from database: ${value}`);
  return sen;
}

/** Exact decimal string for numeric(12,2) columns. */
export function toDb(sen: Sen): string {
  const abs = Math.abs(sen);
  return `${sen < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatMYR(sen: Sen): string {
  const [ringgit, cents] = toDb(Math.abs(sen)).split('.') as [string, string];
  return `${sen < 0 ? '-' : ''}RM ${ringgit.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}
