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

/**
 * A calendar date written as "YYYY-MM-DD" (e.g. a `?dato=` URL parameter): the same string when
 * it names a real day from 1900 on, else null.
 */
export function parseLocalDate(text: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text ?? "");
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1900 || !isRealDate(year, month, day)) return null;
  return match[0];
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

// --- Local days for the overview (Story 2.2, AD-7) -------------------------------------
// The server never derives a local day: the client sends the window as instants and groups
// what comes back by the device's calendar day here.

/** Local midnight at the start of `localDate` shifted by `offsetDays` (DST-safe: built from parts). */
function localMidnight(localDate: string, offsetDays = 0): Date {
  const [y, m, d] = parts(localDate);
  return new Date(y, m - 1, d + offsetDays);
}

/**
 * The 7 local days ending with `localDate` ("YYYY-MM-DD"). `from` is local midnight 6 days
 * before, `to` local midnight of the day after (exclusive), both as UTC ISO strings; `days`
 * are the 7 "YYYY-MM-DD" keys, oldest first. A DST week is 167 or 169 hours long.
 */
export function sevenDayWindow(localDate: string): { from: string; to: string; days: string[] } {
  const days = Array.from({ length: 7 }, (_, i) => localToday(localMidnight(localDate, i - 6)));
  return {
    from: localMidnight(localDate, -6).toISOString(),
    to: localMidnight(localDate, 1).toISOString(),
    days,
  };
}

/** The local calendar day of an instant, e.g. a sleep's `started_at` (a sleep is never split). */
export function dayKey(iso: string): string {
  return localToday(new Date(iso));
}

/**
 * Where an instant `t` falls on the 06→06 clock axis of the local day `localDate` (week rows,
 * Story 5.2): the time elapsed since 06:00 that day divided by the real length of the span to
 * 06:00 the next day (23 h or 25 h on a DST day), so 0 is 06:00 and 1 the next 06:00. An
 * instant before 06:00 clamps to 0 (the left edge of its own day), one past the next 06:00
 * to 1. A fraction, so positions scale with the row width.
 */
export function axisOffset(localDate: string, t: string | Date): number {
  const [y, m, d] = parts(localDate);
  const start = new Date(y, m - 1, d, 6).getTime();
  const end = new Date(y, m - 1, d + 1, 6).getTime();
  const at = (typeof t === "string" ? new Date(t) : t).getTime();
  if (!Number.isFinite(at)) return 0;
  return Math.min(1, Math.max(0, (at - start) / (end - start)));
}

const SHORT_WEEKDAYS = ["Søn", "Man", "Tir", "Ons", "Tor", "Fre", "Lør"] as const;

/** Whole minutes as a week row's sleep total (generator `fmt_short`): 710 -> "11 t 50", 0 -> "0 t 00". */
export function formatHoursMinutes(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes));
  return `${Math.floor(total / 60)} t ${pad(total % 60)}`;
}

/** A week row's day label: "2026-12-11" -> "Fre 11.". */
export function formatWeekRowDay(localDate: string): string {
  const [y, m, d] = parts(localDate);
  return `${SHORT_WEEKDAYS[new Date(y, m - 1, d, 12).getDay()]} ${d}.`;
}

/** Local 24-hour clock time of an instant, zero-padded: "09:30". */
export function formatClock(iso: string): string {
  const at = new Date(iso);
  return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** Whole minutes as design copy: "0 min", "45 min", "2 t", "1 t 25 min". */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} t` : `${hours} t ${rest} min`;
}

/** A day key as a heading, e.g. "2026-12-12" -> "Lørdag 12. desember" (same text as formatDayHeading). */
export function formatDate(localDate: string): string {
  const [y, m, d] = parts(localDate);
  return formatDayHeading(new Date(y, m - 1, d, 12));
}

const SHORT_MONTHS = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"] as const;

/**
 * The local date of an instant as "13. des", with the year ("13. des 2025") when it is not in
 * the year of `now` (the Food Catalog's "Første gang", the last meal on an earlier day).
 */
export function formatShortDate(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const text = `${at.getDate()}. ${SHORT_MONTHS[at.getMonth()]}`;
  return at.getFullYear() === now.getFullYear() ? text : `${text} ${at.getFullYear()}`;
}

/**
 * Time since `fromIso`, as design copy: formatDuration under 24 hours, then the local calendar
 * days between the two days as "1 dag" / "{n} dager" (11. des 18:00 seen 13. des 12:00 is "2 dager").
 */
export function formatAgo(fromIso: string, now: Date = new Date()): string {
  const minutes = elapsedMinutes(fromIso, now);
  if (minutes < 24 * 60) return formatDuration(minutes);
  const days = daysBetween(dayKey(fromIso), localToday(now));
  return days === 1 ? "1 dag" : `${days} dager`;
}

/** Milliseconds from `now` to the next local midnight (always > 0). */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  return localMidnight(localToday(now), 1).getTime() - now.getTime();
}

// --- Clock times typed by the parent (Story 2.3, AD-7) ----------------------------------

/** Whole minutes from `fromIso` to `now`, floored and never negative (the live sleep timer). */
export function elapsedMinutes(fromIso: string, now: Date = new Date()): number {
  const ms = now.getTime() - new Date(fromIso).getTime();
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 60_000)) : 0;
}

const sameWallTime = (at: Date, day: Date, hours: number, minutes: number) =>
  at.getFullYear() === day.getFullYear() &&
  at.getMonth() === day.getMonth() &&
  at.getDate() === day.getDate() &&
  at.getHours() === hours &&
  at.getMinutes() === minutes;

/** "HH:MM" (seconds 0 allowed, as some time inputs send them) -> [hours, minutes]; null if not a 24-hour clock time. */
function parseClock(hhmm: string): [number, number] | null {
  const match = /^(\d{1,2}):(\d{2})(?::00(?:\.0+)?)?$/.exec(hhmm.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  return hours > 23 || minutes > 59 ? null : [hours, minutes];
}

/**
 * The instants on the local day `year`-`monthIndex`-`date` (overflowing dates roll over) with
 * the wall time hours:minutes, earliest first: one, or two on a DST fall-back day. A wall time
 * skipped by spring-forward gives the instant the Date constructor moves it to (02:30 -> 03:30).
 */
function wallTimes(year: number, monthIndex: number, date: number, hours: number, minutes: number): Date[] {
  const day = new Date(year, monthIndex, date, 12);
  // For a repeated wall time the constructor gives the earlier instant; the later one is the
  // same wall time one DST shift on.
  const first = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0);
  const all = [first];
  for (const shiftMs of [1_800_000, 3_600_000, 7_200_000]) {
    const later = new Date(first.getTime() + shiftMs);
    if (sameWallTime(later, day, hours, minutes)) all.push(later);
  }
  return all;
}

/**
 * The latest local instant at `hhmm` ("HH:MM", seconds 0) at or before `now`: today's when it
 * has passed, else yesterday's. A time typed at 07:10 as "03:15" is today 03:15, as "07:30"
 * yesterday 07:30. On a DST fall-back day the later of the two equal wall times wins when
 * both have passed; a wall time skipped by spring-forward moves forward by the gap (as the
 * Date constructor does). Null when the text is not a 24-hour clock time.
 */
export function resolveDraftTime(hhmm: string, now: Date = new Date()): Date | null {
  const clock = parseClock(hhmm);
  if (!clock) return null;
  for (const offset of [0, -1]) {
    const passed = wallTimes(now.getFullYear(), now.getMonth(), now.getDate() + offset, ...clock).filter(
      (at) => at.getTime() <= now.getTime(),
    );
    if (passed.length > 0) return passed[passed.length - 1];
  }
  return null;
}

/**
 * The two times of a sleep logged after the fact ("Sovnet", "Våknet", both "HH:MM").
 * - No `date`: "Våknet" is the latest such time at or before `now` (resolveDraftTime) and
 *   "Sovnet" the latest such time at or before that, so 22:40 / 03:15 spans midnight.
 * - With `date` ("YYYY-MM-DD", the day the sleep belongs to; days group sleeps by start):
 *   "Sovnet" is on that day and "Våknet" the first such time at or after it, that day or the next.
 * Equal clock times give `end` equal to `start`, which the caller rejects. Null when either
 * text is not a clock time.
 */
export function resolveLoggedSleep(
  startHhmm: string,
  endHhmm: string,
  now: Date = new Date(),
  date?: string | null,
): { start: Date; end: Date } | null {
  const startClock = parseClock(startHhmm);
  const endClock = parseClock(endHhmm);
  if (!startClock || !endClock) return null;
  if (date) {
    const [y, m, d] = parts(date);
    const start = wallTimes(y, m - 1, d, ...startClock)[0];
    for (const offset of [0, 1]) {
      const end = wallTimes(y, m - 1, d + offset, ...endClock).find((at) => at.getTime() >= start.getTime());
      if (end) return { start, end };
    }
    return null;
  }
  const end = resolveDraftTime(endHhmm, now);
  const start = end && resolveDraftTime(startHhmm, end);
  return end && start ? { start, end } : null;
}

// --- Dates passed in the URL (Story 3.2, `mat/ny?dato=`) --------------------------------

/** Whether `text` is exactly "YYYY-MM-DD" and names a real calendar day from 1900 on. */
export function isIsoDate(text: string | null | undefined): text is string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text ?? "");
  // Before 1900 is a typo here, and the Date constructor reads years 0-99 as 1900-1999.
  return match !== null && Number(match[1]) >= 1900 && isRealDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

/**
 * The local instant at `hhmm` ("HH:MM", seconds 0) on the local calendar day `localDate`
 * ("YYYY-MM-DD"). A wall time skipped by spring-forward moves forward by the gap; a repeated
 * one on fall-back is the earlier instant (as the Date constructor does). Null when either
 * text is not valid.
 */
export function atLocalTime(localDate: string, hhmm: string): Date | null {
  if (!isIsoDate(localDate)) return null;
  const match = /^(\d{1,2}):(\d{2})(?::00(?:\.0+)?)?$/.exec(hhmm.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  const [y, m, d] = parts(localDate);
  return new Date(y, m - 1, d, hours, minutes, 0, 0);
}
