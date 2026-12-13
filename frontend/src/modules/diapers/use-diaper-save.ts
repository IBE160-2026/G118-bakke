"use client";

import { useRef, useState } from "react";
import { useFocusFirstInvalid } from "@/components/ui/field";
import { ApiError } from "@/lib/api/client";
import { newClientId } from "@/lib/client-id";
import { errorMessage } from "@/lib/errors";
import { formatClock } from "@/lib/time";
import { isRetryable } from "@/modules/meals/messages";
import type { DiaperCreate } from "./api";
import { emptyDiaperForm, serverFieldErrors, toCreatePayload, type DiaperFormState, type FieldErrors } from "./form";
import { useCreateDiaper } from "./hooks";

export type DiaperSaveOptions = {
  childId: string;
  dato: string | null;
  onSaved: () => void;
};

/**
 * The diaper form's state and its one way to storage (Story 7.4), as `useMealSave`: the body
 * is built once per send by `toCreatePayload()` and gets its client id at the first send. A
 * network or server failure keeps the form and offers a retry that resends the identical body
 * (same id, AD-26) until the parent edits something.
 */
export function useDiaperSave({ childId, dato, onSaved }: DiaperSaveOptions) {
  const create = useCreateDiaper(childId);
  const [state, setState] = useState<DiaperFormState>(emptyDiaperForm);
  // The form as it is now, for an answer that arrives after the parent edited on.
  const latest = useRef(state);
  // Counts edits, so a failure that comes back after an edit does not offer the old body.
  const edits = useRef(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [retry, setRetry] = useState<DiaperCreate | null>(null);
  // Saved and navigating away: nothing may be sent again meanwhile.
  const [saved, setSaved] = useState(false);
  // Failed sends so far: keys the failure banner, so a retry that fails again is announced again.
  const [failures, setFailures] = useState(0);
  const { ref: formRef, focusFirstInvalid } = useFocusFirstInvalid();
  // isPending reaches the render a tick later; a fast double tap must not send twice.
  const inFlight = useRef(false);

  function replace(next: DiaperFormState) {
    latest.current = next;
    setState(next);
  }

  function edit(next: DiaperFormState, change?: { freeze?: boolean }) {
    // Tapping into an untouched time only pins the value already shown.
    if (change?.freeze) return replace(next);
    edits.current += 1;
    replace(next);
    // Any edit makes a new entry: the id and the retry go, and so does old help.
    setRetry(null);
    setErrors({});
    setMessage(null);
  }

  /** Sends the form (or the retry body). False when nothing was sent (locked, or field errors). */
  function submit(): boolean {
    if (inFlight.current || create.isPending || saved) return false;
    let body: DiaperCreate;
    if (retry) {
      body = retry;
    } else {
      const result = toCreatePayload(state, { now: new Date(), dato });
      if (!result.ok) {
        setErrors(result.errors);
        setMessage(null);
        focusFirstInvalid();
        return false;
      }
      body = { ...result.body, id: newClientId() };
    }
    setErrors({});
    setMessage(null);
    inFlight.current = true;
    const editsAtSend = edits.current;
    create.mutate(body, {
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
          setRetry(body);
          // Freeze an untouched time at the sent time, so the field shows what is resent.
          const prev = latest.current;
          if (prev.time === null && !dato) replace({ ...prev, time: formatClock(body.changed_at) });
          return;
        }
        setRetry(null);
        if (error instanceof ApiError && error.status === 422) {
          const mapped = serverFieldErrors(error, latest.current.kind);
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
    failures,
    formRef,
    pending: create.isPending,
    /** Sending, or saved and navigating away: the form takes no input. */
    locked: create.isPending || saved,
  };
}
