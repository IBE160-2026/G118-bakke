"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import type { Overview } from "@/modules/overview/api";
import { sevenDayWindow } from "@/lib/time";
import { invalidateAfterWrite, OVERVIEW } from "@/modules/overview/hooks";
import {
  createSleep,
  deleteSleep,
  updateSleep,
  type Quality,
  type Sleep,
  type SleepCreate,
  type SleepUpdate,
} from "./api";

/** Apply `change` to every cached overview of the child (every local day it is cached for). */
function patchOverviews(client: QueryClient, childId: string, change: (prev: Overview) => Overview) {
  client.setQueriesData<Overview>({ queryKey: [OVERVIEW, childId] }, (prev) => (prev ? change(prev) : prev));
}

const later = (a: string | null, b: string | null) =>
  a && b ? (new Date(a).getTime() >= new Date(b).getTime() ? a : b) : (a ?? b);

/**
 * Start a sleep (POST with a client id). On success the cached overview shows it running at
 * once, then the overview and sleep queries of the child are refetched.
 */
export function useStartSleep(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: SleepCreate) => createSleep(childId, body),
    onSuccess: async (sleep: Sleep) => {
      await client.cancelQueries({ queryKey: [OVERVIEW, childId] });
      patchOverviews(client, childId, (prev) => ({ ...prev, open_sleep: sleep.ended_at ? prev.open_sleep : sleep }));
      void invalidateAfterWrite(client, "sleep", childId);
    },
  });
}

/** Completed sleeps in `started_at` order (the server's order: started_at, then id). */
const byStart = (a: Sleep, b: Sleep) =>
  new Date(a.started_at).getTime() - new Date(b.started_at).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Record the wake-up of the open sleep `sleepId` (PATCH `ended_at` only; the quality is set
 * by its own PATCH). On success the cached overview has no open sleep, the new last wake-up
 * and the completed sleep in its list at once (keeping a quality picked meanwhile), then the
 * overview and sleep queries of the child are refetched.
 */
export function useEndSleep(childId: string, sleepId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: SleepUpdate) => updateSleep(childId, sleepId, body),
    onSuccess: async (sleep: Sleep) => {
      await client.cancelQueries({ queryKey: [OVERVIEW, childId] });
      patchOverviews(client, childId, (prev) => ({
        ...prev,
        open_sleep: prev.open_sleep?.id === sleep.id ? null : prev.open_sleep,
        last_sleep_ended_at: later(prev.last_sleep_ended_at, sleep.ended_at),
        sleeps: prev.sleeps.some((s) => s.id === sleep.id)
          ? prev.sleeps
          : [...prev.sleeps, prev.open_sleep?.id === sleep.id ? { ...sleep, quality: prev.open_sleep.quality } : sleep].sort(
              byStart,
            ),
      }));
      void invalidateAfterWrite(client, "sleep", childId);
    },
  });
}

/** Set the quality of sleep `sleepId` (open or completed) in every cached overview of the child. */
function withQuality(prev: Overview, sleepId: string, next: (quality: Quality) => Quality): Overview {
  const open = prev.open_sleep;
  return {
    ...prev,
    open_sleep: open?.id === sleepId ? { ...open, quality: next(open.quality) } : open,
    sleeps: prev.sleeps.map((s) => (s.id === sleepId ? { ...s, quality: next(s.quality) } : s)),
  };
}

function cachedQuality(client: QueryClient, childId: string, sleepId: string): Quality | undefined {
  for (const [, overview] of client.getQueriesData<Overview>({ queryKey: [OVERVIEW, childId] })) {
    const sleep = overview?.open_sleep?.id === sleepId ? overview.open_sleep : overview?.sleeps.find((s) => s.id === sleepId);
    if (sleep) return sleep.quality;
  }
  return undefined;
}

export type QualityChange = { sleepId: string; quality: Quality };

/**
 * Set a sleep's quality (PATCH `quality` only), optimistically: the cached overview shows the
 * new quality at once. The child's quality PATCHes are sent one after another (one mutation
 * scope), so the server always ends at the last tap. On failure the quality goes back, but only if it has not been changed
 * again since, and `onFailed` gets the sleep id and the error. Once the child's last quality
 * PATCH settles, the overview and sleep queries are refetched.
 */
export function useSetSleepQuality(childId: string, onFailed: (sleepId: string, error: unknown) => void) {
  const client = useQueryClient();
  const mutationKey = ["sleep", "quality", childId];
  // The latest change per sleep: an older failure must not undo a newer tap.
  const latest = useRef(new Map<string, symbol>());
  return useMutation({
    mutationKey,
    // Serial: onMutate still runs at tap time, the request waits for the one before it.
    scope: { id: `sleep-quality-${childId}` },
    mutationFn: ({ sleepId, quality }: QualityChange) => updateSleep(childId, sleepId, { quality }),
    onMutate: async ({ sleepId, quality }: QualityChange) => {
      const token = Symbol(sleepId);
      latest.current.set(sleepId, token);
      await client.cancelQueries({ queryKey: [OVERVIEW, childId] });
      const previous = cachedQuality(client, childId, sleepId);
      patchOverviews(client, childId, (prev) => withQuality(prev, sleepId, () => quality));
      return { token, previous };
    },
    onError: (error, { sleepId, quality }, context) => {
      if (context?.previous !== undefined && latest.current.get(sleepId) === context.token) {
        const previous = context.previous;
        patchOverviews(client, childId, (prev) => withQuality(prev, sleepId, (q) => (q === quality ? previous : q)));
      }
      onFailed(sleepId, error);
    },
    onSettled: (_data, _error, { sleepId }, context) => {
      if (context && latest.current.get(sleepId) === context.token) latest.current.delete(sleepId);
      // This mutation still counts as running here (queued ones count too): 1 means it is the last one.
      if (client.isMutating({ mutationKey }) === 1) void invalidateAfterWrite(client, "sleep", childId);
    },
  });
}

/**
 * Delete a sleep (not optimistic). On success it leaves every cached overview of the child at
 * once, then the overview and sleep queries are refetched.
 */
export function useDeleteSleep(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (sleepId: string) => deleteSleep(childId, sleepId),
    onSuccess: async (_data, sleepId) => {
      await client.cancelQueries({ queryKey: [OVERVIEW, childId] });
      patchOverviews(client, childId, (prev) => ({
        ...prev,
        open_sleep: prev.open_sleep?.id === sleepId ? null : prev.open_sleep,
        sleeps: prev.sleeps.filter((s) => s.id !== sleepId),
      }));
      void invalidateAfterWrite(client, "sleep", childId);
    },
  });
}

/**
 * Log a completed sleep after the fact (POST with both times and a client id). On success every
 * cached overview of the child whose window holds the sleep's start lists it at once, and the
 * last wake-up moves on if it is later; then the overview and sleep queries are refetched.
 */
export function useLogSleep(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: SleepCreate) => createSleep(childId, body),
    onSuccess: async (sleep: Sleep) => {
      await client.cancelQueries({ queryKey: [OVERVIEW, childId] });
      const startMs = new Date(sleep.started_at).getTime();
      for (const [key, prev] of client.getQueriesData<Overview>({ queryKey: [OVERVIEW, childId] })) {
        if (!prev) continue;
        const localDate = key[2];
        let sleeps = prev.sleeps;
        if (typeof localDate === "string" && sleep.ended_at && !sleeps.some((s) => s.id === sleep.id)) {
          const window = sevenDayWindow(localDate);
          if (startMs >= new Date(window.from).getTime() && startMs < new Date(window.to).getTime()) {
            sleeps = [...sleeps, sleep].sort(
              (a, b) =>
                new Date(a.started_at).getTime() - new Date(b.started_at).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
            );
          }
        }
        client.setQueryData<Overview>(key, {
          ...prev,
          sleeps,
          last_sleep_ended_at: later(prev.last_sleep_ended_at, sleep.ended_at),
        });
      }
      void invalidateAfterWrite(client, "sleep", childId);
    },
  });
}
