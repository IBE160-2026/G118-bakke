"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton, SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { safeReturnPath } from "@/lib/routes";
import { formatClock, formatDate, formatDayHeading, isIsoDate, localToday } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useMealDraft, type GuardedDraft, type MealDraft } from "@/modules/ai_draft/hooks";
import { useActiveChild } from "@/modules/children/hooks";
import type { MealType } from "../api";
import { DRAFT_MESSAGES } from "../draft";
import { emptyMealForm } from "../form";
import { isRetryable, MEAL_MESSAGES, MEAL_TYPES } from "../messages";
import { useMealSave } from "../use-meal-save";
import { DraftStep } from "./DraftStep";
import { MealForm } from "./MealForm";
import { MealTypePicker } from "./MealTypePicker";
import { SentenceStep, type SentenceNotice } from "./SentenceStep";

/** The raw query of `/mat/ny`; anything unknown is ignored. */
/** `?steg=skjema`: open on the manual form for the `?type=` tile. */
export const MANUAL_STEP = "skjema";

export type NewMealScreenProps = {
  type?: string | null;
  steg?: string | null;
  dato?: string | null;
  fra?: string | null;
};

export const parseMealType = (raw: string | null | undefined): MealType | null =>
  MEAL_TYPES.find((t) => t === raw) ?? null;

/** `?dato=` when it is a real date before the device's today, else null (ISO dates sort as text). */
export function parseDato(raw: string | null | undefined, now: Date = new Date()): string | null {
  return isIsoDate(raw) && raw < localToday(now) ? raw : null;
}

/** The local time sent with a sentence: now, or the end of a past `?dato=` day (all of it has passed). */
export function draftClientTime(dato: string | null, now: Date = new Date()): string {
  return dato ? "23:59" : formatClock(now.toISOString());
}

/** Why a sentence gave no draft: the basic banner (Story 4.5 designs the full screens). */
export function draftNotice(result: GuardedDraft | null, error?: unknown): SentenceNotice {
  if (result?.status === "declined") {
    return { kind: "info", title: DRAFT_MESSAGES.declinedTitle, lines: [DRAFT_MESSAGES.declinedLine] };
  }
  if (result || isRetryable(error)) {
    return { kind: "info", title: DRAFT_MESSAGES.noDraftTitle, lines: [DRAFT_MESSAGES.noDraftLine] };
  }
  return { kind: "error", title: errorMessage(error instanceof ApiError ? error.code : "internal_error") };
}

type OkDraft = MealDraft & { meal_type: MealType };

/** The three steps inside `/mat/ny` (AD-12). `seq` keys a fresh form for each entry. */
type Step =
  | { kind: "sentence" }
  | { kind: "manual"; seq: number; type: MealType | null }
  | { kind: "draft"; seq: number; sentence: string; draft: OkDraft; missing: string[] };

/**
 * `/mat/ny`: describe the meal in one sentence (screen 07), check the AI draft and confirm
 * (screens 08, 14, 15), or fill the form by hand (screens 11–13). Nothing is saved before
 * "Lagre måltid". Saving, "Forkast" and the header back on the sentence and manual steps
 * return to where the parent came from; back on the draft step returns to the sentence.
 */
export function NewMealScreen({ type, steg, dato: rawDato, fra }: NewMealScreenProps) {
  const router = useRouter();
  const { child } = useActiveChild();
  // Only HH:MM is shown; the tap instant is read at submit.
  const now = useNow(60_000);
  const [dato] = useState(() => parseDato(rawDato));
  const [initialType] = useState(() => parseMealType(type));
  const back = safeReturnPath(fra);
  const subline = dato ? formatDate(dato) : `${formatDayHeading(now)} · ${formatClock(now.toISOString())}`;

  if (!child) return <ScreenHeader title={MEAL_MESSAGES.title} subline={subline} back={back} />;
  return (
    <NewMealFlow
      key={child.id}
      childId={child.id}
      childName={child.name}
      initialType={initialType}
      startManual={steg === MANUAL_STEP && initialType !== null}
      dato={dato}
      now={now}
      subline={subline}
      back={back}
      leave={() => router.replace(back)}
    />
  );
}

type NewMealFlowProps = {
  childId: string;
  childName: string;
  initialType: MealType | null;
  /** Open on the manual form for `initialType` (the Oversikt add tiles). */
  startManual: boolean;
  dato: string | null;
  now: Date;
  subline: string;
  back: string;
  leave: () => void;
};

function NewMealFlow({ childId, childName, initialType, startManual, dato, now, subline, back, leave }: NewMealFlowProps) {
  const draftRequest = useMealDraft(childId);
  const [step, setStep] = useState<Step>(() =>
    startManual ? { kind: "manual", seq: 0, type: initialType } : { kind: "sentence" },
  );
  const [sentence, setSentence] = useState("");
  const [hint, setHint] = useState<MealType | null>(initialType);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [notice, setNotice] = useState<SentenceNotice | null>(null);
  // Numbers each request and each step change: only the newest request may move the step.
  const seq = useRef(0);
  // isPending reaches the render a tick later; a fast double tap must not ask twice.
  const drafting = useRef(false);

  function makeDraft() {
    if (drafting.current) return;
    const text = sentence.trim();
    if (!text) {
      setSentenceError(DRAFT_MESSAGES.noSentence);
      return;
    }
    setSentenceError(null);
    setNotice(null);
    drafting.current = true;
    const mine = ++seq.current;
    draftRequest.mutate(
      { sentence: text, client_local_time: draftClientTime(dato), ...(hint ? { meal_type: hint } : {}) },
      {
        onSettled: () => {
          if (mine === seq.current) drafting.current = false;
        },
        onSuccess: (result) => {
          if (mine !== seq.current) return;
          const mealType = result.draft.meal_type;
          if (result.status === "ok" && mealType) {
            // The answer seeds the draft step once (AD-12); nothing is saved here.
            setStep({ kind: "draft", seq: mine, sentence: text, draft: { ...result.draft, meal_type: mealType }, missing: result.missing });
          } else {
            setNotice(draftNotice(result));
          }
        },
        onError: (error) => {
          if (mine === seq.current) setNotice(draftNotice(null, error));
        },
      },
    );
  }

  /** Leave the sentence step: a draft still on its way is dropped. */
  function toManual() {
    const next = ++seq.current;
    drafting.current = false;
    draftRequest.reset();
    setNotice(null);
    setSentenceError(null);
    setStep({ kind: "manual", seq: next, type: hint });
  }

  function toSentence(type?: MealType | null) {
    ++seq.current;
    if (type) setHint(type);
    setStep({ kind: "sentence" });
  }

  if (step.kind === "draft") {
    return (
      <DraftStep
        key={step.seq}
        childId={childId}
        childName={childName}
        sentence={step.sentence}
        draft={step.draft}
        missing={step.missing}
        dato={dato}
        now={now}
        onSaved={leave}
        onDiscard={leave}
        onBack={() => toSentence()}
      />
    );
  }

  return (
    <>
      <ScreenHeader title={MEAL_MESSAGES.title} subline={subline} back={back} />
      <FormBlock>
        {step.kind === "manual" ? (
          <ManualMealForm
            key={step.seq}
            childId={childId}
            childName={childName}
            initialType={step.type}
            dato={dato}
            now={now}
            onSaved={leave}
            onWriteSentence={toSentence}
          />
        ) : (
          <SentenceStep
            sentence={sentence}
            onSentence={(text) => {
              setSentence(text);
              setSentenceError(null);
            }}
            hint={hint}
            onHint={setHint}
            pending={draftRequest.isPending}
            error={sentenceError}
            notice={notice}
            onMakeDraft={makeDraft}
            onFillYourself={toManual}
          />
        )}
      </FormBlock>
    </>
  );
}

type ManualMealFormProps = {
  childId: string;
  childName: string;
  initialType: MealType | null;
  dato: string | null;
  now: Date;
  onSaved: () => void;
  /** "Skriv en setning i stedet": back to the sentence step with the picked type as hint. */
  onWriteSentence: (type: MealType | null) => void;
};

/**
 * The manual form (screens 11–13): pick the type, fill its fields, "Lagre måltid". A network
 * or server failure keeps the form and turns the primary into "Prøv igjen" (Story 3.2).
 */
function ManualMealForm({ childId, childName, initialType, dato, now, onSaved, onWriteSentence }: ManualMealFormProps) {
  const save = useMealSave({ childId, initial: () => emptyMealForm(initialType), dato, onSaved });
  const { state } = save;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.submit();
  }

  return (
    <form className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate aria-busy={save.pending || undefined}>
      {save.retrying ? <Banner kind="error" title={MEAL_MESSAGES.saveFailed} lines={[MEAL_MESSAGES.saveKept]} /> : null}
      {save.message ? <Banner kind="error" title={save.message} /> : null}
      <MealTypePicker value={state.type} onChange={(type) => save.edit({ ...state, type })} disabled={save.locked} />
      <MealForm
        state={state}
        onChange={save.edit}
        errors={save.errors}
        now={now}
        dato={dato}
        childName={childName}
        disabled={save.locked}
      />
      <div className="flex flex-col gap-2 pt-3">
        <PrimaryButton
          type="submit"
          icon={save.retrying ? "retry" : "check"}
          disabled={!state.type || save.locked}
          aria-busy={save.pending || undefined}
          helper={state.type ? undefined : MEAL_MESSAGES.pickType}
        >
          {save.retrying ? MEAL_MESSAGES.retry : MEAL_MESSAGES.save}
        </PrimaryButton>
        <SecondaryButton
          size="compact"
          icon="pen"
          disabled={save.locked}
          onClick={() => onWriteSentence(state.type)}
          className="mt-1"
        >
          {DRAFT_MESSAGES.writeSentence}
        </SecondaryButton>
      </div>
    </form>
  );
}
