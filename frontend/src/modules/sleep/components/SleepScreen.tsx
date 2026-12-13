"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Pictogram } from "@/components/pictograms";
import { Banner } from "@/components/ui/banner";
import { Button, PrimaryButton, SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { newClientId } from "@/lib/client-id";
import { errorMessage } from "@/lib/errors";
import { SLEEP_NEW_PATH } from "@/lib/routes";
import { dayKey, elapsedMinutes, formatClock, formatDayHeading, formatDuration } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useOverview } from "@/modules/overview/hooks";
import type { Sleep, SleepCreate } from "../api";
import { useDeleteSleep, useSetSleepQuality, useStartSleep } from "../hooks";
import { failureMessage, isRetryable, SLEEP_MESSAGES } from "../messages";
import { LiveSleepCard } from "./LiveSleepCard";
import type { SleepNotice } from "./SleepCard";
import { TodaySleeps } from "./TodaySleeps";
import { WakeForm } from "./WakeForm";

const DAY_MINUTES = 24 * 60;

/**
 * The awake subline: "{navn} har vært våken i {varighet}" since the last wake-up, or the date
 * when there is none or it is 24 hours or more ago.
 */
export function awakeSubline(name: string, lastEndedAt: string | null, now: Date): string {
  if (lastEndedAt) {
    const minutes = elapsedMinutes(lastEndedAt, now);
    if (minutes < DAY_MINUTES) return `${name} har vært våken i ${formatDuration(minutes)}`;
  }
  return formatDayHeading(now);
}

/** Today's completed sleeps (grouped by start day, never split at midnight), in `started_at` order. */
export function todaysSleeps(sleeps: readonly Sleep[], localDate: string): Sleep[] {
  return sleeps
    .filter((s) => s.ended_at !== null && dayKey(s.started_at) === localDate)
    .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime());
}

/**
 * The Søvn tab (screens 19 and 05): awake with "Start søvn", or sleeping with the live card
 * and the wake-up form; below, today's completed sleeps with quality chips and delete.
 */
export function SleepScreen() {
  const { data, child, localDate, isError, error, refetch } = useOverview();
  const now = useNow(1000);
  // A failure that outlives the switch between awake and sleeping (e.g. the sleep was
  // completed on another device); cleared by the next start or save.
  const [notice, setNotice] = useState<string | null>(null);
  // Failures on one sleep, keyed by its id here so they survive the live -> completed switch
  // and the card's confirm state; cleared by the next action on that sleep.
  const [sleepNotices, setSleepNotices] = useState<Readonly<Record<string, SleepNotice>>>({});
  const childId = child?.id ?? "";

  function setSleepNotice(sleepId: string, next: SleepNotice | null) {
    setSleepNotices((prev) => {
      if (next) return { ...prev, [sleepId]: next };
      if (!(sleepId in prev)) return prev;
      const rest = { ...prev };
      delete rest[sleepId];
      return rest;
    });
  }

  // Screen-level mutations: their callbacks outlive the cards and the wake-up form.
  // No refetch here: the overview is refetched once the child's last quality PATCH settles.
  const quality = useSetSleepQuality(childId, (sleepId, failure) => {
    setSleepNotice(
      sleepId,
      isRetryable(failure)
        ? { title: SLEEP_MESSAGES.qualityFailed, lines: [SLEEP_MESSAGES.qualityKept] }
        : { title: failureMessage(failure) },
    );
  });
  const remove = useDeleteSleep(childId);

  async function deleteSleep(sleepId: string): Promise<boolean> {
    try {
      await remove.mutateAsync(sleepId);
      return true;
    } catch (failure) {
      if (isRetryable(failure)) {
        setSleepNotice(sleepId, { title: SLEEP_MESSAGES.deleteFailed, lines: [SLEEP_MESSAGES.deleteKept] });
      } else {
        setSleepNotice(sleepId, { title: failureMessage(failure) });
        void refetch();
      }
      return false;
    }
  }

  if (!data || !child) {
    if (isError && !(error instanceof ApiError && error.status === 401)) {
      const code = error instanceof ApiError ? error.code : "network_error";
      return (
        <>
          <ScreenHeader title="Søvn" />
          <FormBlock>
            <Banner kind="error" title={errorMessage(code)}>
              <SecondaryButton type="button" size="small" icon="retry" onClick={() => void refetch()}>
                Prøv igjen
              </SecondaryButton>
            </Banner>
          </FormBlock>
        </>
      );
    }
    return <ScreenHeader title="Søvn" />;
  }

  const open = data.open_sleep;
  const today = todaysSleeps(data.sleeps, localDate);
  // Notices on a sleep that is not shown any more (deleted on another device, or a night
  // sleep now completed under yesterday): shown at the top until the next start or save.
  const orphanIds = Object.keys(sleepNotices).filter((id) => id !== open?.id && !today.some((s) => s.id === id));
  const dropOrphans = () => orphanIds.forEach((id) => setSleepNotice(id, null));
  const subline = open ? formatDayHeading(now) : awakeSubline(child.name, data.last_sleep_ended_at, now);

  return (
    <>
      <ScreenHeader title="Søvn" subline={subline} />
      <FormBlock>
        {notice ? <Banner kind="error" title={notice} /> : null}
        {orphanIds.map((id) => (
          <Banner key={id} kind="error" title={sleepNotices[id].title} lines={sleepNotices[id].lines} />
        ))}
        {open ? (
          <>
            <LiveSleepCard startedAt={open.started_at} now={now} />
            <WakeForm
              key={open.id}
              childId={child.id}
              childName={child.name}
              openSleep={open}
              now={now}
              notice={sleepNotices[open.id]}
              onQuality={(value) => {
                setSleepNotice(open.id, null);
                quality.mutate({ sleepId: open.id, quality: value });
              }}
              onAction={() => {
                setNotice(null);
                setSleepNotice(open.id, null);
                dropOrphans();
              }}
              onGone={(message) => {
                setNotice(message);
                void refetch();
              }}
            />
          </>
        ) : (
          <AwakeActions
            childId={child.id}
            onAction={() => {
              setNotice(null);
              dropOrphans();
            }}
            onFailed={(message) => {
              setNotice(message);
              void refetch();
            }}
          />
        )}
        <TodaySleeps
          sleeps={today}
          sleeping={open !== null}
          notices={sleepNotices}
          onAction={(sleepId) => setSleepNotice(sleepId, null)}
          onQuality={(sleepId, value) => quality.mutate({ sleepId, quality: value })}
          onDelete={deleteSleep}
        />
      </FormBlock>
    </>
  );
}

/**
 * "Start søvn" (one tap, at now) and "Legg inn søvn i ettertid". A network failure keeps the
 * start time and turns the primary into "Prøv igjen", which resends the same id and
 * `started_at` (AD-26); any other failure shows its message, drops the id and refetches.
 */
type AwakeActionsProps = {
  childId: string;
  /** A start was tapped: clear an earlier message. */
  onAction: () => void;
  /** The start was rejected: show `message` and refetch the overview. */
  onFailed: (message: string) => void;
};

function AwakeActions({ childId, onAction, onFailed }: AwakeActionsProps) {
  const start = useStartSleep(childId);
  const [pending, setPending] = useState<SleepCreate | null>(null);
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
      <Button variant="secondary" size="regular" asChild>
        <Link href={SLEEP_NEW_PATH}>
          <Pictogram name="clock" size={22} />
          <span className="truncate">Legg inn søvn i ettertid</span>
        </Link>
      </Button>
    </>
  );
}
