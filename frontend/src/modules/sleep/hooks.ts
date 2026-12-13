"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Overview } from "@/modules/overview/api";
import { sevenDayWindow } from "@/lib/time";
import { invalidateAfterWrite, OVERVIEW } from "@/modules/overview/hooks";
import { createSleep, updateSleep, type Sleep, type SleepCreate, type SleepUpdate } from "./api";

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

/**
 * Record the wake-up of the open sleep `sleepId` (PATCH `ended_at`, maybe `quality`). On
 * success the cached overview has no open sleep and the new last wake-up at once, then the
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
