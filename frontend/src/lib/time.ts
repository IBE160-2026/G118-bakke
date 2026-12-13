// The only place in the frontend that works with local calendar days and nb-NO date text
// (AD-7). Calendar dates are ISO strings "YYYY-MM-DD"; they are compared as dates, never as
// instants, so a birth date never shifts with the time zone.

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

function isoDate(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split("-").map(Number);
  return [y, m, d];
}

/** Today on the device, as "YYYY-MM-DD". */
export function localToday(now: Date = new Date()): string {
  return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Whether year-month-day names a real calendar day (no 31.02, no 29.02 outside leap years). */
function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

/**
 * Read a date typed as "dd.mm.åååå". Day and month may have one digit, and "," "/" "-" or a
 * space work as separators (phone keypads differ); eight digits in a row ("12032026") work too.
 * Returns "YYYY-MM-DD", or null when the text is not a real date from 1900 on.
 */
export function parseNbDate(text: string): string | null {
  const value = text.trim();
  const match = /^(\d{1,2})[.,/\- ]+(\d{1,2})[.,/\- ]+(\d{4})$/.exec(value) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(value);
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Before 1900 is a typo here, and Date.UTC reads years 0-99 as 1900-1999.
  if (year < 1900 || !isRealDate(year, month, day)) return null;
  return isoDate(year, month, day);
}

/** "2026-03-12" -> "12.03.2026". */
export function formatNbDate(iso: string): string {
  const [y, m, d] = parts(iso);
  return `${pad(d)}.${pad(m)}.${pad(y, 4)}`;
}

/** Whole days from `fromIso` to `toIso` (both calendar dates). */
function daysBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = parts(fromIso);
  const [ty, tm, td] = parts(toIso);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Whole calendar months from `fromIso` to `toIso`: 12.03 -> 12.12 is 9, 12.03 -> 11.12 is 8. */
function monthsBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = parts(fromIso);
  const [ty, tm, td] = parts(toIso);
  return (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
}

/**
 * The child's age as shown under the name: "Født i dag", "N dager" in the first month,
 * "1 måned" / "N måneder" until two years, then "N år". Null when the birth date is after `todayIso`.
 */
export function ageLabel(birthIso: string, todayIso: string): string | null {
  const days = daysBetween(birthIso, todayIso);
  if (days < 0) return null;
  if (days === 0) return "Født i dag";
  const months = monthsBetween(birthIso, todayIso);
  if (months < 1) return days === 1 ? "1 dag" : `${days} dager`;
  if (months < 24) return months === 1 ? "1 måned" : `${months} måneder`;
  return `${Math.floor(months / 12)} år`;
}

/** Screen header date, e.g. "Lørdag 12. desember", for the device's today. */
export function formatDayHeading(now: Date = new Date()): string {
  const text = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long" }).format(now);
  return text.charAt(0).toLocaleUpperCase("nb-NO") + text.slice(1);
}
