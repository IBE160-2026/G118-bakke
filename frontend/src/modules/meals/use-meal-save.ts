"use client";

import { useRef, useState } from "react";
import { useFocusFirstInvalid } from "@/components/ui/field";
import { ApiError } from "@/lib/api/client";
import { newClientId } from "@/lib/client-id";
import { errorMessage } from "@/lib/errors";
import { formatClock } from "@/lib/time";
import type { MealCreate } from "./api";
import { serverFieldErrors, toCreatePayload, type FieldErrors, type MealFormState } from "./form";
import { useCreateMeal } from "./hooks";
import { isRetryable } from "./messages";

/** A body sent and not yet saved: the retry resends it as is (same client id, AD-26). */
type Sent = { body: MealCreate; rowKeys: string[] };

export type MealSaveOptions = {
  childId: string;
  /** The form's first state, read once (an AI draft seeds it once, AD-12). */
  initial: () => MealFormState;
  dato: string | null;
  onSaved: () => void;
};

/**
 * The meal form's state and its one way to storage, shared by the manual form (Story 3.2)
 * and the AI draft confirm (Story 4.4). The body is built once per send by
 * `toCreatePayload()`; the client id is made at the first send. A network or server failure
 * keeps the form and offers a retry that resends the identical body until the parent edits
 * something. Nothing is sent except through `submit`.
 */
export function useMealSave({ childId, initial, dato, onSaved }: MealSaveOptions) {
  const create = useCreateMeal(childId);
  const [state, setState] = useState<MealFormState>(initial);
  // The form as it is now, for an answer that arrives after the parent edited on.
  const latest = useRef(state);
  // Counts edits, so a failure that comes back after an edit does not offer the old body.
  const edits = useRef(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [retry, setRetry] = useState<Sent | null>(null);
  // Saved and navigating away: nothing may be sent again meanwhile.
  const [saved, setSaved] = useState(false);
  // Failed sends so far: keys the failure banner, so a retry that fails again is announced again.
  const [failures, setFailures] = useState(0);
  // Field errors from a send (the pre-check or a 422) take focus to the first invalid field.
  const { ref: formRef, focusFirstInvalid } = useFocusFirstInvalid();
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

  /** Sends the form (or the retry body). False when nothing was sent (locked, or field errors). */
  function submit(): boolean {
    if (inFlight.current || create.isPending || saved || !state.type) return false;
    let sent: Sent;
    if (retry) {
      sent = retry;
    } else {
      const result = toCreatePayload(state, { now: new Date(), dato });
      if (!result.ok) {
        setErrors(result.errors);
        setMessage(null);
        focusFirstInvalid();
        return false;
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
        setFailures((n) => n + 1);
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
          focusFirstInvalid();
          return;
        }
        setMessage(errorMessage(code));
      },
    });
    return true;
  }

  return {
    state,
    edit,
    submit,
    errors,
    message,
    retrying: retry !== null,
    /** Failed sends so far: the key of the retry banner, so each failure is announced. */
    failures,
    /** The form element: field errors from a send move focus to its first invalid control. */
    formRef,
    pending: create.isPending,
    /** Sending, or saved and navigating away: the form takes no input. */
    locked: create.isPending || saved,
  };
}
