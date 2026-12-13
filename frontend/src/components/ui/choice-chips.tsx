"use client";

import { useId } from "react";
import { Pictogram } from "@/components/pictograms";
import { cn } from "@/lib/utils";
import { ROLE_CLASS, type Role } from "./roles";

export type ChoiceOption<T extends string> = { value: T; label: string };

export type ChoiceChipsProps<T extends string> = {
  /** The question above the chips, e.g. "Hvordan var søvnen?" (Label 13/500). */
  label: string;
  options: readonly ChoiceOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** The form's role: the selected chip takes its fill and ink. */
  role: Role;
  name?: string;
  disabled?: boolean;
  /** Keep the question for screen readers only (e.g. chips on a sleep card). Default false. */
  hideLabel?: boolean;
  /** Error help below the chips (Error Wine 12/500); marks the group invalid and describes each chip. */
  error?: string;
  /**
   * Equal columns that wrap onto more rows, for a set too long for one row at 360 px (the five
   * diaper colours). Default: one row, widths weighted by label length.
   */
  columns?: number;
  className?: string;
};

/**
 * 44 px pill choice chips sharing one row with 8 px gaps (UX-DR8). Native radios, so arrow
 * keys move the selection. Widths are weighted by label length like the design generator,
 * and every chip may shrink, so a row never forces horizontal scroll at 360 px. With `columns`
 * the chips sit in an equal-width grid instead and wrap onto a second row.
 */
export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
  role,
  name,
  disabled = false,
  hideLabel = false,
  error,
  columns,
  className,
}: ChoiceChipsProps<T>) {
  const autoName = useId();
  const labelId = useId();
  const errorId = useId();
  const roleClass = ROLE_CLASS[role];
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      aria-invalid={error ? true : undefined}
      className={cn("flex flex-col gap-2", className)}
    >
      <span id={labelId} className={hideLabel ? "sr-only" : "text-label text-ink"}>
        {label}
      </span>
      <div
        className={columns ? "grid w-full gap-tile-gap" : "flex w-full gap-tile-gap"}
        style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              data-selected={selected || undefined}
              style={columns ? undefined : { flexGrow: Math.max(option.label.length, 6) + (selected ? 4 : 0) }}
              className={cn(
                "flex h-(--chip-choice-height) min-w-0 basis-0 items-center justify-center gap-1.5 rounded-(--chip-choice-rounded) px-3 text-[13.5px] transition-colors",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy",
                selected
                  ? cn("border-2 font-semibold", roleClass.fill, roleClass.ink, roleClass.edge)
                  : "border-[1.5px] border-control-edge bg-(color:--chip-choice-background-color) font-medium text-(color:--chip-choice-text-color) active:bg-quiet-lilac",
                disabled && "opacity-45",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={name ?? autoName}
                value={option.value}
                checked={selected}
                disabled={disabled}
                // On each chip, so the error is read wherever focus lands in the group.
                aria-describedby={error ? errorId : undefined}
                onChange={() => {
                  if (!disabled) onChange(option.value);
                }}
              />
              {selected ? <Pictogram name="check" size={18} strokeWidth={2.4} /> : null}
              <span className="truncate">{option.label}</span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="text-caption font-medium text-error-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
