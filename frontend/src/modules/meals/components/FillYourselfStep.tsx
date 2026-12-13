"use client";

import { useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ROLE_NAME } from "@/components/ui/roles";
import { ScreenHeader } from "@/components/ui/screen-header";
import type { MealType } from "../api";
import { DRAFT_MESSAGES } from "../draft";
import { emptyMealForm } from "../form";
import { MEAL_MESSAGES } from "../messages";
import { useMealSave } from "../use-meal-save";
import { YouWrote } from "./DraftStep";
import { MealForm } from "./MealForm";
import { MealTypePicker } from "./MealTypePicker";

export type FillYourselfStepProps = {
  childId: string;
  childName: string;
  /** The sentence that gave no draft ("Du skrev"). */
  sentence: string;
  /** The type known from the answer or the hint; null shows the type picker. */
  type: MealType | null;
  /** The info banner's lines: why there is no draft, and what is kept. */
  lines: readonly string[];
  dato: string | null;
  now: Date;
  onSaved: () => void;
  /** Header back: the sentence step, sentence kept; a type picked on this step becomes the hint. */
  onBack: (type: MealType | null) => void;
};

/**
 * "Fikk ikke laget utkast nå" (screen 16): no draft could be made, so the parent fills the
 * empty fields of the type by hand, with the sentence in view. Only the type comes from the
 * answer (the guard keeps it only when the sentence or the hint names it); no value seeds
 * the form. A failed save turns the primary into "Prøv igjen" (Story 3.2 rules).
 */
export function FillYourselfStep({ childId, childName, sentence, type, lines, dato, now, onSaved, onBack }: FillYourselfStepProps) {
  // Picked on this step when no type was known: the picker stays so the choice can change.
  const [showPicker] = useState(type === null);
  const save = useMealSave({ childId, initial: () => emptyMealForm(type), dato, onSaved });
  const { state } = save;
  const failed = save.retrying || save.message !== null;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.submit();
  }

  return (
    <>
      <ScreenHeader
        title={MEAL_MESSAGES.title}
        subline={DRAFT_MESSAGES.fillSubline(state.type ? ROLE_NAME[state.type] : null)}
        onBack={() => {
          // Leaving mid-save would lose its answer (and the retry id): wait for it.
          // Only a type the parent picked here becomes the hint; a known type leaves the hint as it was.
          if (!save.locked) onBack(showPicker ? state.type : null);
        }}
      />
      <FormBlock>
        <form ref={save.formRef} className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate aria-busy={save.pending || undefined}>
          {save.retrying ? (
            <Banner key={save.failures} kind="error" title={MEAL_MESSAGES.saveFailed} lines={[MEAL_MESSAGES.saveKept]} />
          ) : null}
          {save.message ? <Banner kind="error" title={save.message} /> : null}
          {failed ? null : <Banner kind="info" title={DRAFT_MESSAGES.noDraftTitle} lines={lines} />}
          <YouWrote sentence={sentence} />
          {showPicker ? (
            <MealTypePicker value={state.type} onChange={(next) => save.edit({ ...state, type: next })} disabled={save.locked} />
          ) : null}
          <MealForm
            state={state}
            onChange={save.edit}
            errors={save.errors}
            now={now}
            dato={dato}
            childName={childName}
            disabled={save.locked}
          />
          <div className="pt-3">
            <PrimaryButton
              type="submit"
              icon={save.retrying ? "retry" : "check"}
              disabled={!state.type || save.locked}
              aria-busy={save.pending || undefined}
              helper={state.type ? undefined : MEAL_MESSAGES.pickType}
            >
              {save.retrying ? MEAL_MESSAGES.retry : MEAL_MESSAGES.save}
            </PrimaryButton>
          </div>
        </form>
      </FormBlock>
    </>
  );
}
