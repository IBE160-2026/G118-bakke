// The meal form's state and its one way to the create contract (Story 3.2). The manual form
// and the AI draft confirm (Story 4.4) both build their body with `toCreatePayload()`.
import { z } from "zod";
import { ApiError } from "@/lib/api/client";
import { atLocalTime, formatClock, resolveDraftTime } from "@/lib/time";
import type { BottleSubtype, MealCreate, MealItemCreate, MealType, Side, Unit } from "./api";
import { fieldMessage, MEAL_MESSAGES } from "./messages";

export const UNITS: readonly Unit[] = ["ml", "g", "dl", "ss", "ts", "stk"];
export const MAX_ITEMS = 20;
export const NAME_MAX = 80;
const DURATION_MAX = 600;
const AMOUNT_ML_MAX = 2000;
const AMOUNT_MAX = 10_000;

/** One "Matvarer" row, as typed. `key` is stable across edits (React key, error mapping). */
export type FoodRow = { key: string; name: string; amount: string };

/**
 * Everything the parent has typed, as strings, so a draft (Story 4.4) can seed it once.
 * `time` null means untouched: it follows the clock (or is empty with `?dato=`).
 */
export type MealFormState = {
  type: MealType | null;
  time: string | null;
  duration: string;
  side: Side | null;
  amountMl: string;
  bottleSubtype: BottleSubtype | null;
  items: FoodRow[];
};

/** Field help keyed by the server's flattened paths; `items[i]` is the form's row i. */
export type FieldErrors = Record<string, string>;

let rowCounter = 0;
export function newFoodRow(name = "", amount = ""): FoodRow {
  rowCounter += 1;
  return { key: `food-${rowCounter}`, name, amount };
}

export function emptyMealForm(type: MealType | null = null): MealFormState {
  return { type, time: null, duration: "", side: null, amountMl: "", bottleSubtype: null, items: [newFoodRow()] };
}

const MINUTE = 60_000;
const WHOLE = /^\d+$/;

/** A whole number typed as digits only, else null. */
function wholeNumber(text: string): number | null {
  const value = text.trim();
  return WHOLE.test(value) ? Number(value) : null;
}

/** The breastfeeding duration when it is a whole 1–600, else null. */
export function validDuration(text: string): number | null {
  const minutes = wholeNumber(text);
  return minutes !== null && minutes >= 1 && minutes <= DURATION_MAX ? minutes : null;
}

/**
 * The time field's text: what was typed, else (untouched) empty with `?dato=`, else now; for
 * breastfeeding now − duration (AD-10), and empty until the duration is valid (screen 11).
 */
export function shownTime(state: MealFormState, now: Date, dato: string | null): string {
  if (state.time !== null) return state.time;
  if (dato) return "";
  if (state.type === "breastfeeding" && validDuration(state.duration) === null) return "";
  return formatClock(untouchedStart(state, now).toISOString());
}

/** The start an untouched time field stands for, to the second. */
function untouchedStart(state: MealFormState, now: Date): Date {
  const minutes = state.type === "breastfeeding" ? validDuration(state.duration) : null;
  return minutes ? new Date(now.getTime() - minutes * MINUTE) : now;
}

export type ParsedAmount = { amount: number | null; unit: Unit | null };

const AMOUNT_TEXT = /^(\d+(?:[.,]\d+)?|\d*½)\s*([\p{L}]+)?$/u;

/**
 * An amount chip's text: a number with "," or "." ("1,5"), "½" or "1½", and an optional unit
 * (`ml g dl ss ts stk`, any case). Empty is no amount. Null when the text is not an amount,
 * the unit is unknown, or the number is not above 0 and at most 10 000.
 */
export function parseAmount(text: string): ParsedAmount | null {
  const value = text.trim();
  if (!value) return { amount: null, unit: null };
  const match = AMOUNT_TEXT.exec(value);
  if (!match) return null;
  const [, number, unitText] = match;
  const amount = number.endsWith("½") ? Number(number.slice(0, -1) || "0") + 0.5 : Number(number.replace(",", "."));
  const unit = unitText ? (unitText.toLowerCase() as Unit) : null;
  if (unit !== null && !UNITS.includes(unit)) return null;
  if (!Number.isFinite(amount) || amount <= 0 || amount > AMOUNT_MAX) return null;
  return { amount, unit };
}

/** The display name the server stores: NFC, trimmed, inner whitespace collapsed. */
const cleanName = (name: string) => name.normalize("NFC").split(/\s+/).filter(Boolean).join(" ");

const isBlankRow = (row: FoodRow) => !row.name.trim() && !row.amount.trim();

// The client pre-check mirrors the server's field rules; the server decides (AD-10).
const startedAt = z.iso.datetime({ offset: true });
const mealSchema = z.discriminatedUnion("meal_type", [
  z.object({
    meal_type: z.literal("breastfeeding"),
    started_at: startedAt,
    duration_minutes: z.number().int().min(1).max(DURATION_MAX),
    side: z.enum(["left", "right", "both"]).optional(),
  }),
  z.object({
    meal_type: z.literal("bottle"),
    started_at: startedAt,
    amount_ml: z.number().int().min(1).max(AMOUNT_ML_MAX),
    bottle_subtype: z.enum(["expressed_breast_milk", "formula"]),
  }),
  z.object({
    meal_type: z.literal("solids"),
    started_at: startedAt,
    items: z
      .array(
        z.object({
          name: z.string().min(1).max(NAME_MAX),
          amount: z.number().gt(0).max(AMOUNT_MAX).optional(),
          unit: z.enum(UNITS as [Unit, ...Unit[]]).optional(),
        }),
      )
      .min(1)
      .max(MAX_ITEMS),
  }),
]);

/** A zod/server path as one flat string: ["items", 0, "name"] -> "items[0].name". */
export function flattenPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((out, part) => {
    if (typeof part === "number") return `${out}[${part}]`;
    return out ? `${out}.${String(part)}` : String(part);
  }, "");
}

/** Body item index -> form row index, through the row keys sent with the body. */
function toRowPath(path: string, rowKeys: readonly string[], rows: readonly FoodRow[]): string | null {
  const match = /^items\[(\d+)\](.*)$/.exec(path);
  if (!match) return path;
  const row = rows.findIndex((r) => r.key === rowKeys[Number(match[1])]);
  return row < 0 ? null : `items[${row}]${match[2]}`;
}

/** The paths the form shows for each type. */
function shownPath(type: MealType, path: string): boolean {
  if (path === "started_at") return true;
  if (type === "breastfeeding") return path === "duration_minutes";
  if (type === "bottle") return path === "amount_ml" || path === "bottle_subtype";
  return path === "items" || /^items\[\d+\]\.(name|amount|unit)$/.test(path);
}

/** A create body without its client id, and which form row each of its items came from. */
export type Payload = { body: MealCreate; rowKeys: string[] };

export type PayloadResult = ({ ok: true } & Payload) | { ok: false; errors: FieldErrors };

/**
 * The one way from form state to the create contract. `now` is the instant of the tap: an
 * untouched time is that instant (breastfeeding: minus the duration); a typed time is the
 * latest such clock time at or before now, or that time on `dato`. Blank food rows are
 * dropped. Returns the body, or bokmål help keyed by field path. Never checks the future:
 * the server decides.
 */
export function toCreatePayload(state: MealFormState, { now, dato }: { now: Date; dato: string | null }): PayloadResult {
  const errors: FieldErrors = {};
  const type = state.type;
  if (!type) return { ok: false, errors: {} };

  let started: Date | null;
  if (state.time === null) started = dato ? null : untouchedStart(state, now);
  else started = dato ? atLocalTime(dato, state.time) : resolveDraftTime(state.time, now);
  if (!started) errors.started_at = fieldMessage("started_at")!;
  const started_at = started?.toISOString() ?? "";

  let body: MealCreate;
  const rowKeys: string[] = [];
  if (type === "breastfeeding") {
    const minutes = wholeNumber(state.duration);
    if (minutes === null) errors.duration_minutes = fieldMessage("duration_minutes")!;
    body = { meal_type: type, started_at, duration_minutes: minutes ?? 0 };
    if (state.side) body.side = state.side;
  } else if (type === "bottle") {
    const ml = wholeNumber(state.amountMl);
    if (ml === null) errors.amount_ml = fieldMessage("amount_ml")!;
    if (!state.bottleSubtype) errors.bottle_subtype = fieldMessage("bottle_subtype")!;
    body = { meal_type: type, started_at, amount_ml: ml ?? 0, bottle_subtype: state.bottleSubtype ?? "formula" };
  } else {
    const items: MealItemCreate[] = [];
    state.items.forEach((row, index) => {
      if (isBlankRow(row)) return;
      const name = cleanName(row.name);
      if (!name) errors[`items[${index}].name`] = fieldMessage("items[].name")!;
      const parsed = parseAmount(row.amount);
      if (!parsed) errors[`items[${index}].amount`] = fieldMessage("items[].amount")!;
      const item: MealItemCreate = { name };
      if (parsed?.amount != null) item.amount = parsed.amount;
      if (parsed?.unit) item.unit = parsed.unit;
      items.push(item);
      rowKeys.push(row.key);
    });
    if (items.length === 0) errors["items[0].name"] = MEAL_MESSAGES.noFood;
    body = { meal_type: type, started_at, items };
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const check = mealSchema.safeParse(body);
  if (!check.success) {
    for (const issue of check.error.issues) {
      const path = toRowPath(flattenPath(issue.path), rowKeys, state.items);
      const message = path ? fieldMessage(path) : null;
      if (path && message && !(path in errors)) errors[path] = message;
    }
    // A rule the form has no field for still blocks the send.
    if (Object.keys(errors).length === 0) errors.items = fieldMessage("items")!;
    return { ok: false, errors };
  }
  return { ok: true, body, rowKeys };
}

/**
 * A rejected create's field errors on the form: each server path that the form shows for
 * this type, in bokmål (`in_future` on the time field). `unmapped` is true when any path has
 * no field here, or the error carried none, so the screen shows a banner as well.
 */
export function serverFieldErrors(
  error: ApiError,
  state: MealFormState,
  rowKeys: readonly string[],
): { errors: FieldErrors; unmapped: boolean } {
  const errors: FieldErrors = {};
  const entries = Object.keys(error.fields ?? {});
  let unmapped = entries.length === 0;
  for (const serverPath of entries) {
    const path = state.type ? toRowPath(serverPath, rowKeys, state.items) : null;
    const message = path && state.type && shownPath(state.type, path) ? fieldMessage(path, error.code) : null;
    if (path && message) errors[path] = message;
    else unmapped = true;
  }
  return { errors, unmapped };
}
