"use client";

import { useId, type FormEvent } from "react";
import { Pictogram } from "@/components/pictograms";
import { Banner, type BannerProps } from "@/components/ui/banner";
import { PrimaryButton, SecondaryButton } from "@/components/ui/button";
import { useFocusFirstInvalid } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import type { MealType } from "../api";
import { DRAFT_MESSAGES } from "../draft";
import { MealTypePicker } from "./MealTypePicker";

/** The draft endpoint's sentence limit (`DraftRequest.sentence`). */
export const SENTENCE_MAX = 500;

export type SentenceNotice = Pick<BannerProps, "kind" | "title" | "lines">;

export type SentenceStepProps = {
  sentence: string;
  onSentence: (sentence: string) => void;
  /** The optional meal-type hint sent with the sentence. */
  hint: MealType | null;
  onHint: (type: MealType) => void;
  /** The draft request is in flight: the sentence, the hint and "Lag utkast" are locked. */
  pending: boolean;
  /** Help on the sentence box (e.g. a blank sentence). */
  error: string | null;
  /** Why the last sentence gave no draft (Story 4.5 designs the full screens). */
  notice: SentenceNotice | null;
  onMakeDraft: () => void;
  onFillYourself: () => void;
};

/**
 * The sentence step of `/mat/ny` (screen 07): an optional type hint (104 px tiles), the
 * sentence box with the dictation hint, "Lag utkast", the promise that nothing is saved yet,
 * and the way to the manual form.
 */
export function SentenceStep({
  sentence,
  onSentence,
  hint,
  onHint,
  pending,
  error,
  notice,
  onMakeDraft,
  onFillYourself,
}: SentenceStepProps) {
  const boxId = useId();
  const hintId = useId();
  const errorId = useId();
  const { ref, focusFirstInvalid } = useFocusFirstInvalid();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    onMakeDraft();
    // A blank sentence is marked invalid in the same render: focus goes to the box. A sent
    // sentence marks nothing (the box is locked), so focus stays.
    focusFirstInvalid();
  }

  return (
    <form ref={ref} className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate aria-busy={pending || undefined}>
      {notice ? <Banner {...notice} /> : null}
      <MealTypePicker value={hint} onChange={onHint} disabled={pending} tall />
      <div className="flex flex-col gap-2">
        <label htmlFor={boxId} className="text-label text-ink">
          {DRAFT_MESSAGES.sentenceLabel}
        </label>
        <div
          data-testid="sentence-box"
          className={cn(
            "flex h-[132px] w-full min-w-0 flex-col gap-2 rounded-card border-[1.5px] bg-surface px-4 pt-3 pb-3",
            error
              ? "border-transparent outline-2 outline-offset-[-2px] outline-danger"
              : "border-control-edge has-[textarea:focus]:border-transparent has-[textarea:focus]:outline-2 has-[textarea:focus]:outline-offset-[-2px] has-[textarea:focus]:outline-navy",
            pending && "opacity-45",
          )}
        >
          <textarea
            id={boxId}
            name="sentence"
            className="min-h-0 w-full flex-1 resize-none bg-transparent text-title-lg text-ink caret-navy focus:outline-none"
            maxLength={SENTENCE_MAX}
            autoComplete="off"
            value={sentence}
            disabled={pending}
            aria-invalid={error ? true : undefined}
            aria-describedby={cn(hintId, error && errorId)}
            onChange={(e) => onSentence(e.target.value)}
          />
          <p id={hintId} className="flex items-center gap-2 text-body-sm text-ink-sub">
            <Pictogram name="mic" size={20} strokeWidth={1.8} className="shrink-0" />
            <span className="min-w-0">{DRAFT_MESSAGES.dictateHint}</span>
          </p>
        </div>
        {error ? (
          <p id={errorId} className="text-caption font-medium text-error-ink">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 pt-3">
        <PrimaryButton type="submit" icon="pen" disabled={pending} aria-busy={pending || undefined}>
          {pending ? DRAFT_MESSAGES.makingDraft : DRAFT_MESSAGES.makeDraft}
        </PrimaryButton>
        <p className="text-center text-body-sm text-ink-sub">{DRAFT_MESSAGES.nothingSaved}</p>
        <SecondaryButton onClick={onFillYourself}>{DRAFT_MESSAGES.fillYourself}</SecondaryButton>
      </div>
    </form>
  );
}
