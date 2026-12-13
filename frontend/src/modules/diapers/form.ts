// The diaper form's state and its one way to the create contract (Story 7.4).
import { ApiError } from "@/lib/api/client";
import { atLocalTime, formatClock, resolveDraftTime } from "@/lib/time";
import type { DiaperColour, DiaperConsistency, DiaperCreate, DiaperKind } from "./api";
import { COMMENT_MAX, FIELD_MESSAGES, FUTURE_MESSAGE, hasDetails } from "./messages";

/**
 * Everything the parent has picked or typed. `time` null means untouched: it follows the
 * clock, or is empty and required with `?dato=` (a past day has no "now").
 */
export type DiaperFormState = {
  time: string | null;
  kind: DiaperKind | null;
  colour: DiaperColour | null;
  consistency: DiaperConsistency | null;
  comment: string;
};

/** Field help keyed by the API's field names (`changed_at`, `kind`, `colour`, `consistency`, `comment`). */
export type FieldErrors = Record<string, string>;

export const emptyDiaperForm = (): DiaperFormState => ({ time: null, kind: null, colour: null, consistency: null, comment: "" });

/** The time field's text: what was typed, else (untouched) empty with `?dato=`, else now. */
export function shownTime(state: DiaperFormState, now: Date, dato: string | null): string {
  if (state.time !== null) return state.time;
  return dato ? "" : formatClock(now.toISOString());
}

/** A new kind: colour and consistency go with a wet diaper, so they are cleared rather than hidden. */
export function withKind(state: DiaperFormState, kind: DiaperKind): DiaperFormState {
  return hasDetails(kind) ? { ...state, kind } : { ...state, kind, colour: null, consistency: null };
}

export type PayloadResult = { ok: true; body: DiaperCreate } | { ok: false; errors: FieldErrors };

/**
 * The one way from form state to the create contract, without the client id. `now` is the
 * instant of the tap: an untouched time is that instant; a typed time is the latest such clock
 * time at or before now, or that time on `dato`. A wet diaper never carries colour or
 * consistency; the comment is trimmed, empty is null. Never checks the future: the server decides.
 */
export function toCreatePayload(state: DiaperFormState, { now, dato }: { now: Date; dato: string | null }): PayloadResult {
  const errors: FieldErrors = {};
  let changed: Date | null;
  if (state.time === null) changed = dato ? null : now;
  else changed = dato ? atLocalTime(dato, state.time) : resolveDraftTime(state.time, now);
  if (!changed) errors.changed_at = FIELD_MESSAGES.changed_at;
  if (!state.kind) errors.kind = FIELD_MESSAGES.kind;
  const comment = state.comment.trim();
  if (comment.length > COMMENT_MAX) errors.comment = FIELD_MESSAGES.comment;
  if (!changed || !state.kind || Object.keys(errors).length > 0) return { ok: false, errors };
  const details = hasDetails(state.kind);
  return {
    ok: true,
    body: {
      changed_at: changed.toISOString(),
      kind: state.kind,
      colour: details ? state.colour : null,
      consistency: details ? state.consistency : null,
      comment: comment || null,
    },
  };
}

const ALWAYS_SHOWN = new Set(["changed_at", "kind", "comment"]);
const DETAIL_FIELDS = new Set(["colour", "consistency"]);

/**
 * A rejected create's field errors on the form, in bokmål (`in_future` on the time field).
 * `unmapped` is true when a field is not on the form as it is now (colour and consistency show
 * only for `kind` dirty or both), or the error named none, so the screen shows a banner as well.
 */
export function serverFieldErrors(error: ApiError, kind: DiaperKind | null): { errors: FieldErrors; unmapped: boolean } {
  const errors: FieldErrors = {};
  const names = Object.keys(error.fields ?? {});
  let unmapped = names.length === 0;
  for (const name of names) {
    if (!ALWAYS_SHOWN.has(name) && !(DETAIL_FIELDS.has(name) && hasDetails(kind))) {
      unmapped = true;
      continue;
    }
    errors[name] = error.code === "in_future" && name === "changed_at" ? FUTURE_MESSAGE : FIELD_MESSAGES[name];
  }
  return { errors, unmapped };
}
