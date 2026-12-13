"use client";

import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useActiveChild } from "@/modules/children/hooks";
import { invalidateAfterWrite } from "@/modules/overview/hooks";
import { createMeal, getFoods, type MealCreate } from "./api";

/**
 * Create a meal (POST with a client id). On success the overview and meal queries of the
 * child are refetched; the caller navigates.
 */
export function useCreateMeal(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: MealCreate) => createMeal(childId, body),
    onSuccess: () => {
      void invalidateAfterWrite(client, "meals", childId);
    },
  });
}

/** `['meals', child_id, 'foods']`: under the `meals` slice, so `invalidateAfterWrite` refetches it. */
export const foodsKey = (childId: string | undefined) => ["meals", childId, "foods"] as const;

/**
 * The active child's Food Catalog (AD-11). Waits for the active child; shared for 30 s,
 * refetched on window focus and after every meal write.
 */
export function useFoods() {
  const { child } = useActiveChild();
  const childId = child?.id;
  return useQuery({
    queryKey: foodsKey(childId),
    queryFn: childId ? ({ signal }) => getFoods(childId, signal) : skipToken,
    staleTime: 30_000,
    refetchOnWindowFocus: "always",
  });
}
