// Sleep endpoints (AD-2: every call goes through apiFetch).
import { apiFetch } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type Sleep = components["schemas"]["SleepResponse"];
export type SleepCreate = components["schemas"]["SleepCreate"];
export type SleepUpdate = components["schemas"]["SleepUpdate"];
export type Quality = components["schemas"]["Quality"];

const sleepsPath = (childId: string) => `/children/${encodeURIComponent(childId)}/sleeps`;

/** Create a sleep. 201 when new, 200 with the stored sleep when `id` was already saved (AD-26). */
export const createSleep = (childId: string, body: SleepCreate) =>
  apiFetch<Sleep>(sleepsPath(childId), { method: "POST", body: JSON.stringify(body) });

/** Complete an open sleep (`ended_at`) or set the quality of any sleep (AD-9). */
export const updateSleep = (childId: string, sleepId: string, body: SleepUpdate) =>
  apiFetch<Sleep>(`${sleepsPath(childId)}/${encodeURIComponent(sleepId)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

/** Delete a sleep. 204, also when it is already gone under an owned child. */
export const deleteSleep = (childId: string, sleepId: string) =>
  apiFetch<void>(`${sleepsPath(childId)}/${encodeURIComponent(sleepId)}`, { method: "DELETE" });
