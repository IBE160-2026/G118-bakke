"use client";

import { useRef, useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field, useFocusFirstInvalid } from "@/components/ui/field";
import { ApiError } from "@/lib/api/client";
import { formatClock, resolveDraftTime } from "@/lib/time";
import type { Quality, Sleep, SleepUpdate } from "../api";
import { useEndSleep } from "../hooks";
import { failureMessage, isRetryable, QUALITY_OPTIONS, SLEEP_MESSAGES } from "../messages";
import type { SleepNotice } from "./SleepCard";

export type WakeFormProps = {
  childId: string;
  childName: string;
  openSleep: Sleep;
  now: Date;
  /** A save was tapped: clear an earlier screen message. */
  onAction: () => void;
  /** The sleep was completed or deleted on another device: show `message` and refetch. */
  onGone: (message: string) => void;
  /** A chip tap: set the open sleep's quality at once (its own PATCH). */
  onQuality: (quality: Quality) => void;
  /** A failed quality change of the open sleep. */
  notice?: SleepNotice;
};

/**
 * "Våknet kl." (follows the clock until edited), the quality chips and "Lagre oppvåkning".
 * The chips show the cached quality of the open sleep and save a tap at once (Story 2.4);
 * the wake-up sends only `ended_at`. An untouched field saves the exact instant of the tap;
 * an edited one the latest such clock time at or before now (also across midnight). A
 * network failure freezes the field at the sent time and turns the primary into "Prøv
 * igjen", which resends the identical body until the parent edits the time.
 */
export function WakeForm({ childId, childName, openSleep, now, onAction, onGone, onQuality, notice }: WakeFormProps) {
  const end = useEndSleep(childId, openSleep.id);
  const [edited, setEdited] = useState<string | null>(null);
  const [sentEndedAt, setSentEndedAt] = useState<string | null>(null);
  const [retryBody, setRetryBody] = useState<SleepUpdate | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Failed sends so far: keys the retry banner, so a retry that fails again is announced again.
  const [failures, setFailures] = useState(0);
  // isPending reaches the render a tick later; a fast double tap must not send twice.
  const inFlight = useRef(false);
  // A field error from a tap (an unreadable time, or a 422) takes focus to the field.
  const { ref, focusFirstInvalid } = useFocusFirstInvalid();

  function clearOutcome() {
    setRetryBody(null);
    setFieldError(null);
    setMessage(null);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || end.isPending) return;
    onAction();
    let body: SleepUpdate;
    if (retryBody) {
      body = retryBody;
    } else {
      let endedAt: string;
      if (edited !== null) {
        const at = resolveDraftTime(edited, new Date());
        if (!at) {
          setFieldError(SLEEP_MESSAGES.wakeMissing(childName));
          setMessage(null);
          focusFirstInvalid();
          return;
        }
        endedAt = at.toISOString();
      } else {
        endedAt = sentEndedAt ?? new Date().toISOString();
      }
      body = { ended_at: endedAt };
    }
    setFieldError(null);
    setMessage(null);
    inFlight.current = true;
    end.mutate(body, {
      onSettled: () => {
        inFlight.current = false;
      },
      onError: (error) => {
        setFailures((n) => n + 1);
        if (isRetryable(error)) {
          setRetryBody(body);
          setSentEndedAt(body.ended_at ?? null);
          return;
        }
        setRetryBody(null);
        const code = error instanceof ApiError ? error.code : null;
        if (code === "sleep_already_completed" || code === "not_found") onGone(failureMessage(error));
        else if (error instanceof ApiError && error.status === 422) {
          setFieldError(failureMessage(error));
          focusFirstInvalid();
        } else setMessage(failureMessage(error));
      },
    });
  }

  const shown = edited ?? formatClock(sentEndedAt ?? now.toISOString());
  const followsClock = edited === null && sentEndedAt === null;

  return (
    <form ref={ref} className="flex flex-col gap-stack pt-4" onSubmit={onSubmit} noValidate aria-busy={end.isPending || undefined}>
      {retryBody?.ended_at ? (
        <Banner
          key={failures}
          kind="error"
          title={SLEEP_MESSAGES.wakeFailed}
          lines={[SLEEP_MESSAGES.wakeKept(formatClock(retryBody.ended_at)), SLEEP_MESSAGES.retryHint]}
        />
      ) : null}
      {message ? <Banner kind="error" title={message} /> : null}
      {notice ? <Banner kind="error" title={notice.title} lines={notice.lines} /> : null}
      <Field
        label="Våknet kl."
        type="time"
        name="ended_at"
        value={shown}
        onFocus={() => {
          // Tapped into: stop following the clock so the value does not move under the parent.
          if (followsClock) setEdited(shown);
        }}
        onChange={(e) => {
          setEdited(e.target.value);
          setSentEndedAt(null);
          clearOutcome();
        }}
        note={followsClock ? SLEEP_MESSAGES.setToNow : undefined}
        error={fieldError ?? undefined}
        className="tabular-nums"
      />
      <ChoiceChips
        label="Hvordan var søvnen?"
        options={QUALITY_OPTIONS}
        value={openSleep.quality}
        onChange={onQuality}
        role="sleep"
        name="quality"
        className="pt-3"
      />
      <div className="flex flex-col gap-2 pt-4">
        <PrimaryButton type="submit" icon={retryBody ? "retry" : "sun"} disabled={end.isPending}>
          {retryBody ? "Prøv igjen" : "Lagre oppvåkning"}
        </PrimaryButton>
      </div>
    </form>
  );
}
