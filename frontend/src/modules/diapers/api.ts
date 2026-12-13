// Diaper endpoints (Epic 7; AD-2: every call goes through apiFetch).
import { apiFetch } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];

export type Diaper = Schemas["DiaperResponse"];
export type DiaperCreate = Schemas["DiaperCreate"];
export type DiaperKind = DiaperCreate["kind"];
export type DiaperColour = NonNullable<DiaperCreate["colour"]>;
export type DiaperConsistency = NonNullable<DiaperCreate["consistency"]>;

const diapersPath = (childId: string) => `/children/${encodeURIComponent(childId)}/diapers`;

/** Create a diaper change. 201 when new, 200 with the stored entry when `id` was already saved (AD-26). */
export const createDiaper = (childId: string, body: DiaperCreate) =>
  apiFetch<Diaper>(diapersPath(childId), { method: "POST", body: JSON.stringify(body) });

/** Delete a diaper change. 204, also when it is already gone under an owned child. */
export const deleteDiaper = (childId: string, diaperId: string) =>
  apiFetch<void>(`${diapersPath(childId)}/${encodeURIComponent(diaperId)}`, { method: "DELETE" });
