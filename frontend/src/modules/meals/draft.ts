// From an AI draft to the shared meal form (Story 4.4, AD-12). The draft only seeds the form
// state once; saving goes through the same `toCreatePayload()` as the manual form.
import type { MealDraft } from "@/modules/ai_draft/hooks";
import type { MealType, Unit } from "./api";
import { emptyMealForm, newFoodRow, type FoodRow, type MealFormState } from "./form";

/** Bokmål copy of the sentence and draft steps (screens 07, 08, 14, 15). */
export const DRAFT_MESSAGES = {
  sentenceLabel: "Beskriv det med en setning",
  dictateHint: "Du kan også diktere med tastaturet.",
  makeDraft: "Lag utkast",
  makingDraft: "Lager utkast …",
  nothingSaved: "Ingenting lagres før du har sjekket utkastet.",
  fillYourself: "Fyll ut selv i stedet",
  writeSentence: "Skriv en setning i stedet",
  noSentence: "Skriv en setning først.",
  checkTitle: "Sjekk utkastet",
  notSaved: (type: string) => `${type} · ikke lagret ennå`,
  youWrote: "Du skrev",
  draft: "Utkast",
  discard: "Forkast",
  saveFailed: "Fikk ikke lagret",
  draftKept: "Utkastet er tatt vare på. Sjekk nettet.",
  // No draft (screen 16, Story 4.5): the parent fills the fields with the sentence in view.
  noDraftTitle: "Fikk ikke laget utkast nå",
  noDraftLine: "Fyll ut feltene selv. Setningen din står under, så ingenting er tapt.",
  fillSubline: (type: string | null) => (type ? `${type} · fyll ut selv` : "Fyll ut selv"),
  // A question or a request for advice: one fixed text, nothing from the model (FR-13, NFR7).
  declinedTitle: "Barneloggen beskriver bare det du logger, og gir ikke råd.",
  declinedLine: "Skriv hva barnet spiste eller drakk, så lager vi et utkast.",
  // A draft made from a sentence that also asked something (`question_ignored`).
  questionLine: "Utkastet viser bare måltidet du skrev om.",
} as const;

/** The note of each marked field: the value was not in the sentence. */
export const MISSING_NOTES = {
  startBreastfeeding: "Starttid står ikke i setningen. Fyll inn.",
  time: "Tiden står ikke i setningen. Fyll inn.",
  duration_minutes: "Varigheten står ikke i setningen. Fyll inn.",
  amount_ml: "Mengden står ikke i setningen. Fyll inn.",
  side: "Siden står ikke i setningen. Velg, eller la den stå tom.",
  bottle_subtype: "Innholdet står ikke i setningen. Velg.",
  foodName: "Matvaren står ikke i setningen. Fyll inn.",
  amountFor: (names: readonly string[]) =>
    names.length === 0 ? "Mengden står ikke i setningen." : `Mengden for ${joinNames(names)} står ikke i setningen.`,
  amountHint: "Fyll inn, eller la den stå tom.",
} as const;

/** "a", "a og b", "a, b og c". */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} og ${names[names.length - 1]}`;
}

/**
 * Fields marked as missing from the sentence, as form paths: `started_at`, `duration_minutes`,
 * `side`, `amount_ml`, `bottle_subtype`, and food rows by their stable key (`rowMark`).
 */
export type DraftMarks = ReadonlySet<string>;

export const rowMark = (key: string, field: "name" | "amount") => `row:${key}:${field}`;

/** A draft amount as the amount chip's text, which `parseAmount` reads back: "½", "1½", "1,5", "2 ss". */
export function formatAmount(amount: number | null, unit: Unit | null): string {
  if (amount === null) return "";
  const whole = Math.floor(amount);
  const text =
    Math.abs(amount - whole - 0.5) < 1e-9 ? `${whole === 0 ? "" : whole}½` : String(amount).replace(".", ",");
  return unit ? `${text} ${unit}` : text;
}

/**
 * The form state and the missing marks of an `ok` draft with a meal type. `time` becomes a
 * typed time (resolved through `resolveDraftTime` when saved); a missing time stays
 * untouched, so it shows now (breastfeeding: now − duration) and is marked until touched.
 */
export function draftToForm(
  draft: MealDraft & { meal_type: MealType },
  missing: readonly string[],
): { state: MealFormState; marks: Set<string> } {
  const items: FoodRow[] = draft.items.map((item) => newFoodRow(item.name, formatAmount(item.amount, item.unit)));
  const state: MealFormState = {
    ...emptyMealForm(draft.meal_type),
    time: draft.time,
    duration: draft.duration_minutes?.toString() ?? "",
    side: draft.side,
    amountMl: draft.amount_ml?.toString() ?? "",
    bottleSubtype: draft.bottle_subtype,
  };
  if (items.length > 0) state.items = items;

  const marks = new Set<string>();
  const fieldsOfType: Record<MealType, readonly string[]> = {
    breastfeeding: ["duration_minutes", "side"],
    bottle: ["amount_ml", "bottle_subtype"],
    solids: [],
  };
  for (const path of missing) {
    if (path === "time") {
      // A typed time is never marked; only an empty one is.
      if (state.time === null) marks.add("started_at");
    } else if (fieldsOfType[draft.meal_type].includes(path)) {
      marks.add(path);
    } else if (draft.meal_type === "solids" && path === "items") {
      if (items.length === 0) marks.add(rowMark(state.items[0].key, "name"));
    } else {
      const match = /^items\[(\d+)\]\.amount$/.exec(path);
      const row = match && draft.meal_type === "solids" ? items[Number(match[1])] : undefined;
      if (row && !row.amount) marks.add(rowMark(row.key, "amount"));
    }
  }
  return { state, marks };
}

/** The marks left after an edit from `prev` to `next`: a touched field loses its mark. */
export function clearTouched(marks: DraftMarks, prev: MealFormState, next: MealFormState): DraftMarks {
  if (marks.size === 0) return marks;
  const left = new Set(marks);
  if (prev.time !== next.time) left.delete("started_at");
  if (prev.duration !== next.duration) left.delete("duration_minutes");
  if (prev.side !== next.side) left.delete("side");
  if (prev.amountMl !== next.amountMl) left.delete("amount_ml");
  if (prev.bottleSubtype !== next.bottleSubtype) left.delete("bottle_subtype");
  for (const row of prev.items) {
    const now = next.items.find((r) => r.key === row.key);
    if (!now || now.name !== row.name) left.delete(rowMark(row.key, "name"));
    if (!now || now.amount !== row.amount) left.delete(rowMark(row.key, "amount"));
  }
  return left.size === marks.size ? marks : left;
}
