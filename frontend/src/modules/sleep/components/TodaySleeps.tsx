"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatDuration } from "@/lib/time";
import { totalMinutes } from "@/modules/overview/hooks";
import type { Quality, Sleep } from "../api";
import { SLEEP_MESSAGES } from "../messages";
import { SleepCard, type SleepNotice } from "./SleepCard";

export type TodaySleepsProps = {
  /** Today's completed sleeps in `started_at` order. */
  sleeps: readonly Sleep[];
  /** A sleep runs: the list is "Tidligere i dag" (no total) and is left out when empty. */
  sleeping: boolean;
  notices: Readonly<Record<string, SleepNotice>>;
  /** An action on the sleep (quality, trash, delete): clear its notice. */
  onAction: (sleepId: string) => void;
  onQuality: (sleepId: string, quality: Quality) => void;
  /** Send the delete; resolves true when the sleep is gone, false when it failed (with a notice). */
  onDelete: (sleepId: string) => Promise<boolean>;
};

type Focus = { kind: "trash"; id: string } | { kind: "heading"; deletedId: string };

const without = (set: ReadonlySet<string>, id: string) => {
  const next = new Set(set);
  next.delete(id);
  return next;
};

/**
 * The list under the top part (screens 19 and 05): "I dag" with the day's total, or
 * "Tidligere i dag" while a sleep runs, the sleep cards (with their inline delete
 * confirmation), the empty line and the footnotes. Focus returns to the trash after
 * "Avbryt" or a failed delete, and to the list heading after a delete.
 */
export function TodaySleeps({ sleeps, sleeping, notices, onAction, onQuality, onDelete }: TodaySleepsProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const trashRefs = useRef(new Map<string, HTMLButtonElement>());
  const [confirming, setConfirming] = useState<ReadonlySet<string>>(() => new Set());
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(() => new Set());
  // Applied after the render that mounts the target: the restored card, or the list once the
  // deleted sleep has left it (the cache update may render after the delete resolves).
  const pendingFocus = useRef<Focus | null>(null);

  useEffect(() => {
    const focus = pendingFocus.current;
    if (!focus) return;
    if (focus.kind === "heading" && sleeps.some((s) => s.id === focus.deletedId)) return;
    pendingFocus.current = null;
    const trash = focus.kind === "trash" ? trashRefs.current.get(focus.id) : undefined;
    if (trash) {
      trash.focus();
      return;
    }
    // The card is gone (deleted, or removed by a refetch), or the sleeping list is left out
    // once empty: the list heading, else the screen heading.
    const target = headingRef.current ?? document.querySelector<HTMLElement>("h1");
    if (target && !headingRef.current) target.tabIndex = -1;
    target?.focus();
  });

  async function confirmDelete(id: string) {
    if (deleting.has(id)) return;
    onAction(id);
    setDeleting((prev) => new Set(prev).add(id));
    const deleted = await onDelete(id);
    pendingFocus.current = deleted ? { kind: "heading", deletedId: id } : { kind: "trash", id };
    setDeleting((prev) => without(prev, id));
    setConfirming((prev) => without(prev, id));
  }

  const list =
    sleeps.length > 0 ? (
      <ul className="flex flex-col gap-2.5">
        {sleeps.map((sleep) => (
          <SleepCard
            key={sleep.id}
            sleep={sleep}
            confirming={confirming.has(sleep.id)}
            deleting={deleting.has(sleep.id)}
            notice={notices[sleep.id]}
            trashRef={(el) => {
              if (el) trashRefs.current.set(sleep.id, el);
              else trashRefs.current.delete(sleep.id);
            }}
            onTrash={() => {
              onAction(sleep.id);
              setConfirming((prev) => new Set(prev).add(sleep.id));
            }}
            onCancel={() => {
              pendingFocus.current = { kind: "trash", id: sleep.id };
              setConfirming((prev) => without(prev, sleep.id));
            }}
            onConfirm={() => void confirmDelete(sleep.id)}
            onQuality={(quality) => {
              onAction(sleep.id);
              onQuality(sleep.id, quality);
            }}
          />
        ))}
      </ul>
    ) : null;

  return (
    <>
      {sleeping && !list ? null : (
        <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-2.5 pt-3">
          <div className="flex min-w-0 items-baseline justify-between gap-3 px-2">
            <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-title text-ink">
              {sleeping ? SLEEP_MESSAGES.earlierToday : SLEEP_MESSAGES.today}
            </h2>
            {!sleeping && sleeps.length > 0 ? (
              <p className="shrink-0 text-body-sm text-ink-sub tabular-nums">
                {SLEEP_MESSAGES.todayTotal(formatDuration(totalMinutes(sleeps)))}
              </p>
            ) : null}
          </div>
          {list ?? <p className="px-2 text-body-sm text-ink-sub">{SLEEP_MESSAGES.noneToday}</p>}
        </section>
      )}
      <div className="flex flex-col px-2 pt-1 text-caption leading-[19px] text-ink-sub">
        <p>{SLEEP_MESSAGES.qualityAnyTime}</p>
        <p>{SLEEP_MESSAGES.fixTimes}</p>
      </div>
    </>
  );
}
