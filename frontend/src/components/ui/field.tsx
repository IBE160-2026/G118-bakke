"use client";

import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { ROLE_CLASS, type Role } from "./roles";

export type FieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  id?: string;
  /** Supporting note below the field (Dusk Violet). Hidden while an error shows. */
  note?: string;
  /** Error help (Error Wine 12/500); also marks the field invalid. */
  error?: string;
  /** AI draft value missing from the sentence: dashed role-ink edge and a role-ink note. */
  missing?: { role: Role; note: string };
  /** Label colour follows the role inside a draft card. */
  labelRole?: Role;
  containerClassName?: string;
};

/**
 * Label above (13/500), a 52 px white field with a 14 px radius, a 1.5 px Control Edge and a
 * 16 px inset (UX-DR9). Focus is the designed 2 px navy outline on the field edge; error is
 * a 2 px Warning Red edge and missing a 2 px dashed role-ink edge, both kept while focused.
 * Never auto-filled.
 */
export function Field({
  label,
  id,
  note,
  error,
  missing,
  labelRole,
  className,
  containerClassName,
  "aria-describedby": callerDescribedBy,
  ...props
}: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const helpId = `${inputId}-help`;
  const help = error ?? missing?.note ?? note;
  const state = error ? "error" : missing ? "missing" : "default";

  return (
    <div className={cn("flex w-full flex-col gap-2", containerClassName)} data-state={state}>
      <label htmlFor={inputId} className={cn("text-label", labelRole ? ROLE_CLASS[labelRole].ink : "text-ink")}>
        {label}
      </label>
      <input
        {...props}
        id={inputId}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={cn(callerDescribedBy, help && helpId) || undefined}
        className={cn(
          "h-(--field-height) w-full min-w-0 rounded-(--field-rounded) border-[1.5px] border-control-edge bg-(color:--field-background-color) px-4 text-body text-(color:--field-text-color) caret-navy placeholder:text-ink-sub",
          "focus:outline-2 focus:outline-offset-[-2px] focus:outline-navy focus-visible:outline-offset-[-2px]",
          // Error and missing keep their edge while the user types in the field; the navy
          // caret shows where focus is.
          state === "error" &&
            "border-transparent outline-2 outline-offset-[-2px] outline-danger focus:outline-danger",
          state === "missing" &&
            cn("border-transparent outline-2 outline-offset-[-2px] outline-dashed", ROLE_CLASS[missing!.role].outline, ROLE_CLASS[missing!.role].focusOutline),
          "disabled:opacity-45",
          className,
        )}
      />
      {help ? (
        <p
          id={helpId}
          className={cn(
            "text-caption",
            state === "error" && "font-medium text-error-ink",
            state === "missing" && cn("font-medium", ROLE_CLASS[missing!.role].ink),
            state === "default" && "text-ink-sub",
          )}
        >
          {help}
        </p>
      ) : null}
    </div>
  );
}
