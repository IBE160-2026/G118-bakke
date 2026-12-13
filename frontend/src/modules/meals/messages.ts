// Bokmål copy, option labels and error sorting for the meal form (Story 3.2).
import { ApiError } from "@/lib/api/client";
import type { BottleSubtype, MealType, Side } from "./api";

export const MEAL_TYPES: readonly MealType[] = ["breastfeeding", "bottle", "solids"];

export const SIDE_OPTIONS: readonly { value: Side; label: string }[] = [
  { value: "left", label: "Venstre" },
  { value: "right", label: "Høyre" },
  { value: "both", label: "Begge" },
];

export const BOTTLE_OPTIONS: readonly { value: BottleSubtype; label: string }[] = [
  { value: "expressed_breast_milk", label: "Morsmelk" },
  { value: "formula", label: "Morsmelkerstatning" },
];

export const MEAL_MESSAGES = {
  title: "Nytt måltid",
  question: "Hva slags måltid?",
  pickType: "Velg hva slags måltid først.",
  save: "Lagre måltid",
  retry: "Prøv igjen",
  saveFailed: "Fikk ikke lagret",
  saveKept: "Skjemaet er tatt vare på. Sjekk nettet.",
  addFood: "Legg til matvare",
  foodPlaceholder: (name: string) => `Hva spiste ${name}?`,
  noFood: "Skriv inn minst én matvare.",
  deleteFailed: "Fikk ikke slettet måltidet",
  deleteKept: "Måltidet er ikke slettet. Sjekk nettet og prøv igjen.",
} as const;

/** Field help per flattened field path (`items[3].amount` is looked up as `items[].amount`). */
const FIELD_MESSAGES: Record<string, string> = {
  started_at: "Skriv inn et klokkeslett, for eksempel 08:30.",
  duration_minutes: "Skriv varigheten i hele minutter, fra 1 til 600.",
  amount_ml: "Skriv mengden i hele ml, fra 1 til 2000.",
  bottle_subtype: "Velg hva som var i flasken.",
  items: "Skriv inn fra 1 til 20 matvarer.",
  "items[].name": "Skriv navnet på matvaren, høyst 80 tegn.",
  "items[].amount": "Skriv mengden som 2, 1,5, ½ eller 2 ss.",
  "items[].unit": "Bruk ml, g, dl, ss, ts eller stk.",
};

/** An `in_future` error on these paths: what the parent reads on that field. */
const FUTURE_MESSAGES: Record<string, string> = {
  started_at: "Tidspunktet kan ikke være frem i tid.",
  duration_minutes: "Ammingen kan ikke slutte frem i tid.",
};

const generic = (path: string) => path.replace(/^items\[\d+\]/, "items[]");

/** The bokmål help for a field path, or null when the form has no field for it. */
export function fieldMessage(path: string, code?: string): string | null {
  if (code === "in_future") return FUTURE_MESSAGES[path] ?? null;
  return FIELD_MESSAGES[generic(path)] ?? null;
}

/**
 * The request may not have reached the server, or the server failed: keep the form and the
 * body, and offer "Prøv igjen" with the identical body (AD-26).
 */
export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.code === "network_error" || error.status >= 500;
}
