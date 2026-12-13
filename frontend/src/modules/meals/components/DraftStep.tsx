"use client";

import { useId, useState, type FormEvent } from "react";
import { Pictogram } from "@/components/pictograms";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton, SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ROLE_CLASS, ROLE_NAME, ROLE_PICTOGRAM } from "@/components/ui/roles";
import { ScreenHeader } from "@/components/ui/screen-header";
import { cn } from "@/lib/utils";
import type { MealDraft } from "@/modules/ai_draft/hooks";
import type { MealType } from "../api";
import { clearTouched, draftToForm, DRAFT_MESSAGES, type DraftMarks } from "../draft";
import type { MealFormState } from "../form";
import { MEAL_MESSAGES } from "../messages";
import { useMealSave } from "../use-meal-save";
import { MealForm } from "./MealForm";

export type DraftStepProps = {
  childId: string;
  childName: string;
  /** The sentence the draft was made from ("Du skrev"). */
  sentence: string;
  /** An `ok` draft with its meal type, and its missing paths; read once to seed the form. */
  draft: MealDraft & { meal_type: MealType };
  missing: readonly string[];
  dato: string | null;
  now: Date;
  onSaved: () => void;
  /** "Forkast": leave `/mat/ny` without saving. */
  onDiscard: () => void;
  /** Header back: the sentence step, sentence kept. Ignored while a save is on its way. */
  onBack: () => void;
  /** The sentence also asked something: a fixed line says only the meal was read (Story 4.5). */
  questionIgnored?: boolean;
};

/** The "Du skrev" block (Quiet Lilac, 18 px): the sentence as it was sent. */
export function YouWrote({ sentence }: { sentence: string }) {
  return (
    <figure className="flex flex-col gap-1 rounded-card bg-quiet-lilac px-4 py-3">
      <figcaption className="text-caption font-medium text-ink-sub">{DRAFT_MESSAGES.youWrote}</figcaption>
      <blockquote className="text-[15px] text-ink [overflow-wrap:anywhere]">«{sentence}»</blockquote>
    </figure>
  );
}

/**
 * "Sjekk utkastet" (screens 08, 14, 15): the sentence quoted, then the dashed draft card with
 * the shared meal form seeded once from the draft. Values missing from the sentence are
 * marked until touched or confirmed. "Lagre måltid" is the only way to storage (AD-12);
 * "Forkast" leaves without saving.
 */
export function DraftStep({
  childId,
  childName,
  sentence,
  draft,
  missing,
  dato,
  now,
  onSaved,
  onDiscard,
  onBack,
  questionIgnored = false,
}: DraftStepProps) {
  // Seeded once: later renders never read the draft again, so edits are never overwritten.
  const [seed] = useState(() => draftToForm(draft, missing));
  const [marks, setMarks] = useState<DraftMarks>(seed.marks);
  const save = useMealSave({ childId, initial: () => seed.state, dato, onSaved });
  const role = ROLE_CLASS[draft.meal_type];
  const titleId = useId();
  // "Forkast" tapped: navigating away, so nothing may be saved meanwhile.
  const [left, setLeft] = useState(false);
  const locked = save.locked || left;

  function onChange(next: MealFormState, change?: { freeze?: boolean }) {
    setMarks((current) => clearTouched(current, save.state, next));
    save.edit(next, change);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    // A confirm that is sent accepts what the card shows: the marks have done their job.
    // One stopped by field errors keeps the marks of the fields that are not in error.
    if (save.submit()) setMarks(new Set());
  }

  /** A time field tapped into counts as touched, even when its value does not change. */
  function onTouch(path: string) {
    setMarks((current) => {
      if (!current.has(path)) return current;
      const rest = new Set(current);
      rest.delete(path);
      return rest;
    });
  }

  return (
    <>
      <ScreenHeader
        title={DRAFT_MESSAGES.checkTitle}
        subline={DRAFT_MESSAGES.notSaved(ROLE_NAME[draft.meal_type])}
        onBack={() => {
          // Leaving mid-save would lose its answer (and the retry id): wait for it.
          if (!locked) onBack();
        }}
      />
      <FormBlock>
        <form ref={save.formRef} className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate aria-busy={save.pending || undefined}>
          {save.retrying ? (
            <Banner key={save.failures} kind="error" title={DRAFT_MESSAGES.saveFailed} lines={[DRAFT_MESSAGES.draftKept]} />
          ) : null}
          {save.message ? <Banner kind="error" title={save.message} /> : null}
          {questionIgnored && !save.retrying && !save.message ? (
            <Banner kind="info" title={DRAFT_MESSAGES.declinedTitle} lines={[DRAFT_MESSAGES.questionLine]} />
          ) : null}
          <YouWrote sentence={sentence} />
          <section
            aria-labelledby={titleId}
            data-testid="draft-card"
            className={cn("flex flex-col gap-stack rounded-card-lg border-2 border-dashed p-4", role.fill, role.edge)}
          >
            <div className={cn("flex items-center gap-2", role.ink)}>
              <Pictogram name={ROLE_PICTOGRAM[draft.meal_type]} size={24} />
              <h2 id={titleId} className="text-[16px] font-semibold">
                {DRAFT_MESSAGES.draft}
              </h2>
            </div>
            <MealForm
              state={save.state}
              onChange={onChange}
              errors={save.errors}
              now={now}
              dato={dato}
              childName={childName}
              disabled={locked}
              draft={{ marks, onTouch }}
            />
          </section>
          <div className="flex w-full gap-2.5 pt-1">
            <PrimaryButton
              type="submit"
              icon={save.retrying ? "retry" : "check"}
              disabled={locked}
              aria-busy={save.pending || undefined}
              className="w-auto min-w-0 flex-1"
            >
              {save.retrying ? MEAL_MESSAGES.retry : MEAL_MESSAGES.save}
            </PrimaryButton>
            <SecondaryButton
              size="default"
              disabled={locked}
              onClick={() => {
                setLeft(true);
                onDiscard();
              }}
              className="h-14 w-[120px] flex-none"
            >
              {DRAFT_MESSAGES.discard}
            </SecondaryButton>
          </div>
        </form>
      </FormBlock>
    </>
  );
}
