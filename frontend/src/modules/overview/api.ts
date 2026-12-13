// Overview endpoint (AD-2: every call goes through apiFetch; AD-25: one shared read).
import { apiFetch } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type Overview = components["schemas"]["OverviewResponse"];
export type Sleep = components["schemas"]["SleepResponse"];
export type Meal = components["schemas"]["MealResponse"];
export type MealItem = components["schemas"]["MealItemResponse"];
export type Diaper = components["schemas"]["DiaperResponse"];

/** The overview of one child for the window `[from, to)` (UTC ISO strings from sevenDayWindow). */
export const getOverview = (childId: string, from: string, to: string, signal?: AbortSignal) =>
  apiFetch<Overview>(`/children/${encodeURIComponent(childId)}/overview?${new URLSearchParams({ from, to })}`, {
    signal,
  });
