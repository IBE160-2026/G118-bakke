"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field, useFocusFirstInvalid } from "@/components/ui/field";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { newClientId } from "@/lib/client-id";
import { errorMessage, SLEEP_OVERLAP_TITLE, sleepOverlapMessage } from "@/lib/errors";
import { SLEEP_PATH } from "@/lib/routes";
import { formatClock, formatDate, parseLocalDate, resolveDraftTime, resolveLoggedSleep } from "@/lib/time";
import { useActiveChild } from "@/modules/children/hooks";
import { useLocalDate } from "@/modules/overview/hooks";
import type { Quality, SleepCreate } from "../api";
import { useLogSleep } from "../hooks";
import { failureMessage, isRetryable, overlapClock, QUALITY_OPTIONS, SLEEP_MESSAGES } from "../messages";
import { clashingFields, NEW_SLEEP_MESSAGES, type TimeField } from "../new-sleep";

type FieldErrors = Partial<Record<TimeField, string>>;

/** The API's field names for the two times. */
const API_FIELD: Readonly<Record<"started_at" | "ended_at", TimeField>> = { started_at: "start", ended_at: "end" };
const isApiTimeField = (key: string): key is keyof typeof API_FIELD => Object.hasOwn(API_FIELD, key);

/**
 * "Legg inn søvn" (screen 06, `/sovn/ny`): "Sovnet" and "Våknet" side by side, the quality
 * chips and "Lagre søvn". Without `?dato=` the times resolve back from now (so 22:40 / 03:15
 * spans last midnight); a valid `?dato=YYYY-MM-DD` up to today pins "Sovnet" to that day.
 * A sleep_overlap names the other sleep, marks the clashing field and keeps the primary
 * disabled until a time changes. A network failure keeps the sent times and turns the primary
 * into "Prøv igjen", which resends the identical body (same id) until the parent edits.
 */
export function NewSleepForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { child } = useActiveChild();
  const today = useLocalDate();
  const pinned = parseLocalDate(searchParams.get("dato"));
  const dato = pinned && pinned <= today ? pinned : null;

  return (
    <>
      <ScreenHeader title={NEW_SLEEP_MESSAGES.title} subline={formatDate(dato ?? today)} back={SLEEP_PATH} />
      {child ? (
        <LogForm
          // Another child or day starts a fresh form: a kept retry body belongs to the old one.
          key={`${child.id}|${dato ?? ""}`}
          childId={child.id}
          childName={child.name}
          dato={dato}
          onSaved={() => router.replace(SLEEP_PATH)}
        />
      ) : null}
    </>
  );
}

type LogFormProps = { childId: string; childName: string; dato: string | null; onSaved: () => void };

function LogForm({ childId, childName, dato, onSaved }: LogFormProps) {
  const log = useLogSleep(childId);
  const [startText, setStartText] = useState("");
  const [endText, setEndText] = useState("");
  const [quality, setQuality] = useState<Quality>("not_rated");
  const [retryBody, setRetryBody] = useState<SleepCreate | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [overlapLine, setOverlapLine] = useState<string | null>(null);
  // After a sleep_overlap the same times would clash again: saving waits for a time change.
  const [blocked, setBlocked] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Failed sends so far: keys the retry banner, so a retry that fails again is announced again.
  const [failures, setFailures] = useState(0);
  // isPending reaches the render a tick later; a fast double tap must not send twice.
  const inFlight = useRef(false);
  // Field errors from a tap (missing times, or the server's answer) take focus to the first marked field.
  const { ref, focusFirstInvalid } = useFocusFirstInvalid();

  function onTimeChange(field: TimeField, value: string) {
    if (field === "start") setStartText(value);
    else setEndText(value);
    setRetryBody(null);
    setFieldErrors({});
    setBlocked(false);
    setMessage(null);
  }

  /** The body for a new save, or null after showing what is missing. */
  function newBody(): SleepCreate | null {
    const now = new Date();
    const errors: FieldErrors = {};
    if (!resolveDraftTime(startText, now)) errors.start = NEW_SLEEP_MESSAGES.startMissing(childName);
    if (!resolveDraftTime(endText, now)) errors.end = SLEEP_MESSAGES.wakeMissing(childName);
    const times = errors.start || errors.end ? null : resolveLoggedSleep(startText, endText, now, dato);
    if (times && times.end.getTime() <= times.start.getTime()) errors.end = errorMessage("sleep_end_before_start");
    if (!times || errors.end) {
      setFieldErrors(errors);
      setMessage(null);
      focusFirstInvalid();
      return null;
    }
    return { id: newClientId(), started_at: times.start.toISOString(), ended_at: times.end.toISOString(), quality };
  }

  function onError(error: unknown, body: SleepCreate) {
    setFailures((n) => n + 1);
    if (isRetryable(error)) {
      setRetryBody(body);
      return;
    }
    setRetryBody(null);
    if (!(error instanceof ApiError)) {
      setMessage(failureMessage(error));
      return;
    }
    if (error.code === "sleep_overlap") {
      setOverlapLine(sleepOverlapMessage(overlapClock(error), childName));
      setFieldErrors(clashingFields(body.started_at, error.details?.conflict));
      setBlocked(true);
      // Without details no field is marked: the alert banner speaks and focus stays.
      focusFirstInvalid();
    } else if (error.code === "sleep_end_before_start") {
      setFieldErrors({ end: errorMessage(error.code) });
      focusFirstInvalid();
    } else if (error.code === "in_future") {
      const named = Object.keys(error.fields ?? {}).flatMap((key) => (isApiTimeField(key) ? [API_FIELD[key]] : []));
      const fields = named.length > 0 ? named : (["end"] as TimeField[]);
      setFieldErrors(Object.fromEntries(fields.map((f) => [f, errorMessage(error.code)])));
      focusFirstInvalid();
    } else {
      setMessage(failureMessage(error));
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || log.isPending || blocked) return;
    const body = retryBody ?? newBody();
    if (!body) return;
    setFieldErrors({});
    setOverlapLine(null);
    setMessage(null);
    inFlight.current = true;
    log.mutate(body, {
      onSettled: () => {
        inFlight.current = false;
      },
      onSuccess: () => onSaved(),
      onError: (error) => onError(error, body),
    });
  }

  return (
    <FormBlock>
      <form ref={ref} className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate aria-busy={log.isPending || undefined}>
        {overlapLine ? <Banner kind="error" title={SLEEP_OVERLAP_TITLE} lines={[overlapLine]} /> : null}
        {retryBody?.ended_at ? (
          <Banner
            key={failures}
            kind="error"
            title={NEW_SLEEP_MESSAGES.saveFailed}
            lines={[
              NEW_SLEEP_MESSAGES.kept(formatClock(retryBody.started_at), formatClock(retryBody.ended_at)),
              SLEEP_MESSAGES.retryHint,
            ]}
          />
        ) : null}
        {message ? <Banner kind="error" title={message} /> : null}
        <div className="grid grid-cols-2 gap-4">
          <Field
            label="Sovnet"
            type="time"
            name="started_at"
            value={startText}
            onChange={(e) => onTimeChange("start", e.target.value)}
            error={fieldErrors.start}
            className="tabular-nums"
          />
          <Field
            label="Våknet"
            type="time"
            name="ended_at"
            value={endText}
            onChange={(e) => onTimeChange("end", e.target.value)}
            error={fieldErrors.end}
            className="tabular-nums"
          />
        </div>
        <ChoiceChips
          label="Hvordan var søvnen?"
          options={QUALITY_OPTIONS}
          value={quality}
          onChange={(value) => {
            setQuality(value);
            // An edit: the next save is a new entry with a new id (AD-26).
            setRetryBody(null);
          }}
          role="sleep"
          name="quality"
          className="pt-3"
        />
        <div className="flex flex-col gap-2 pt-4">
          <PrimaryButton
            type="submit"
            icon={retryBody ? "retry" : undefined}
            disabled={blocked || log.isPending}
            helper={blocked ? NEW_SLEEP_MESSAGES.blocked : undefined}
          >
            {retryBody ? "Prøv igjen" : NEW_SLEEP_MESSAGES.save}
          </PrimaryButton>
        </div>
      </form>
    </FormBlock>
  );
}
