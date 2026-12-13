// Bokmål copy and error sorting for the Søvn tab (Stories 2.3 and 2.4).
import { ApiError } from "@/lib/api/client";
import { errorMessage, sleepOverlapMessage } from "@/lib/errors";
import { formatClock } from "@/lib/time";
import type { Quality } from "./api";

export const QUALITY_OPTIONS: readonly { value: Quality; label: string }[] = [
  { value: "calm", label: "Rolig" },
  { value: "restless", label: "Urolig" },
  { value: "not_rated", label: "Ikke vurdert" },
];

export const SLEEP_MESSAGES = {
  startFailed: "Fikk ikke startet søvnen",
  startKept: (clock: string) => `Starttid kl. ${clock} er tatt vare på.`,
  wakeFailed: "Fikk ikke lagret oppvåkningen",
  wakeKept: (clock: string) => `Våknet kl. ${clock} er tatt vare på.`,
  retryHint: "Sjekk nettet og trykk Prøv igjen.",
  wakeMissing: (name: string) => `Skriv inn når ${name} våknet.`,
  setToNow: "Satt til nå. Trykk for å endre.",
  qualityFailed: "Fikk ikke lagret søvnkvaliteten",
  qualityKept: "Kvaliteten står som før. Sjekk nettet og prøv igjen.",
  deleteFailed: "Fikk ikke slettet søvnen",
  deleteKept: "Søvnen er ikke slettet. Sjekk nettet og prøv igjen.",
  today: "I dag",
  earlierToday: "Tidligere i dag",
  todayTotal: (duration: string) => `${duration} søvn`,
  noneToday: "Ingen søvn logget i dag.",
  qualityAnyTime: "Søvnkvalitet kan endres når som helst.",
  fixTimes: "Tidspunkter rettes ved å slette og legge inn på nytt.",
  qualityQuestion: (range: string) => `Hvordan var søvnen ${range}?`,
  deleteLabel: (clock: string) => `Slett søvn kl. ${clock}`,
  deleteConfirm: (clock: string) => `Slette søvn kl. ${clock}?`,
  deleteDetail: "Kan ikke angres.",
} as const;

/**
 * The request may not have reached the server, or the server failed: keep the payload and
 * offer "Prøv igjen" with the identical body.
 */
export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.code === "network_error" || error.status >= 500;
}

/** The clashing sleep of a sleep_overlap as clock times for sleepOverlapMessage; null without details. */
export function overlapClock(error: ApiError): { start: string; end: string | null } | null {
  const conflict = error.details?.conflict;
  if (!conflict?.started_at) return null;
  return { start: formatClock(conflict.started_at), end: conflict.ended_at ? formatClock(conflict.ended_at) : null };
}

/** The message for an error that is not retryable; a sleep_overlap names the clashing sleep. */
export function failureMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage("internal_error");
  if (error.code === "sleep_overlap") return sleepOverlapMessage(overlapClock(error));
  return errorMessage(error.code);
}
