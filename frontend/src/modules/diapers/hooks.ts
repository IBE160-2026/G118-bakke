"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Overview } from "@/modules/overview/api";
import { invalidateAfterWrite, OVERVIEW } from "@/modules/overview/hooks";
import { createDiaper, deleteDiaper, type DiaperCreate } from "./api";

/**
 * Create a diaper change (POST with a client id). On success the overview of the child is
 * refetched (the Bleie tab, the band, the week and the day view all read it); the caller navigates.
 */
export function useCreateDiaper(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: DiaperCreate) => createDiaper(childId, body),
    onSuccess: () => {
      void invalidateAfterWrite(client, "diapers", childId);
    },
  });
}

/**
 * Delete a diaper change (not optimistic). On success it leaves every cached overview of the
 * child at once (moving `last_diaper_changed_at` back when it was this one), then the overview
 * is refetched.
 */
export function useDeleteDiaper(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (diaperId: string) => deleteDiaper(childId, diaperId),
    onSuccess: async (_data, diaperId) => {
      await client.cancelQueries({ queryKey: [OVERVIEW, childId] });
      client.setQueriesData<Overview>({ queryKey: [OVERVIEW, childId] }, (prev) => {
        if (!prev) return prev;
        const deleted = prev.diapers.find((d) => d.id === diaperId);
        const diapers = prev.diapers.filter((d) => d.id !== diaperId);
        let last = prev.last_diaper_changed_at;
        if (deleted && last === deleted.changed_at) {
          // The latest remaining diaper in this window, else none known until the refetch.
          last = diapers.reduce<string | null>(
            (latest, d) => (latest === null || new Date(d.changed_at) > new Date(latest) ? d.changed_at : latest),
            null,
          );
        }
        return { ...prev, diapers, last_diaper_changed_at: last };
      });
      void invalidateAfterWrite(client, "diapers", childId);
    },
  });
}
