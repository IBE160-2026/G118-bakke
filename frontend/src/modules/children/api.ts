// Children endpoints (AD-2: every call goes through apiFetch).
import { apiFetch } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type Child = components["schemas"]["ChildResponse"];
export type ChildCreate = components["schemas"]["ChildCreate"];
export type ChildUpdate = components["schemas"]["ChildUpdate"];

export const listChildren = () => apiFetch<Child[]>("/children");

export const createChild = (body: ChildCreate) =>
  apiFetch<Child>("/children", { method: "POST", body: JSON.stringify(body) });

/** Change only the fields in `body` (PATCH). */
export const updateChild = (childId: string, body: ChildUpdate) =>
  apiFetch<Child>(`/children/${encodeURIComponent(childId)}`, { method: "PATCH", body: JSON.stringify(body) });
