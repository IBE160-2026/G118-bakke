// "Siste 7 dager" on the Oversikt board (Story 5.2): pure helpers, testable without rendering.
import type { Role } from "@/components/ui/roles";
import { HOME_PATH } from "@/lib/routes";
import { axisOffset, dayKey, formatHoursMinutes, formatWeekRowDay } from "@/lib/time";
import { diaperCount } from "@/modules/diapers/messages";
import type { Diaper, Meal, Overview, Sleep } from "./api";
import { totalMinutes } from "./hooks";

/** Smallest distance between two meal mark centres in a week row (DESIGN.md Week Row). */
export const MARK_GAP_PX = 13;
/** Shortest sleep band, so a short nap stays visible (The 06→06 Rule). */
export const BAND_MIN_PX = 20;

/** A sleep band on the 06→06 axis, as fractions of the axis (0 = 06:00, 1 = the next 06:00). */
export type WeekBand = { id: string; left: number; right: number; live: boolean };
/** A meal or diaper mark on the axis: its role (the shape) and the fraction of its time. */
export type WeekMark = { id: string; role: Exclude<Role, "sleep">; at: number };

export type WeekRowData = {
  /** The local day, "YYYY-MM-DD". */
  day: string;
  /** "Fre 11." */
  label: string;
  /** "11 t 50 søvn · 5 mål · 6 bleier" (zero totals on an empty day). */
  totals: string;
  bands: WeekBand[];
  /** Meals and diapers in time order; the CSS position pushes close marks apart (markTerms). */
  marks: WeekMark[];
};

const byStart = <T extends { id: string; started_at: string }>(a: T, b: T) =>
  new Date(a.started_at).getTime() - new Date(b.started_at).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * One row for each of the 6 days before today, newest first (today is the day band).
 * `days` are useOverview's 7 window days, oldest first, today last. Entries are grouped by
 * `dayKey(started_at)` (a diaper by `changed_at`), so a night sleep is drawn whole under the day
 * it started. Meals and diapers share the meal lane in time order. The open
 * sleep (never in `sleeps[]`) is drawn from its start to `now` when it started on one of these
 * days, and does not count in the total, which sums the server's `duration_minutes`.
 */
export function weekRows(overview: Overview, days: readonly string[], now: Date): WeekRowData[] {
  const open = overview.open_sleep;
  return days
    .slice(0, -1)
    .reverse()
    .map((day) => {
      const onDay = (e: { started_at: string }) => dayKey(e.started_at) === day;
      const sleeps: Sleep[] = overview.sleeps
        .filter((s) => s.ended_at !== null && s.id !== open?.id && onDay(s))
        .sort(byStart);
      const meals: Meal[] = overview.meals.filter(onDay).sort(byStart);
      const diapers: Diaper[] = overview.diapers.filter((d) => dayKey(d.changed_at) === day);
      const band = (s: Sleep, live: boolean): WeekBand => {
        const left = axisOffset(day, s.started_at);
        return { id: s.id, left, right: Math.max(left, axisOffset(day, s.ended_at ?? now)), live };
      };
      const bands = sleeps.map((s) => band(s, false));
      if (open && onDay(open)) bands.push(band(open, true));
      return {
        day,
        label: formatWeekRowDay(day),
        totals: `${formatHoursMinutes(totalMinutes(sleeps))} søvn · ${meals.length} mål · ${diaperCount(diapers.length)}`,
        bands,
        marks: [
          ...meals.map((m) => ({ id: m.id, role: m.meal_type, time: m.started_at })),
          ...diapers.map((d) => ({ id: d.id, role: "diaper" as const, time: d.changed_at })),
        ]
          .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
          .map(({ id, role, time }) => ({ id, role, at: axisOffset(day, time) })),
      };
    });
}

/** No sleep, meal or diaper on any of the rows' days: the week section shows its empty card. */
export function weekIsEmpty(rows: readonly WeekRowData[]): boolean {
  return rows.every((r) => r.bands.length === 0 && r.marks.length === 0);
}

/** The day view of `day` (Story 5.3 builds the route). */
export const dayHref = (day: string) => `${HOME_PATH}/${day}`;

// --- Positions as CSS, so they scale with the row width ----------------------------------

const pct = (fraction: number) => `${Number((fraction * 100).toFixed(4))}%`;

/**
 * The push rule of generator `week_row` (centre = max(own position, previous centre + 13 px))
 * unrolled into terms: mark i sits at the largest `fraction_j · width + (i − j) · 13 px` over
 * j ≤ i. One term per earlier mark keeps it exact at any width without measuring the row.
 * A term equal in fraction to the one before it can never win and is left out.
 */
export function markTerms(fractions: readonly number[], gapPx = MARK_GAP_PX): Array<Array<[number, number]>> {
  return fractions.map((_, i) => {
    const terms: Array<[number, number]> = [];
    for (let j = 0; j <= i; j++) {
      if (j > 0 && fractions[j] === fractions[j - 1]) continue;
      terms.push([fractions[j], (i - j) * gapPx]);
    }
    return terms;
  });
}

/** The CSS length of a mark centre from its terms: "30%" or "max(30%, calc(25% + 13px))". */
export function termsCss(terms: ReadonlyArray<[number, number]>): string {
  const parts = terms.map(([f, px]) => (px === 0 ? pct(f) : `calc(${pct(f)} + ${px}px)`));
  return parts.length === 1 ? parts[0] : `max(${parts.join(", ")})`;
}

/** Mark centres in px for an axis `widthPx` wide (the same rule, for tests and checks). */
export function markCentresPx(fractions: readonly number[], widthPx: number, gapPx = MARK_GAP_PX): number[] {
  return markTerms(fractions, gapPx).map((terms) => Math.max(...terms.map(([f, px]) => f * widthPx + px)));
}

/**
 * A band's left edge and width as CSS: as long as the sleep, at least 20 px, and never past
 * the right edge of the axis (generator `week_row`: the minimum first, then the clamp).
 */
export function bandCss(band: Pick<WeekBand, "left" | "right">): { left: string; width: string } {
  return {
    left: pct(band.left),
    width: `min(max(${pct(band.right - band.left)}, ${BAND_MIN_PX}px), ${pct(1 - band.left)})`,
  };
}
