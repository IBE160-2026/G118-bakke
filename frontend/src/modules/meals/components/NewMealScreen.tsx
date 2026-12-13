"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { newClientId } from "@/lib/client-id";
import { errorMessage } from "@/lib/errors";
import { safeReturnPath } from "@/lib/routes";
import { formatClock, formatDate, formatDayHeading, isIsoDate, localToday } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useActiveChild } from "@/modules/children/hooks";
import type { MealCreate, MealType } from "../api";
import {
  emptyMealForm,
  serverFieldErrors,
  toCreatePayload,
  type FieldErrors,
  type MealFormState,
} from "../form";
import { useCreateMeal } from "../hooks";
import { isRetryable, MEAL_MESSAGES, MEAL_TYPES } from "../messages";
import { MealForm } from "./MealForm";
import { MealTypePicker } from "./MealTypePicker";

/** The raw query of `/mat/ny`; anything unknown is ignored. */
export type NewMealScreenProps = {
  type?: string | null;
  dato?: string | null;
  fra?: string | null;
};

export const parseMealType = (raw: string | null | undefined): MealType | null =>
  MEAL_TYPES.find((t) => t === raw) ?? null;

/** `?dato=` when it is a real date before the device's today, else null (ISO dates sort as text). */
export function parseDato(raw: string | null | undefined, now: Date = new Date()): string | null {
  return isIsoDate(raw) && raw < localToday(now) ? raw : null;
}

/** A body sent and not yet saved: the retry resends it as is (same client id, AD-26). */
type Sent = { body: MealCreate; rowKeys: string[] };

/**
 * `/mat/ny` (screens 11–13): pick the type, fill its fields, "Lagre måltid". The body is
 * built once per send by `toCreatePayload()`; the client id is made at the first send. A
 * network or server failure keeps the form and turns the primary into "Prøv igjen", which
 * resends the identical body until the parent edits something. On success it returns to
 * where the parent came from.
 */
export function NewMealScreen({ type, dato: rawDato, fra }: NewMealScreenProps) {
  const router = useRouter();
  const { child } = useActiveChild();
  // Only HH:MM is shown; the tap instant is read at submit.
  const now = useNow(60_000);
  const [dato] = useState(() => parseDato(rawDato));
  const back = safeReturnPath(fra);
  const subline = dato ? formatDate(dato) : `${formatDayHeading(now)} · ${formatClock(now.toISOString())}`;

  if (!child) return <ScreenHeader title={MEAL_MESSAGES.title} subline={subline} back={back} />;
  return (
    <>
      <ScreenHeader title={MEAL_MESSAGES.title} subline={subline} back={back} />
      <FormBlock>
        <NewMealForm
          childId={child.id}
          childName={child.name}
          initialType={parseMealType(type)}
          dato={dato}
          now={now}
          onSaved={() => router.replace(back)}
        />
      </FormBlock>
    </>
  );
}

type NewMealFormProps = {
  childId: string;
  childName: string;
  initialType: MealType | null;
  dato: string | null;
  now: Date;
  onSaved: () => void;
};

function NewMealForm({ childId, childName, initialType, dato, now, onSaved }: NewMealFormProps) {
  const create = useCreateMeal(childId);
  const [state, setState] = useState<MealFormState>(() => emptyMealForm(initialType));
  // The form as it is now, for an answer that arrives after the parent edited on.
  const latest = useRef(state);
  // Counts edits, so a failure that comes back after an edit does not offer the old body.
  const edits = useRef(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [retry, setRetry] = useState<Sent | null>(null);
  // Saved and navigating away: nothing may be sent again meanwhile.
  const [saved, setSaved] = useState(false);
  // isPending reaches the render a tick later; a fast double tap must not send twice.
  const inFlight = useRef(false);

  function replace(next: MealFormState) {
    latest.current = next;
    setState(next);
  }

  function edit(next: MealFormState, change?: { freeze?: boolean }) {
    // Tapping into an untouched time only pins the value already shown.
    if (change?.freeze) return replace(next);
    edits.current += 1;
    replace(next);
    // Any edit makes a new meal: the id and the retry go, and so does old help.
    setRetry(null);
    setErrors({});
    setMessage(null);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || create.isPending || saved || !state.type) return;
    let sent: Sent;
    if (retry) {
      sent = retry;
    } else {
      const result = toCreatePayload(state, { now: new Date(), dato });
      if (!result.ok) {
        setErrors(result.errors);
        setMessage(null);
        return;
      }
      sent = { body: { ...result.body, id: newClientId() }, rowKeys: result.rowKeys };
    }
    setErrors({});
    setMessage(null);
    inFlight.current = true;
    const editsAtSend = edits.current;
    create.mutate(sent.body, {
      onSettled: () => {
        inFlight.current = false;
      },
      onSuccess: () => {
        setRetry(null);
        setSaved(true);
        onSaved();
      },
      onError: (error) => {
        const code = error instanceof ApiError ? error.code : "network_error";
        if (isRetryable(error) && edits.current === editsAtSend) {
          setRetry(sent);
          // Freeze an untouched time at the sent start, so the field shows what is resent.
          const prev = latest.current;
          if (prev.time === null && !dato) replace({ ...prev, time: formatClock(sent.body.started_at) });
          return;
        }
        setRetry(null);
        if (error instanceof ApiError && error.status === 422) {
          const mapped = serverFieldErrors(error, latest.current, sent.rowKeys);
          setErrors(mapped.errors);
          if (mapped.unmapped) setMessage(errorMessage(code));
          return;
        }
        setMessage(errorMessage(code));
      },
    });
  }

  const locked = create.isPending || saved;

  return (
    <form className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate aria-busy={create.isPending || undefined}>
      {retry ? <Banner kind="error" title={MEAL_MESSAGES.saveFailed} lines={[MEAL_MESSAGES.saveKept]} /> : null}
      {message ? <Banner kind="error" title={message} /> : null}
      <MealTypePicker value={state.type} onChange={(type) => edit({ ...state, type })} disabled={locked} />
      <MealForm
        state={state}
        onChange={edit}
        errors={errors}
        now={now}
        dato={dato}
        childName={childName}
        disabled={locked}
      />
      <div className="flex flex-col gap-2 pt-3">
        <PrimaryButton
          type="submit"
          icon={retry ? "retry" : "check"}
          disabled={!state.type || locked}
          aria-busy={create.isPending || undefined}
          helper={state.type ? undefined : MEAL_MESSAGES.pickType}
        >
          {retry ? MEAL_MESSAGES.retry : MEAL_MESSAGES.save}
        </PrimaryButton>
      </div>
    </form>
  );
}
