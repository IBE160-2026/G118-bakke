"use client";

import { useRef, useState } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton } from "@/components/ui/button";
import { newClientId } from "@/lib/client-id";
import { formatClock } from "@/lib/time";
import type { SleepCreate } from "../api";
import { useStartSleep } from "../hooks";
import { failureMessage, isRetryable, SLEEP_MESSAGES } from "../messages";

export type StartSleepButtonProps = {
  childId: string;
  /** A start was tapped: clear an earlier message. */
  onAction: () => void;
  /** The start was rejected: show `message` and refetch the overview. */
  onFailed: (message: string) => void;
};

/**
 * The navy "Start søvn" (one tap, at now), shared by the Søvn tab and Oversikt. A network or
 * server failure keeps the start time and turns the primary into "Prøv igjen", which resends
 * the same id and `started_at` (AD-26); any other failure goes to `onFailed` and drops the id.
 */
export function StartSleepButton({ childId, onAction, onFailed }: StartSleepButtonProps) {
  const start = useStartSleep(childId);
  const [pending, setPending] = useState<SleepCreate | null>(null);
  // Failed starts so far: keys the retry banner, so a retry that fails again is announced again.
  const [failures, setFailures] = useState(0);
  // The mutation's isPending reaches the render a tick later; a fast double tap must not
  // slip through with a second id.
  const inFlight = useRef(false);

  function onClick() {
    if (inFlight.current || start.isPending) return;
    inFlight.current = true;
    const body: SleepCreate = pending ?? { id: newClientId(), started_at: new Date().toISOString() };
    onAction();
    start.mutate(body, {
      onSettled: () => {
        inFlight.current = false;
      },
      onSuccess: () => setPending(null),
      onError: (error) => {
        if (isRetryable(error)) {
          setFailures((n) => n + 1);
          setPending(body);
          return;
        }
        setPending(null);
        onFailed(failureMessage(error));
      },
    });
  }

  return (
    <>
      {pending ? (
        <Banner
          key={failures}
          kind="error"
          title={SLEEP_MESSAGES.startFailed}
          lines={[SLEEP_MESSAGES.startKept(formatClock(pending.started_at)), SLEEP_MESSAGES.retryHint]}
        />
      ) : null}
      <PrimaryButton
        icon={pending ? "retry" : "moon"}
        onClick={onClick}
        disabled={start.isPending}
        aria-busy={start.isPending || undefined}
      >
        {pending ? "Prøv igjen" : "Start søvn"}
      </PrimaryButton>
    </>
  );
}
