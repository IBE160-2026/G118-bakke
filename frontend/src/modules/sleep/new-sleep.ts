// Copy and rules for "Legg inn søvn" (screen 06, Story 2.5).
import type { SleepConflict } from "@/lib/api/client";
import { formatClock } from "@/lib/time";

export const NEW_SLEEP_MESSAGES = {
  title: "Legg inn søvn",
  save: "Lagre søvn",
  blocked: "Lagres når tidene ikke overlapper.",
  saveFailed: "Fikk ikke lagret søvnen",
  kept: (start: string, end: string) => `Tidene ${start}–${end} er tatt vare på.`,
  startMissing: (name: string) => `Skriv inn når ${name} sovnet.`,
  notBefore: (clock: string) => `Må være ${clock} eller tidligere`,
  notAfter: (clock: string) => `Må være ${clock} eller senere`,
} as const;

export type TimeField = "start" | "end";

/**
 * Which fields to mark after a sleep_overlap, with their help text (empty without details).
 * - The sent sleep starts before the other one: "Våknet" must be at or before its start.
 * - It starts inside a completed one: "Sovnet" must be at or after its end.
 * - It starts inside a running one: nothing after its start is free, so both times must be at
 *   or before that start (marking only "Våknet" would ask for a wake-up before "Sovnet").
 */
export function clashingFields(
  sentStartedAt: string,
  conflict: SleepConflict | null | undefined,
): Partial<Record<TimeField, string>> {
  if (!conflict?.started_at) return {};
  const before = NEW_SLEEP_MESSAGES.notBefore(formatClock(conflict.started_at));
  if (new Date(sentStartedAt).getTime() < new Date(conflict.started_at).getTime()) return { end: before };
  if (!conflict.ended_at) return { start: before, end: before };
  return { start: NEW_SLEEP_MESSAGES.notAfter(formatClock(conflict.ended_at)) };
}
