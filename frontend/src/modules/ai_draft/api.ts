// AI meal draft endpoint (AD-12; AD-2: every call goes through apiFetch). A draft is never
// stored: saving goes through the meals endpoint after the parent's confirm tap.
import { apiFetch } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];

export type DraftRequest = Schemas["DraftRequest"];
export type GuardedDraft = Schemas["GuardedDraft"];
export type MealDraft = Schemas["MealDraft"];
export type DraftItem = Schemas["DraftItem"];
export type DraftStatus = GuardedDraft["status"];

const draftPath = (childId: string) => `/children/${encodeURIComponent(childId)}/ai/meal-draft`;

/** Ask for a guarded draft of one sentence. 200 for every status; 429 `rate_limited` past the AI limit. */
export const requestMealDraft = (childId: string, body: DraftRequest) =>
  apiFetch<GuardedDraft>(draftPath(childId), { method: "POST", body: JSON.stringify(body) });
