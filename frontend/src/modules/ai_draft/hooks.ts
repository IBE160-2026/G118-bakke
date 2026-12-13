"use client";

import { useMutation } from "@tanstack/react-query";
import { requestMealDraft, type DraftRequest } from "./api";

export type { DraftItem, DraftRequest, DraftStatus, GuardedDraft, MealDraft } from "./api";

/**
 * Ask for an AI draft (AD-12): a mutation, never a cached query, so nothing refetches it
 * and its answer is read once by the caller to seed its own form state. Nothing is saved.
 */
export function useMealDraft(childId: string) {
  return useMutation({
    mutationFn: (body: DraftRequest) => requestMealDraft(childId, body),
  });
}
