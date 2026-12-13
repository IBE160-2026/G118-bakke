// Today on the Oversikt board (Story 5.1): pure helpers, testable without rendering.
import { ROLE_NAME } from "@/components/ui/roles";
import { dayKey, elapsedMinutes, formatClock, formatDayHeading, formatDuration } from "@/lib/time";
import { kindLabel } from "@/modules/diapers/messages";
import type { Diaper, Meal, Overview, Sleep } from "./api";

/**
 * One tile in the day band: a sleep (live when it is the open sleep), a meal or a diaper
 * change. `startedAt` is a diaper's `changed_at`, so every entry sorts on one instant.
 */
export type BoardEntry =
  | { kind: "sleep"; id: string; role: "sleep"; startedAt: string; live: boolean; sleep: Sleep }
  | { kind: "meal"; id: string; role: Meal["meal_type"]; startedAt: string; live: false; meal: Meal }
  | { kind: "diaper"; id: string; role: "diaper"; startedAt: string; live: false; diaper: Diaper };

const byStart = (a: BoardEntry, b: BoardEntry) =>
  new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * The entries that started on `localDate` (grouped by `dayKey(started_at)`, never split at
 * midnight): completed sleeps, the open sleep when it started that day, meals and diaper changes
 * (by `changed_at`), ordered by that instant, then id. A night sleep started yesterday is not a
 * tile today.
 */
export function todayEntries(overview: Overview, localDate: string): BoardEntry[] {
  const today = (iso: string) => dayKey(iso) === localDate;
  const open = overview.open_sleep;
  const entries: BoardEntry[] = [];
  for (const sleep of overview.sleeps) {
    if (sleep.ended_at === null || sleep.id === open?.id || !today(sleep.started_at)) continue;
    entries.push({ kind: "sleep", id: sleep.id, role: "sleep", startedAt: sleep.started_at, live: false, sleep });
  }
  if (open && today(open.started_at)) {
    entries.push({ kind: "sleep", id: open.id, role: "sleep", startedAt: open.started_at, live: true, sleep: open });
  }
  for (const meal of overview.meals) {
    if (!today(meal.started_at)) continue;
    entries.push({ kind: "meal", id: meal.id, role: meal.meal_type, startedAt: meal.started_at, live: false, meal });
  }
  for (const diaper of overview.diapers) {
    if (!today(diaper.changed_at)) continue;
    entries.push({ kind: "diaper", id: diaper.id, role: "diaper", startedAt: diaper.changed_at, live: false, diaper });
  }
  return entries.sort(byStart);
}

/** The amming side as detail text ("venstre side"). */
export const SIDE_TEXT: Record<NonNullable<Meal["side"]>, string> = {
  left: "venstre side",
  right: "høyre side",
  both: "begge sider",
};

export type TileText = {
  /** Start time, "13:05". */
  time: string;
  /** Role name, "Søvn". */
  role: string;
  /** The one visible detail ("45 min", "pågår", "180 ml", "Havregrøt", "skitten"); may be truncated. */
  detail: string;
  /** Kept visible after a truncated detail: " +1" for further fast føde items. */
  more: string | null;
  /** Read by screen readers only, after the detail (the amming side does not fit the tile). */
  srDetail: string | null;
};

/** The text of a day tile (DESIGN.md Day Tile): time, role name and one detail. */
export function tileText(entry: BoardEntry): TileText {
  const base = { time: formatClock(entry.startedAt), role: ROLE_NAME[entry.role], more: null, srDetail: null };
  if (entry.kind === "sleep") {
    return { ...base, detail: entry.live ? "pågår" : formatDuration(entry.sleep.duration_minutes ?? 0) };
  }
  if (entry.kind === "diaper") return { ...base, detail: kindLabel(entry.diaper.kind).toLocaleLowerCase("nb-NO") };
  const meal = entry.meal;
  switch (meal.meal_type) {
    case "breastfeeding": {
      const side = meal.side ? SIDE_TEXT[meal.side] : null;
      if (meal.duration_minutes === null) return { ...base, detail: side ?? "" };
      return { ...base, detail: `${meal.duration_minutes} min`, srDetail: side };
    }
    case "bottle":
      return { ...base, detail: meal.amount_ml === null ? "" : `${meal.amount_ml} ml` };
    case "solids": {
      const [first, ...rest] = meal.items;
      return { ...base, detail: first?.name ?? "", more: rest.length > 0 ? ` +${rest.length}` : null };
    }
  }
}

const DAY_MINUTES = 24 * 60;

/**
 * The board's status header. Sleeping: "{navn} sover nå" / "{date} · siden {tt:mm}". Awake:
 * the name / the date, plus " · våken i {varighet}" when the last wake-up is under 24 h old.
 * Without an overview (loading or failed): the name / the date.
 */
export function boardHeader(name: string, overview: Overview | undefined, now: Date): { title: string; subline: string } {
  const date = formatDayHeading(now);
  const open = overview?.open_sleep;
  if (open) return { title: `${name} sover nå`, subline: `${date} · siden ${formatClock(open.started_at)}` };
  const woke = overview?.last_sleep_ended_at;
  if (woke) {
    const minutes = elapsedMinutes(woke, now);
    if (minutes < DAY_MINUTES) return { title: name, subline: `${date} · våken i ${formatDuration(minutes)}` };
  }
  return { title: name, subline: date };
}
