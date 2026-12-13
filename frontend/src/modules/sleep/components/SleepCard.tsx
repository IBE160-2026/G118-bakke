"use client";

import type { Ref } from "react";
import { Pictogram } from "@/components/pictograms";
import { Banner } from "@/components/ui/banner";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { DeleteConfirm, DeleteControl } from "@/components/ui/delete-control";
import { ROLE_CLASS } from "@/components/ui/roles";
import { cn } from "@/lib/utils";
import { formatClock, formatDuration } from "@/lib/time";
import type { Quality, Sleep } from "../api";
import { QUALITY_OPTIONS, SLEEP_MESSAGES } from "../messages";

const sleepRole = ROLE_CLASS.sleep;

/** A failure shown on one sleep (its card, or the wake-up form while it runs). */
export type SleepNotice = { title: string; lines?: readonly string[] };

export type SleepCardProps = {
  sleep: Sleep;
  /** The card is the inline delete confirmation. */
  confirming: boolean;
  /** The delete request runs: the confirmation is pending and disabled. */
  deleting: boolean;
  notice?: SleepNotice;
  /** The trash control, so the list can return focus to it. */
  trashRef: Ref<HTMLButtonElement>;
  onTrash: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  onQuality: (quality: Quality) => void;
};

/** "09:30 – 10:15". */
export const sleepRange = (sleep: Sleep) =>
  `${formatClock(sleep.started_at)} – ${sleep.ended_at ? formatClock(sleep.ended_at) : ""}`;

/**
 * A completed sleep (screens 05 and 19): a white 18 px card with a 14 px inset, the 44 px
 * sleep icon square, the range and duration, the delete control 6 px from the right edge and
 * the quality chips (at most 300 px wide, question for screen readers only). The trash turns
 * the card into the inline confirmation.
 */
export function SleepCard({
  sleep,
  confirming,
  deleting,
  notice,
  trashRef,
  onTrash,
  onCancel,
  onConfirm,
  onQuality,
}: SleepCardProps) {
  const clock = formatClock(sleep.started_at);
  if (confirming) {
    return (
      <li data-slot="sleep-card" data-sleep-id={sleep.id}>
        <DeleteConfirm
          title={SLEEP_MESSAGES.deleteConfirm(clock)}
          detail={SLEEP_MESSAGES.deleteDetail}
          onCancel={onCancel}
          onConfirm={onConfirm}
          pending={deleting}
        />
      </li>
    );
  }
  const range = sleepRange(sleep);
  return (
    <li
      data-slot="sleep-card"
      data-sleep-id={sleep.id}
      className="flex w-full min-w-0 flex-col rounded-card bg-surface pt-3.5 pr-1.5 pb-2.5 pl-3.5"
    >
      <div className="flex min-w-0 items-start gap-3.5">
        <span
          aria-hidden
          className={cn("flex size-11 shrink-0 items-center justify-center rounded-icon-square", sleepRole.fill, sleepRole.ink)}
        >
          <Pictogram name="moon" size={24} strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col pt-0.5">
          <p className="truncate text-title text-ink tabular-nums">{range}</p>
          <p className="truncate text-body-sm text-ink-sub tabular-nums">{formatDuration(sleep.duration_minutes ?? 0)}</p>
        </div>
        <DeleteControl variant="on-surface" aria-label={SLEEP_MESSAGES.deleteLabel(clock)} ref={trashRef} onClick={onTrash} />
      </div>
      <div className="mt-1.5 pr-2">
        <ChoiceChips
          label={SLEEP_MESSAGES.qualityQuestion(range)}
          hideLabel
          options={QUALITY_OPTIONS}
          value={sleep.quality}
          onChange={onQuality}
          role="sleep"
          className="max-w-[300px]"
        />
      </div>
      {notice ? <Banner kind="error" title={notice.title} lines={notice.lines} className="mt-3 mr-2" /> : null}
    </li>
  );
}
