"use client";

import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useActiveChild } from "@/modules/children/hooks";
import type { Overview } from "@/modules/overview/api";
import { invalidateAfterWrite, OVERVIEW } from "@/modules/overview/hooks";
import { createMeal, deleteMeal, getFoods, type MealCreate } from "./api";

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

/**
 * Delete a meal (not optimistic). On success it leaves every cached overview of the child at
 * once (moving `last_meal_started_at` back when it was this meal), then the overview and meal queries (the Food Catalog included) are refetched.
 */
export function useDeleteMeal(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (mealId: string) => deleteMeal(childId, mealId),
    onSuccess: async (_data, mealId) => {
      await client.cancelQueries({ queryKey: [OVERVIEW, childId] });
      client.setQueriesData<Overview>({ queryKey: [OVERVIEW, childId] }, (prev) => {
        if (!prev) return prev;
        const deleted = prev.meals.find((m) => m.id === mealId);
        const meals = prev.meals.filter((m) => m.id !== mealId);
        let last = prev.last_meal_started_at;
        if (deleted && last === deleted.started_at) {
          // The latest remaining meal in this window, else none known until the refetch.
          last = meals.reduce<string | null>(
            (latest, m) => (latest === null || new Date(m.started_at) > new Date(latest) ? m.started_at : latest),
            null,
          );
        }
        return { ...prev, meals, last_meal_started_at: last };
      });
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
