"use client";

import { useId } from "react";
import { Pictogram } from "@/components/pictograms";
import { SecondaryButton } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
import { ROLE_CLASS, type Role } from "@/components/ui/roles";
import { cn } from "@/lib/utils";
import { MISSING_NOTES, rowMark, type DraftMarks } from "../draft";
import { MAX_ITEMS, NAME_MAX, newFoodRow, shownTime, type FieldErrors, type FoodRow, type MealFormState } from "../form";
import { BOTTLE_OPTIONS, MEAL_MESSAGES, SIDE_OPTIONS } from "../messages";

export type MealFormProps = {
  state: MealFormState;
  /** `freeze`: an untouched time was tapped into and now holds the value it showed (not an edit). */
  onChange: (next: MealFormState, change?: { freeze?: boolean }) => void;
  /** Field help keyed by flattened path (`started_at`, `items[0].name` …). */
  errors: FieldErrors;
  /** The current time: an untouched time field shows it. */
  now: Date;
  /** `?dato=`: the time fields start empty and are required. */
  dato: string | null;
  childName: string;
  disabled?: boolean;
  /**
   * Inside the AI draft card (Story 4.4): role-ink labels, and the fields marked as missing
   * from the sentence get a dashed role-ink edge and a role-ink note until touched.
   */
  draft?: { marks: DraftMarks; onTouch?: (path: string) => void };
};

/**
 * The fields of one meal type (screens 11–13), fully controlled so the AI draft card
 * (screens 08, 14, 15) reuses it. Shows nothing until a type is chosen.
 */
export function MealForm({ state, onChange, errors, now, dato, childName, disabled = false, draft }: MealFormProps) {
  const noteId = useId();
  if (!state.type) return null;
  const role: Role = state.type;
  const set = (patch: Partial<MealFormState>) => onChange({ ...state, ...patch });
  const time = shownTime(state, now, dato);
  const labelRole = draft ? role : undefined;
  // A mark shows only while its field has no error (the error says more).
  const marked = (path: string) => Boolean(draft?.marks.has(path) && !errors[path]);
  const missing = (path: string) => (marked(path) ? { role, note: "" } : undefined);
  const describedBy = (path: string) => (marked(path) ? `${noteId}-${path}` : undefined);
  // Notes of fields that sit side by side go full width under the pair (screen 14).
  const notes = (entries: readonly (readonly [string, string])[]) => {
    const shown = entries.filter(([path]) => marked(path));
    return shown.length === 0 ? null : (
      <div className="-mt-1 flex flex-col gap-1">
        {shown.map(([path, text]) => (
          <MissingNote key={path} id={`${noteId}-${path}`} role={role}>
            {text}
          </MissingNote>
        ))}
      </div>
    );
  };
  const chipNote = (path: string, text: string) =>
    marked(path) ? <MissingNote role={role}>{text}</MissingNote> : null;
  const timeNote = state.type === "breastfeeding" ? MISSING_NOTES.startBreastfeeding : MISSING_NOTES.time;

  const timeField = (label: string, containerClassName: string) => (
    <Field
      label={label}
      type="time"
      name="started_at"
      value={time}
      required={dato !== null}
      disabled={disabled}
      onFocus={() => {
        draft?.onTouch?.("started_at");
        // Tapped into: stop following the clock so the value does not move under the parent.
        if (state.time === null && !dato && time) onChange({ ...state, time }, { freeze: true });
      }}
      onChange={(e) => set({ time: e.target.value })}
      error={errors.started_at}
      missing={missing("started_at")}
      labelRole={labelRole}
      aria-describedby={describedBy("started_at")}
      className="tabular-nums"
      containerClassName={containerClassName}
    />
  );

  if (state.type === "breastfeeding") {
    return (
      <>
        <div className="flex w-full gap-tile-gap">
          {timeField("Startet kl.", "min-w-0 flex-1")}
          <Field
            label="Varighet"
            name="duration_minutes"
            inputMode="numeric"
            autoComplete="off"
            placeholder="min"
            value={state.duration}
            disabled={disabled}
            onChange={(e) => set({ duration: e.target.value })}
            error={errors.duration_minutes}
            missing={missing("duration_minutes")}
            labelRole={labelRole}
            aria-describedby={describedBy("duration_minutes")}
            className="tabular-nums"
            containerClassName="min-w-0 flex-1"
          />
        </div>
        {notes([
          ["started_at", timeNote],
          ["duration_minutes", MISSING_NOTES.duration_minutes],
        ])}
        <div className="flex flex-col gap-2">
          <ChoiceChips
            label="Side"
            options={SIDE_OPTIONS}
            value={state.side}
            onChange={(side) => set({ side })}
            role="breastfeeding"
            name="side"
            disabled={disabled}
          />
          {chipNote("side", MISSING_NOTES.side)}
        </div>
      </>
    );
  }

  if (state.type === "bottle") {
    return (
      <>
        <div className="flex w-full gap-tile-gap">
          {timeField("Tid", "min-w-0 flex-1")}
          <Field
            label="Mengde"
            name="amount_ml"
            inputMode="numeric"
            autoComplete="off"
            placeholder="ml"
            value={state.amountMl}
            disabled={disabled}
            onChange={(e) => set({ amountMl: e.target.value })}
            error={errors.amount_ml}
            missing={missing("amount_ml")}
            labelRole={labelRole}
            aria-describedby={describedBy("amount_ml")}
            className="tabular-nums"
            containerClassName="min-w-0 flex-1"
          />
        </div>
        {notes([
          ["started_at", timeNote],
          ["amount_ml", MISSING_NOTES.amount_ml],
        ])}
        <div className="flex flex-col gap-2">
          <ChoiceChips
            label="Innhold"
            options={BOTTLE_OPTIONS}
            value={state.bottleSubtype}
            onChange={(bottleSubtype) => set({ bottleSubtype })}
            role="bottle"
            name="bottle_subtype"
            disabled={disabled}
            error={errors.bottle_subtype}
          />
          {chipNote("bottle_subtype", MISSING_NOTES.bottle_subtype)}
        </div>
      </>
    );
  }

  const setRow = (index: number, row: FoodRow) => set({ items: state.items.map((r, i) => (i === index ? row : r)) });
  const removeRow = (index: number) =>
    set({
      // The last row is cleared, not removed: there is always a row to type in.
      items:
        state.items.length === 1
          ? [{ ...state.items[0], name: "", amount: "" }]
          : state.items.filter((_, i) => i !== index),
    });

  return (
    <>
      {timeField("Tid", "w-[130px]")}
      {notes([["started_at", timeNote]])}
      <FoodList
        rows={state.items}
        errors={errors}
        placeholder={MEAL_MESSAGES.foodPlaceholder(childName)}
        disabled={disabled}
        draft={draft ? { role, marks: draft.marks } : undefined}
        onRow={setRow}
        onRemove={removeRow}
        onAdd={() => set({ items: [...state.items, newFoodRow()] })}
      />
    </>
  );
}

/** A role-ink note under a field marked as missing from the sentence. */
function MissingNote({ id, role, children }: { id?: string; role: Role; children: string }) {
  return (
    <p id={id} data-missing-note className={cn("text-caption font-medium", ROLE_CLASS[role].ink)}>
      {children}
    </p>
  );
}

function ErrorHelp({ id, children }: { id?: string; children: string }) {
  return (
    <p id={id} className="text-caption font-medium text-error-ink">
      {children}
    </p>
  );
}

type DraftRows = { role: Role; marks: DraftMarks };

type FoodListProps = {
  rows: FoodRow[];
  errors: FieldErrors;
  placeholder: string;
  disabled: boolean;
  draft?: DraftRows;
  onRow: (index: number, row: FoodRow) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
};

/** "Matvarer": 52 px rows with a name, a 64×36 amount chip and a 44 px remove control. */
function FoodList({ rows, errors, placeholder, disabled, draft, onRow, onRemove, onAdd }: FoodListProps) {
  const labelId = useId();
  const listHelpId = useId();
  const noteId = useId();
  const amountError = (index: number) => errors[`items[${index}].amount`] ?? errors[`items[${index}].unit`];
  // Marks show while their field has no error.
  const nameMissing = (row: FoodRow, index: number) =>
    Boolean(draft?.marks.has(rowMark(row.key, "name")) && !errors[`items[${index}].name`]);
  const amountMissing = (row: FoodRow, index: number) =>
    Boolean(draft?.marks.has(rowMark(row.key, "amount")) && !amountError(index));
  const noName = rows.some(nameMissing);
  const noAmount = rows.filter(amountMissing);
  const names = noAmount.map((row) => row.name.trim().toLocaleLowerCase("nb-NO")).filter(Boolean);
  // Name every marked row or none: a row without a name makes the note general.
  const amountNote = MISSING_NOTES.amountFor(names.length === noAmount.length ? names : []);
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      // A list-level error marks the list, so focus after a failed save lands on its first row.
      aria-invalid={errors.items ? true : undefined}
      aria-describedby={cn(errors.items && listHelpId, (noName || noAmount.length > 0) && noteId) || undefined}
      className="flex flex-col gap-2">
      <span id={labelId} className={cn("text-label", draft ? ROLE_CLASS[draft.role].ink : "text-ink")}>
        Matvarer
      </span>
      <ul className="flex flex-col gap-row-gap">
        {rows.map((row, index) => (
          <FoodRowInput
            key={row.key}
            row={row}
            index={index}
            nameError={errors[`items[${index}].name`]}
            amountError={amountError(index)}
            // Focus after a list-level error lands on the first row: its name also reads the error.
            listHelpId={index === 0 && errors.items ? listHelpId : undefined}
            placeholder={placeholder}
            disabled={disabled}
            draft={
              draft
                ? { role: draft.role, nameMissing: nameMissing(row, index), amountMissing: amountMissing(row, index), noteId }
                : undefined
            }
            onChange={(next) => onRow(index, next)}
            onRemove={() => onRemove(index)}
          />
        ))}
      </ul>
      {errors.items ? <ErrorHelp id={listHelpId}>{errors.items}</ErrorHelp> : null}
      {draft && (noName || noAmount.length > 0) ? (
        <div id={noteId} className="flex flex-col gap-0.5">
          {noName ? <MissingNote role={draft.role}>{MISSING_NOTES.foodName}</MissingNote> : null}
          {noAmount.length > 0 ? (
            <>
              <MissingNote role={draft.role}>{amountNote}</MissingNote>
              <p className={cn("text-caption", ROLE_CLASS[draft.role].ink)}>{MISSING_NOTES.amountHint}</p>
            </>
          ) : null}
        </div>
      ) : null}
      {rows.length < MAX_ITEMS ? (
        <SecondaryButton
          size="small"
          icon="plus"
          disabled={disabled}
          onClick={onAdd}
          className={draft ? cn("bg-transparent", ROLE_CLASS[draft.role].edge, ROLE_CLASS[draft.role].ink) : undefined}
        >
          {MEAL_MESSAGES.addFood}
        </SecondaryButton>
      ) : null}
    </div>
  );
}

type FoodRowInputProps = {
  row: FoodRow;
  index: number;
  nameError?: string;
  amountError?: string;
  /** The list-level error's id, on the first row only. */
  listHelpId?: string;
  placeholder: string;
  disabled: boolean;
  /** In the draft card: no row edge, filled amount chips, dashed role-ink marks for missing values. */
  draft?: { role: Role; nameMissing: boolean; amountMissing: boolean; noteId: string };
  onChange: (row: FoodRow) => void;
  onRemove: () => void;
};

function FoodRowInput({ row, index, nameError, amountError, listHelpId, placeholder, disabled, draft, onChange, onRemove }: FoodRowInputProps) {
  const nameHelpId = useId();
  const amountHelpId = useId();
  const n = index + 1;
  const role = draft ? ROLE_CLASS[draft.role] : null;
  return (
    <li className="flex flex-col gap-1">
      <div
        data-testid="food-row"
        className={cn(
          "flex h-13 w-full min-w-0 items-center gap-2 rounded-(--field-rounded) border-[1.5px] bg-(color:--field-background-color) pr-1 pl-4",
          nameError
            ? "border-transparent outline-2 outline-offset-[-2px] outline-danger"
            : draft?.nameMissing
              ? cn("border-transparent outline-2 outline-offset-[-2px] outline-dashed", role!.outline)
              : cn(
                  draft ? "border-transparent" : "border-control-edge",
                  "has-[.food-name:focus]:outline-2 has-[.food-name:focus]:outline-offset-[-2px] has-[.food-name:focus]:outline-navy",
                ),
          disabled && "opacity-45",
        )}
      >
        <input
          className="food-name h-full min-w-0 flex-1 bg-transparent text-body text-(color:--field-text-color) caret-navy placeholder:text-ink-sub focus:outline-none"
          aria-label={`Matvare ${n}`}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={cn(nameError ? nameHelpId : draft?.nameMissing ? draft.noteId : undefined, listHelpId) || undefined}
          placeholder={placeholder}
          maxLength={NAME_MAX}
          autoComplete="off"
          value={row.name}
          disabled={disabled}
          onChange={(e) => onChange({ ...row, name: e.target.value })}
        />
        {/* The amount chip is a 44 px target like every other control (DESIGN.md Do; the generator draws 36). */}
        <input
          className={cn(
            "h-11 w-16 shrink-0 rounded-amount border-[1.5px] bg-(color:--field-background-color) px-1 text-center text-[14px] text-(color:--field-text-color) tabular-nums caret-navy placeholder:text-ink-sub",
            "focus:outline-2 focus:outline-offset-[-2px] focus:outline-navy",
            amountError
              ? "border-transparent outline-2 outline-offset-[-2px] outline-danger focus:outline-danger"
              : draft?.amountMissing
                ? cn("border-transparent outline-2 outline-offset-[-2px] outline-dashed font-semibold", role!.outline, role!.focusOutline, role!.placeholder)
                : draft && row.amount.trim()
                  ? "border-transparent bg-lilac-ground"
                  : "border-control-edge",
          )}
          aria-label={`Mengde, matvare ${n}`}
          aria-invalid={amountError ? true : undefined}
          aria-describedby={amountError ? amountHelpId : draft?.amountMissing ? draft.noteId : undefined}
          placeholder={draft?.amountMissing ? "?" : "mengde"}
          autoComplete="off"
          value={row.amount}
          disabled={disabled}
          onChange={(e) => onChange({ ...row, amount: e.target.value })}
        />
        <button
          type="button"
          aria-label={`Fjern matvare ${n}`}
          disabled={disabled}
          onClick={onRemove}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-ink-sub transition-colors active:bg-quiet-lilac"
        >
          <Pictogram name="x" size={20} />
        </button>
      </div>
      {nameError ? <ErrorHelp id={nameHelpId}>{nameError}</ErrorHelp> : null}
      {amountError ? <ErrorHelp id={amountHelpId}>{amountError}</ErrorHelp> : null}
    </li>
  );
}
