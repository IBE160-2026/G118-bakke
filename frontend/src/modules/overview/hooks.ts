"use client";

import { skipToken, useQuery, type QueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { localToday, msUntilNextLocalMidnight, sevenDayWindow } from "@/lib/time";
import { useActiveChild } from "@/modules/children/hooks";
import { getOverview } from "./api";

export const OVERVIEW = "overview";

/** `['overview', child_id, localDate]`: one cache entry per child and device day (AD-25). */
export const overviewKey = (childId: string | undefined, localDate: string) =>
  [OVERVIEW, childId, localDate] as const;

/**
 * Today on the device ("YYYY-MM-DD"), switching at local midnight. A timer fires just after
 * midnight; because timers stall while a phone sleeps, the day is also re-checked whenever the
 * window gets focus or the page becomes visible.
 */
export function useLocalDate(): string {
  const [date, setDate] = useState(() => localToday());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(recheck, msUntilNextLocalMidnight(new Date()) + 1000);
    };
    function recheck() {
      setDate(localToday()); // the same string does not re-render
      schedule();
    }
    const onVisibility = () => {
      if (document.visibilityState === "visible") recheck();
    };
    // The day may have changed between the first render and this effect.
    recheck();
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return date;
}

/**
 * Today and the 6 days before it for the active child (AD-5, AD-25): one query shared by Søvn,
 * Mat, Oversikt and the day view. Refetched on window focus; a new local day is a new key and
 * a new fetch (the old day's cache stays until garbage-collected).
 * `week.days` are the 7 day keys, oldest first; group entries with `dayKey(started_at)`.
 */
export function useOverview() {
  const { child } = useActiveChild();
  const localDate = useLocalDate();
  const week = useMemo(() => sevenDayWindow(localDate), [localDate]);
  const childId = child?.id;

  const query = useQuery({
    queryKey: overviewKey(childId, localDate),
    queryFn: childId ? ({ signal }) => getOverview(childId, week.from, week.to, signal) : skipToken,
    // Screens mounting shortly after another share the cached answer; writes invalidate it,
    // and focus always refetches (another parent may have logged meanwhile).
    staleTime: 30_000,
    refetchOnWindowFocus: "always",
  });

  return { ...query, child, localDate, week };
}

/**
 * Call from every entry mutation's `onSuccess` (Stories 2.3+, 3.x, 7.4): the overview and the
 * mutated slice ("sleep", "meals" or "diapers") of that child are refetched.
 */
export function invalidateAfterWrite(client: QueryClient, slice: "sleep" | "meals" | "diapers", childId: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: [OVERVIEW, childId] }),
    client.invalidateQueries({ queryKey: [slice, childId] }),
  ]);
}

/** Sum of the server's `duration_minutes` (never recomputed from timestamps); open entries count 0. */
export function totalMinutes(entries: ReadonlyArray<{ duration_minutes?: number | null }>): number {
  return entries.reduce((sum, e) => sum + (e.duration_minutes ?? 0), 0);
}
