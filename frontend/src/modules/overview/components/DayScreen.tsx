"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Banner } from "@/components/ui/banner";
import { SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { HOME_PATH } from "@/lib/routes";
import { formatDate } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useDeleteDiaper } from "@/modules/diapers/hooks";
import { DIAPER_MESSAGES } from "@/modules/diapers/messages";
import { useDeleteMeal } from "@/modules/meals/hooks";
import { MEAL_MESSAGES } from "@/modules/meals/messages";
import { useDeleteSleep } from "@/modules/sleep/hooks";
import { failureMessage, isRetryable, SLEEP_MESSAGES } from "@/modules/sleep/messages";
import { DAY_MESSAGES, daySubline } from "../day";
import { useOverview } from "../hooks";
import { todayEntries, type BoardEntry } from "../today";
import { EmptyDay } from "./EmptyDay";
import { EntryRow, type EntryNotice } from "./EntryRow";

/**
 * The day view `/oversikt/{dato}` (screens 04 and 20): a back header with the day and its
 * totals, the day's entries as role rows in time order, each with a delete control and the
 * inline confirmation, or the empty-day card. A date outside the 7-day window (or not a date)
 * goes to `/oversikt`. Reads only the shared overview query.
 */
export function DayScreen({ dato }: { dato: string }) {
  const router = useRouter();
  const { data, child, week, isError, error, refetch } = useOverview();
  const inWindow = week.days.includes(dato);

  useEffect(() => {
    if (!inWindow) router.replace(HOME_PATH);
  }, [inWindow, router]);

  if (!inWindow) return null;

  const entries = data ? todayEntries(data, dato) : [];
  // A failed background refetch keeps the last answer on screen; 401 is the session guard's.
  const loadFailed = !data && isError && !(error instanceof ApiError && error.status === 401);
  // A non-breaking space keeps the subline's height while loading.
  const subline = daySubline(data, entries) || " ";

  return (
    <>
      <ScreenHeader title={formatDate(dato)} subline={subline} back={HOME_PATH} />
      {loadFailed ? (
        <FormBlock>
          <Banner
            kind="error"
            title={DAY_MESSAGES.loadFailed}
            lines={[errorMessage(error instanceof ApiError ? error.code : "network_error")]}
          >
            <SecondaryButton
              type="button"
              size="small"
              icon="retry"
              aria-label={DAY_MESSAGES.retryLoad}
              onClick={() => void refetch()}
            >
              {DAY_MESSAGES.retry}
            </SecondaryButton>
          </Banner>
        </FormBlock>
      ) : data && child ? (
        <div className="w-full min-w-0 px-gutter">
          <DayEntries key={child.id} childId={child.id} dato={dato} entries={entries} refetch={() => void refetch()} />
        </div>
      ) : null}
    </>
  );
}

type Focus = { kind: "trash"; id: string } | { kind: "heading"; deletedId: string };

const without = (set: ReadonlySet<string>, id: string) => {
  const next = new Set(set);
  next.delete(id);
  return next;
};

type DayEntriesProps = { childId: string; dato: string; entries: BoardEntry[]; refetch: () => void };

/**
 * The rows, stepping 62 px (56 + 6), with their delete state, or the empty-day card (kept in
 * this component, so focus still moves once the last entry is deleted). Focus returns to the
 * trash after "Avbryt" or a failed delete, and to the screen heading after a delete.
 */
function DayEntries({ childId, dato, entries, refetch }: DayEntriesProps) {
  const now = useNow(60_000);
  const trashRefs = useRef(new Map<string, HTMLButtonElement>());
  const [confirming, setConfirming] = useState<ReadonlySet<string>>(() => new Set());
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(() => new Set());
  const [notices, setNotices] = useState<Readonly<Record<string, EntryNotice>>>({});
  // Applied after the render that mounts the target: the restored row, or the heading once
  // the deleted entry has left the list (the cache update may render after the delete resolves).
  const pendingFocus = useRef<Focus | null>(null);
  const removeSleep = useDeleteSleep(childId);
  const removeMeal = useDeleteMeal(childId);
  const removeDiaper = useDeleteDiaper(childId);

  useEffect(() => {
    const focus = pendingFocus.current;
    if (!focus) return;
    if (focus.kind === "heading" && entries.some((e) => e.id === focus.deletedId)) return;
    pendingFocus.current = null;
    const trash = focus.kind === "trash" ? trashRefs.current.get(focus.id) : undefined;
    if (trash) {
      trash.focus();
      return;
    }
    const heading = document.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  });

  const clearNotice = (id: string) =>
    setNotices((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

  async function remove(entry: BoardEntry): Promise<boolean> {
    try {
      if (entry.kind === "sleep") await removeSleep.mutateAsync(entry.id);
      else if (entry.kind === "diaper") await removeDiaper.mutateAsync(entry.id);
      else await removeMeal.mutateAsync(entry.id);
      return true;
    } catch (failure) {
      const kept = {
        sleep: { title: SLEEP_MESSAGES.deleteFailed, lines: [SLEEP_MESSAGES.deleteKept] },
        meal: { title: MEAL_MESSAGES.deleteFailed, lines: [MEAL_MESSAGES.deleteKept] },
        diaper: { title: DIAPER_MESSAGES.deleteFailed, lines: [DIAPER_MESSAGES.deleteKept] },
      }[entry.kind];
      const notice: EntryNotice = isRetryable(failure) ? kept : { title: failureMessage(failure) };
      setNotices((prev) => ({ ...prev, [entry.id]: notice }));
      if (!isRetryable(failure)) refetch();
      return false;
    }
  }

  async function confirmDelete(entry: BoardEntry) {
    if (deleting.has(entry.id)) return;
    clearNotice(entry.id);
    setDeleting((prev) => new Set(prev).add(entry.id));
    const deleted = await remove(entry);
    pendingFocus.current = deleted ? { kind: "heading", deletedId: entry.id } : { kind: "trash", id: entry.id };
    setDeleting((prev) => without(prev, entry.id));
    setConfirming((prev) => without(prev, entry.id));
  }

  if (entries.length === 0) return <EmptyDay dato={dato} />;

  return (
    <ul aria-label={DAY_MESSAGES.entries} className="flex min-w-0 flex-col gap-1.5">
      {entries.map((entry) => (
        <EntryRow
          key={entry.id}
          entry={entry}
          now={now}
          confirming={confirming.has(entry.id)}
          deleting={deleting.has(entry.id)}
          notice={notices[entry.id]}
          trashRef={(el) => {
            if (el) trashRefs.current.set(entry.id, el);
            else trashRefs.current.delete(entry.id);
          }}
          onTrash={() => {
            clearNotice(entry.id);
            setConfirming((prev) => new Set(prev).add(entry.id));
          }}
          onCancel={() => {
            pendingFocus.current = { kind: "trash", id: entry.id };
            setConfirming((prev) => without(prev, entry.id));
          }}
          onConfirm={() => void confirmDelete(entry)}
        />
      ))}
    </ul>
  );
}
