"use client";

import { useId } from "react";
import { Pictogram } from "@/components/pictograms";
import { ROLE_CLASS, ROLE_NAME, ROLE_PICTOGRAM } from "@/components/ui/roles";
import { cn } from "@/lib/utils";
import type { MealType } from "../api";
import { MEAL_MESSAGES, MEAL_TYPES } from "../messages";

export type MealTypePickerProps = {
  value: MealType | null;
  onChange: (type: MealType) => void;
  disabled?: boolean;
  /** 104 px tiles (the sentence step, screen 07) instead of 84 px (the manual form). */
  tall?: boolean;
  className?: string;
};

/**
 * "Hva slags måltid?" with three 84 px (or 104 px) role tiles (Amming, Flaske, Fast føde) as one radio
 * group. The selected tile gets a 2.5 px role-ink edge and a filled role-ink check disc.
 * Native radios, so arrow keys move the selection; the tiles share the row and may shrink.
 */
export function MealTypePicker({ value, onChange, disabled = false, tall = false, className }: MealTypePickerProps) {
  const name = useId();
  const labelId = useId();
  return (
    <div role="radiogroup" aria-labelledby={labelId} className={cn("flex flex-col gap-2", className)}>
      <span id={labelId} className="text-label text-ink">
        {MEAL_MESSAGES.question}
      </span>
      <div className="flex w-full gap-tile-gap">
        {MEAL_TYPES.map((type) => {
          const selected = type === value;
          const role = ROLE_CLASS[type];
          return (
            <label
              key={type}
              data-selected={selected || undefined}
              className={cn(
                "relative flex min-w-0 flex-1 basis-0 flex-col justify-between rounded-(--type-picker-tile-rounded) border-[2.5px] p-3",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy",
                tall ? "h-[104px]" : "h-[84px]",
                role.fill,
                role.ink,
                selected ? role.edge : "border-transparent",
                disabled && "opacity-45",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={name}
                value={type}
                checked={selected}
                disabled={disabled}
                onChange={() => {
                  if (!disabled) onChange(type);
                }}
              />
              <Pictogram name={ROLE_PICTOGRAM[type]} size={26} />
              {selected ? (
                <span
                  data-testid="type-check"
                  className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-pill bg-current"
                >
                  <Pictogram name="check" size={16} strokeWidth={2.4} className="text-surface" />
                </span>
              ) : null}
              <span className="truncate text-title">{ROLE_NAME[type]}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
