"use client";

import { useId } from "react";
import { Pictogram } from "@/components/pictograms";
import { SecondaryButton } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/utils";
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
};

/**
 * The fields of one meal type (screens 11–13), fully controlled so the AI draft card
 * (Story 4.4) can reuse it. Shows nothing until a type is chosen.
 */
export function MealForm({ state, onChange, errors, now, dato, childName, disabled = false }: MealFormProps) {
  if (!state.type) return null;
  const set = (patch: Partial<MealFormState>) => onChange({ ...state, ...patch });
  const time = shownTime(state, now, dato);

  const timeField = (label: string, containerClassName: string) => (
    <Field
      label={label}
      type="time"
      name="started_at"
      value={time}
      required={dato !== null}
      disabled={disabled}
      onFocus={() => {
        // Tapped into: stop following the clock so the value does not move under the parent.
        if (state.time === null && !dato && time) onChange({ ...state, time }, { freeze: true });
      }}
      onChange={(e) => set({ time: e.target.value })}
      error={errors.started_at}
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
            className="tabular-nums"
            containerClassName="min-w-0 flex-1"
          />
        </div>
        <ChoiceChips
          label="Side"
          options={SIDE_OPTIONS}
          value={state.side}
          onChange={(side) => set({ side })}
          role="breastfeeding"
          name="side"
          disabled={disabled}
        />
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
            className="tabular-nums"
            containerClassName="min-w-0 flex-1"
          />
        </div>
        <div className="flex flex-col gap-2">
          <ChoiceChips
            label="Innhold"
            options={BOTTLE_OPTIONS}
            value={state.bottleSubtype}
            onChange={(bottleSubtype) => set({ bottleSubtype })}
            role="bottle"
            name="bottle_subtype"
            disabled={disabled}
          />
          {errors.bottle_subtype ? <ErrorHelp>{errors.bottle_subtype}</ErrorHelp> : null}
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
      <FoodList
        rows={state.items}
        errors={errors}
        placeholder={MEAL_MESSAGES.foodPlaceholder(childName)}
        disabled={disabled}
        onRow={setRow}
        onRemove={removeRow}
        onAdd={() => set({ items: [...state.items, newFoodRow()] })}
      />
    </>
  );
}

function ErrorHelp({ id, children }: { id?: string; children: string }) {
  return (
    <p id={id} className="text-caption font-medium text-error-ink">
      {children}
    </p>
  );
}

type FoodListProps = {
  rows: FoodRow[];
  errors: FieldErrors;
  placeholder: string;
  disabled: boolean;
  onRow: (index: number, row: FoodRow) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
};

/** "Matvarer": 52 px rows with a name, a 64×36 amount chip and a 44 px remove control. */
function FoodList({ rows, errors, placeholder, disabled, onRow, onRemove, onAdd }: FoodListProps) {
  const labelId = useId();
  const listHelpId = useId();
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      aria-describedby={errors.items ? listHelpId : undefined}
      className="flex flex-col gap-2">
      <span id={labelId} className="text-label text-ink">
        Matvarer
      </span>
      <ul className="flex flex-col gap-row-gap">
        {rows.map((row, index) => (
          <FoodRowInput
            key={row.key}
            row={row}
            index={index}
            nameError={errors[`items[${index}].name`]}
            amountError={errors[`items[${index}].amount`] ?? errors[`items[${index}].unit`]}
            placeholder={placeholder}
            disabled={disabled}
            onChange={(next) => onRow(index, next)}
            onRemove={() => onRemove(index)}
          />
        ))}
      </ul>
      {errors.items ? <ErrorHelp id={listHelpId}>{errors.items}</ErrorHelp> : null}
      {rows.length < MAX_ITEMS ? (
        <SecondaryButton size="small" icon="plus" disabled={disabled} onClick={onAdd}>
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
  placeholder: string;
  disabled: boolean;
  onChange: (row: FoodRow) => void;
  onRemove: () => void;
};

function FoodRowInput({ row, index, nameError, amountError, placeholder, disabled, onChange, onRemove }: FoodRowInputProps) {
  const nameHelpId = useId();
  const amountHelpId = useId();
  const n = index + 1;
  return (
    <li className="flex flex-col gap-1">
      <div
        data-testid="food-row"
        className={cn(
          "flex h-13 w-full min-w-0 items-center gap-2 rounded-(--field-rounded) border-[1.5px] bg-(color:--field-background-color) pr-1 pl-4",
          nameError
            ? "border-transparent outline-2 outline-offset-[-2px] outline-danger"
            : "border-control-edge has-[.food-name:focus]:outline-2 has-[.food-name:focus]:outline-offset-[-2px] has-[.food-name:focus]:outline-navy",
          disabled && "opacity-45",
        )}
      >
        <input
          className="food-name h-full min-w-0 flex-1 bg-transparent text-body text-(color:--field-text-color) caret-navy placeholder:text-ink-sub focus:outline-none"
          aria-label={`Matvare ${n}`}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? nameHelpId : undefined}
          placeholder={placeholder}
          maxLength={NAME_MAX}
          autoComplete="off"
          value={row.name}
          disabled={disabled}
          onChange={(e) => onChange({ ...row, name: e.target.value })}
        />
        <input
          className={cn(
            "h-9 w-16 shrink-0 rounded-amount border-[1.5px] bg-(color:--field-background-color) px-1 text-center text-[14px] text-(color:--field-text-color) tabular-nums caret-navy placeholder:text-ink-sub",
            "focus:outline-2 focus:outline-offset-[-2px] focus:outline-navy",
            amountError ? "border-transparent outline-2 outline-offset-[-2px] outline-danger focus:outline-danger" : "border-control-edge",
          )}
          aria-label={`Mengde, matvare ${n}`}
          aria-invalid={amountError ? true : undefined}
          aria-describedby={amountError ? amountHelpId : undefined}
          placeholder="mengde"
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
