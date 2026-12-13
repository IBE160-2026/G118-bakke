// The day view `/oversikt/{dato}` (Story 5.3, screens 04 and 20): pure helpers, testable
// without rendering.
import { ROLE_NAME, type Role } from "@/components/ui/roles";
import { dayKey, elapsedMinutes, formatClock, formatDuration, formatShortDate, sevenDayWindow } from "@/lib/time";
import { colourLabel, consistencyLabel, diaperCount, kindLabel } from "@/modules/diapers/messages";
import { BOTTLE_OPTIONS } from "@/modules/meals/messages";
import { QUALITY_OPTIONS } from "@/modules/sleep/messages";
import type { Overview } from "./api";
import { totalMinutes } from "./hooks";
import { SIDE_TEXT, type BoardEntry } from "./today";

const lower = (text: string) => text.toLocaleLowerCase("nb-NO");

/** The role as a word inside a sentence: "søvn", "fast føde". */
export const roleWord = (role: Role) => lower(ROLE_NAME[role]);

export const DAY_MESSAGES = {
  noEvents: "Ingen hendelser",
  meals: (n: number) => (n === 1 ? "1 måltid" : `${n} måltider`),
  loadFailed: "Fikk ikke hentet hendelsene",
  retry: "Prøv igjen",
  /** The load retry's accessible name: holds the visible "Prøv igjen". */
  retryLoad: "Prøv igjen å hente hendelsene",
  emptyTitle: "Ingen hendelser denne dagen.",
  emptyDetail: "Du kan legge inn søvn, måltider og bleier i ettertid.",
  emptySleep: "Søvn",
  emptyMeal: "Måltid",
  emptyDiaper: "Bleie",
  entries: "Dagens hendelser",
  deleteLabel: (role: Role, clock: string) => `Slett ${roleWord(role)} kl. ${clock}`,
  deleteConfirm: (role: Role, clock: string) => `Slette ${roleWord(role)} kl. ${clock}?`,
  deleteDetail: "Kan ikke angres.",
} as const;

/**
 * The header subline: "Søvn {varighet} · {n} måltider · {m} bleier" (the sum of the server's
 * `duration_minutes`; the open sleep counts 0), "Ingen hendelser" for an empty day, and blank
 * while there is no overview yet.
 */
export function daySubline(overview: Overview | undefined, entries: readonly BoardEntry[]): string {
  if (!overview) return "";
  if (entries.length === 0) return DAY_MESSAGES.noEvents;
  const sleeps = entries.flatMap((e) => (e.kind === "sleep" ? [e.sleep] : []));
  const meals = entries.filter((e) => e.kind === "meal").length;
  const diapers = entries.filter((e) => e.kind === "diaper").length;
  return `Søvn ${formatDuration(totalMinutes(sleeps))} · ${DAY_MESSAGES.meals(meals)} · ${diaperCount(diapers)}`;
}

export type EntryRowText = {
  /** Start time, "15:30". */
  time: string;
  /** Role and value, "Flaske · 180 ml". */
  title: string;
  /** The detail line ("morsmelkerstatning"); empty when there is none. */
  detail: string;
};

/**
 * The end of a sleep that ended on a later local day: "til 06:20 neste dag" on the next day,
 * else "til 13. des kl. 06:20". Null when it ended the day it started.
 */
function untilText(startedAt: string, endedAt: string, now: Date): string | null {
  const start = dayKey(startedAt);
  const end = dayKey(endedAt);
  if (end <= start) return null;
  // The window ending on the end's day lists the day before it at index 5.
  if (sevenDayWindow(end).days[5] === start) return `til ${formatClock(endedAt)} neste dag`;
  return `til ${formatShortDate(endedAt, now)} kl. ${formatClock(endedAt)}`;
}

const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

/**
 * The text of a day-view entry row (generator `entry_text(long=True)`). A missing value leaves
 * its part out. The open sleep runs live: "pågår · {varighet}" from `now`, floored.
 */
export function entryRowText(entry: BoardEntry, now: Date): EntryRowText {
  const time = formatClock(entry.startedAt);
  const role = ROLE_NAME[entry.role];
  if (entry.kind === "sleep") {
    const sleep = entry.sleep;
    if (entry.live) return { time, title: role, detail: `pågår · ${formatDuration(elapsedMinutes(sleep.started_at, now))}` };
    const quality = QUALITY_OPTIONS.find((o) => o.value === sleep.quality);
    const until = sleep.ended_at ? untilText(sleep.started_at, sleep.ended_at, now) : null;
    return {
      time,
      title: join(role, sleep.duration_minutes === null ? null : formatDuration(sleep.duration_minutes)),
      detail: join(until, quality ? lower(quality.label) : null),
    };
  }
  if (entry.kind === "diaper") {
    const diaper = entry.diaper;
    return {
      time,
      title: join(role, lower(kindLabel(diaper.kind))),
      detail: join(
        diaper.colour ? lower(colourLabel(diaper.colour)) : null,
        diaper.consistency ? lower(consistencyLabel(diaper.consistency)) : null,
        diaper.comment,
      ),
    };
  }
  const meal = entry.meal;
  switch (meal.meal_type) {
    case "breastfeeding":
      return {
        time,
        title: join(role, meal.duration_minutes === null ? null : `${meal.duration_minutes} min`),
        detail: meal.side ? SIDE_TEXT[meal.side] : "",
      };
    case "bottle": {
      const content = BOTTLE_OPTIONS.find((o) => o.value === meal.bottle_subtype);
      return {
        time,
        title: join(role, meal.amount_ml === null ? null : `${meal.amount_ml} ml`),
        detail: content ? lower(content.label) : "",
      };
    }
    case "solids": {
      const names = meal.items.map((i) => lower(i.name)).join(", ");
      const fresh = meal.items.filter((i) => i.first_for_child).map((i) => lower(i.name));
      return { time, title: role, detail: join(names, fresh.length > 0 ? `ny: ${fresh.join(", ")}` : null) };
    }
  }
}
