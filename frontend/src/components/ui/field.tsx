"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type FocusEvent,
} from "react";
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

// --- 24-hour time --------------------------------------------------------------------------
// A native <input type="time"> follows the browser's or the OS's locale, so it can show
// AM/PM. A time Field is a numeric text field instead: always 24-hour "HH:MM".

/** "HH:MM" from a complete reading ("9:30", "09:30"), else "" (as a native time input). */
export function canonicalTime(text: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return "";
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return "";
  return `${String(hours).padStart(2, "0")}:${match[2]}`;
}

/**
 * What the field shows while typing: the parent's own "H:MM"/"HH:MM" as typed, otherwise the
 * digits with a colon put in ("930" -> "9:30", "1430" -> "14:30").
 */
export function typedTime(raw: string): string {
  if (/^\d{1,2}:\d{0,2}$/.test(raw)) return raw;
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  const split = digits.length === 3 ? 1 : 2;
  return `${digits.slice(0, split)}:${digits.slice(split)}`;
}

type InputProps = ComponentProps<"input">;

/** Shows what is typed; tells the parent only a complete "HH:MM" or "" (e.target.value). */
function TimeInput({ value, onChange, onBlur, ...props }: InputProps) {
  const outer = typeof value === "string" ? value : "";
  const [text, setText] = useState(outer);
  // The parent moved the value (the clock, a reset): show it, unless it is what is typed.
  const [seen, setSeen] = useState(outer);
  if (outer !== seen) {
    setSeen(outer);
    if (outer !== canonicalTime(text)) setText(outer);
  }
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="tt:mm"
      maxLength={5}
      value={text}
      onChange={(e: ChangeEvent<HTMLInputElement>) => {
        const next = typedTime(e.target.value);
        setText(next);
        const time = canonicalTime(next);
        setSeen(time);
        // Callers read only e.target.value, so the event carries the canonical time.
        onChange?.({ ...e, target: { ...e.target, name: e.target.name, value: time } } as ChangeEvent<HTMLInputElement>);
      }}
      onBlur={(e: FocusEvent<HTMLInputElement>) => {
        const time = canonicalTime(text);
        if (time) setText(time);
        onBlur?.(e);
      }}
    />
  );
}

/**
 * Label above (13/500), a 52 px white field with a 14 px radius, a 1.5 px Control Edge and a
 * 16 px inset (UX-DR9). Focus is the designed 2 px navy outline on the field edge; error is
 * a 2 px Warning Red edge and missing a 2 px dashed role-ink edge, both kept while focused.
 * Never auto-filled. `type="time"` is a 24-hour "HH:MM" text field (never AM/PM).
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
  const Input = props.type === "time" ? TimeInput : "input";

  return (
    <div className={cn("flex w-full flex-col gap-2", containerClassName)} data-state={state}>
      <label htmlFor={inputId} className={cn("text-label", labelRole ? ROLE_CLASS[labelRole].ink : "text-ink")}>
        {label}
      </label>
      <Input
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

// --- Focus on field errors ------------------------------------------------------------------

const INVALID = '[aria-invalid="true"]';
const FOCUSABLE =
  'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex^="-"])';

/**
 * The control a field error should take focus to: the first focusable control marked
 * `aria-invalid="true"` (DOM order is screen order), else the first focusable control inside
 * the first invalid group (the "Innhold" chips, the "Matvarer" list). Null when nothing is invalid.
 */
export function firstInvalidControl(root: ParentNode | null): HTMLElement | null {
  if (!root) return null;
  const invalid = Array.from(root.querySelectorAll<HTMLElement>(INVALID));
  return invalid.find((el) => el.matches(FOCUSABLE)) ?? invalid[0]?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
}

function focusFirstInvalidIn(root: ParentNode | null) {
  const target = firstInvalidControl(root);
  if (!target) return;
  // Already focused (Enter in the field): blur first, so the screen reader reads it again.
  if (target === document.activeElement) target.blur();
  target.focus();
}

/**
 * Field errors are read when focus lands (WCAG 3.3.1): after a submit that ends with field
 * errors, focus moves to the first invalid control in `ref`, whose label and error
 * (`aria-describedby`) the screen reader then reads. Call `focusFirstInvalid()` where a submit
 * sets field errors; focus moves after the render that shows them. `answer` is for errors a
 * form derives from a mutation: each new truthy value (a new error object) does the same.
 * Nothing invalid leaves focus where it is, and typing never moves it.
 */
export function useFocusFirstInvalid<T extends HTMLElement = HTMLFormElement>(answer?: unknown) {
  const ref = useRef<T>(null);
  // A state tick, not a ref flag: the same error set twice still renders, so the request runs.
  const [request, setRequest] = useState(0);

  useEffect(() => {
    if (request > 0) focusFirstInvalidIn(ref.current);
  }, [request]);

  useEffect(() => {
    if (answer) focusFirstInvalidIn(ref.current);
  }, [answer]);

  const focusFirstInvalid = useCallback(() => setRequest((n) => n + 1), []);
  return { ref, focusFirstInvalid };
}
