// Bokmål text for every API error code (AD-16). The backend sends English debug messages only.
import type { ApiErrorCode } from "./api/client";

export const ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  validation_error: "Noe i skjemaet må rettes.",
  unauthorized: "Du er logget ut. Logg inn på nytt.",
  invalid_credentials: "Feil e-post eller passord.",
  not_found: "Fant det ikke. Det kan være slettet.",
  rate_limited: "For mange forsøk på kort tid. Vent litt og prøv igjen.",
  conflict: "Dette kolliderer med noe som allerede er lagret.",
  sleep_overlap: "Tidene overlapper med en annen søvn. Endre tidene, eller slett den andre søvnen først.",
  sleep_end_before_start: "Våknet må være etter sovnet.",
  sleep_already_completed: "Denne søvnen er allerede avsluttet.",
  in_future: "Tidspunktet kan ikke være frem i tid.",
  internal_error: "Noe gikk galt hos oss. Prøv igjen om litt.",
  network_error: "Fikk ikke kontakt. Sjekk nettet og prøv igjen.",
};

export function errorMessage(code: ApiErrorCode): string {
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.internal_error;
}

/**
 * Wording for a sleep_overlap error. `start`/`end` are already formatted clock times ("09:30").
 * - no conflict details: the generic text
 * - an open conflicting sleep (no end): "pågår"
 * - a completed conflicting sleep: its range
 */
export function sleepOverlapMessage(conflict?: { start: string; end?: string | null } | null): string {
  if (!conflict) return ERROR_MESSAGES.sleep_overlap;
  if (!conflict.end) {
    return `Overlapper med søvnen som pågår, startet kl. ${conflict.start}. Avslutt den eller slett den først.`;
  }
  return `Overlapper med søvnen ${conflict.start}–${conflict.end}. Endre tidene, eller slett den andre søvnen først.`;
}
