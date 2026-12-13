// Bokmål copy and option labels for diapers (Stories 7.4 and 7.5).
import type { DiaperColour, DiaperConsistency, DiaperKind } from "./api";

export const KIND_OPTIONS: readonly { value: DiaperKind; label: string }[] = [
  { value: "wet", label: "Våt" },
  { value: "dirty", label: "Skitten" },
  { value: "both", label: "Begge" },
];

export const COLOUR_OPTIONS: readonly { value: DiaperColour; label: string }[] = [
  { value: "yellow", label: "Gul" },
  { value: "brown", label: "Brun" },
  { value: "green", label: "Grønn" },
  { value: "black", label: "Svart" },
  { value: "other", label: "Annen" },
];

export const CONSISTENCY_OPTIONS: readonly { value: DiaperConsistency; label: string }[] = [
  { value: "runny", label: "Rennende" },
  { value: "soft", label: "Myk" },
  { value: "firm", label: "Fast" },
];

const label = <T extends string>(options: readonly { value: T; label: string }[], value: T) =>
  options.find((o) => o.value === value)?.label ?? "";

/** "Våt", "Skitten", "Begge". */
export const kindLabel = (kind: DiaperKind) => label(KIND_OPTIONS, kind);
export const colourLabel = (colour: DiaperColour) => label(COLOUR_OPTIONS, colour);
export const consistencyLabel = (consistency: DiaperConsistency) => label(CONSISTENCY_OPTIONS, consistency);

/** Colour and consistency are asked only for a dirty diaper or both. */
export const hasDetails = (kind: DiaperKind | null) => kind === "dirty" || kind === "both";

/** "1 bleie" / "{n} bleier". */
export const diaperCount = (n: number) => (n === 1 ? "1 bleie" : `${n} bleier`);

const KIND_COUNT: Record<DiaperKind, (n: number) => string> = {
  wet: (n) => (n === 1 ? "1 våt" : `${n} våte`),
  dirty: (n) => (n === 1 ? "1 skitten" : `${n} skitne`),
  both: (n) => `${n} begge`,
};

/** Today's line on the Bleie tab: "4 bleier · 3 våte, 1 skitten" (kinds in the order våt, skitten, begge). */
export function daySummary(diapers: readonly { kind: DiaperKind }[]): string {
  const kinds = KIND_OPTIONS.flatMap(({ value }) => {
    const n = diapers.filter((d) => d.kind === value).length;
    return n > 0 ? [KIND_COUNT[value](n)] : [];
  });
  return kinds.length > 0 ? `${diaperCount(diapers.length)} · ${kinds.join(", ")}` : diaperCount(0);
}

export const COMMENT_MAX = 500;

export const DIAPER_MESSAGES = {
  tab: "Bleie",
  newDiaper: "Nytt bleieskift",
  title: "Nytt bleieskift",
  save: "Lagre bleieskift",
  retry: "Prøv igjen",
  saveFailed: "Fikk ikke lagret",
  saveKept: "Skjemaet er tatt vare på. Sjekk nettet.",
  time: "Tid",
  kind: "Type",
  colour: "Farge",
  consistency: "Konsistens",
  comment: "Kommentar",
  today: "I dag",
  noneToday: "Ingen bleier logget i dag.",
  loadFailed: "Fikk ikke hentet siste bleie",
  emptyTitle: "Ingen bleier logget ennå.",
  emptyText: "Hvert bleieskift du logger havner her.",
  deleteFailed: "Fikk ikke slettet bleien",
  deleteKept: "Bleien er ikke slettet. Sjekk nettet og prøv igjen.",
} as const;

/** Field help per API field (`kind` is also the form's own pre-check). */
export const FIELD_MESSAGES: Record<string, string> = {
  changed_at: "Skriv inn et klokkeslett, for eksempel 08:30.",
  kind: "Velg våt, skitten eller begge.",
  colour: "Farge gjelder bare skitne bleier.",
  consistency: "Konsistens gjelder bare skitne bleier.",
  comment: `Kommentaren kan være høyst ${COMMENT_MAX} tegn.`,
};

/** An `in_future` error on the time: what the parent reads on that field. */
export const FUTURE_MESSAGE = "Tidspunktet kan ikke være frem i tid.";
