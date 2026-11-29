/**
 * Weergave van bedragen en datums — puur, zonder Angular.
 *
 * Bedragen komen als eurocenten van de server; de client rekent er nooit mee,
 * hij toont ze alleen (F12-discipline). Kalenderdata (`2026-03-01`) worden als
 * tekst ontleed en nooit door `new Date()` gehaald: dat zou ze in de tijdzone
 * van de browser verschuiven (spec §5.8).
 */

export const MAANDEN = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
] as const;

export function maandNaam(nummer: number): string {
  return MAANDEN[nummer - 1] ?? `maand ${String(nummer)}`;
}

/** 123456 → "€ 1.234,56"; negatief met een min ervoor. */
export function euro(centen: number): string {
  const negatief = centen < 0;
  const abs = Math.abs(centen);
  const euros = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rest = String(abs % 100).padStart(2, '0');
  return `${negatief ? '−' : ''}€ ${euros},${rest}`;
}

/** "2026-03-01" → "1 maart 2026". Ook een tijdstempel: dan telt alleen het datumdeel. */
export function datum(waarde: string | null | undefined): string {
  if (waarde === null || waarde === undefined || waarde === '') return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(waarde);
  if (m === null) return waarde;
  const [, jaar, maand, dag] = m;
  return `${String(Number(dag))} ${maandNaam(Number(maand))} ${String(jaar)}`;
}

/** Tijdstempel (UTC) → lokale datum en tijd, voor "laatst ingelogd" e.d. */
export function moment(waarde: string | null | undefined): string {
  if (waarde === null || waarde === undefined || waarde === '') return '—';
  const d = new Date(waarde);
  if (Number.isNaN(d.getTime())) return waarde;
  return d.toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Laat lege velden weg vóór verzenden. Een leeg tekstveld of een leeg
 * getalveld (`null` uit een `<input type="number">`) betekent "niet ingevuld",
 * niet "maak leeg" — en de server-validatie weigert `null` op optionele velden.
 */
export function zonderLeeg<T extends object>(invoer: T): Partial<T> {
  const uit: Partial<T> = {};
  for (const [sleutel, waarde] of Object.entries(invoer) as [keyof T, unknown][]) {
    if (waarde === null || waarde === undefined) continue;
    if (typeof waarde === 'string' && waarde.trim() === '') continue;
    uit[sleutel] = (typeof waarde === 'string' ? waarde.trim() : waarde) as T[keyof T];
  }
  return uit;
}

/**
 * Bedrag uit een invoerveld → centen. Accepteert "110", "110,5", "1.234,56"
 * en "110.50"; geeft null bij iets anders. Rekent met tekst, niet met
 * kommagetallen, zodat 0,1 + 0,2 geen 30,000000004 cent wordt.
 */
export function centenUit(tekst: string): number | null {
  let t = tekst.trim().replace(/^€\s*/, '').replace(/\s/g, '');
  if (t === '') return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (m === null) return null;
  const [, heel, deel = ''] = m;
  return Number(heel) * 100 + Number(deel.padEnd(2, '0'));
}

/** Centen → invoertekst zonder valutateken: 11000 → "110,00". */
export function euroInvoer(centen: number): string {
  return euro(centen).replace(/^−?€ /, centen < 0 ? '-' : '');
}
