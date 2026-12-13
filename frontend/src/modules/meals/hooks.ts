"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateAfterWrite } from "@/modules/overview/hooks";
import { createMeal, type MealCreate } from "./api";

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
