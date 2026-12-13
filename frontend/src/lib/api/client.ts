// The only caller of fetch in the frontend (Consistency Conventions: Fetch transport).
// Same-origin /api/* only; Next rewrites to the backend (AD-2).
import { LOGIN_PATH, SIGNED_OUT_PATHS } from "@/lib/routes";
import type { components } from "./schema";

type ErrorEnvelope = components["schemas"]["ErrorEnvelope"];
export type ServerErrorCode = components["schemas"]["ErrorCode"];
export type ApiErrorCode = ServerErrorCode | "network_error";
/** Typed extras of an error, e.g. `conflict` on a sleep_overlap (AD-8). */
export type ApiErrorDetails = components["schemas"]["ErrorDetails"];
export type SleepConflict = components["schemas"]["SleepConflict"];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
    readonly details?: ApiErrorDetails,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export { LOGIN_PATH };

function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  if (!SIGNED_OUT_PATHS.has(window.location.pathname)) window.location.assign(LOGIN_PATH);
}

function isEnvelope(body: unknown): body is ErrorEnvelope {
  if (typeof body !== "object" || body === null || !("error" in body)) return false;
  const error = (body as { error: unknown }).error;
  return typeof error === "object" && error !== null && "code" in error;
}

/**
 * Call the API. `path` is relative to /api, e.g. "/health".
 * Throws ApiError with the envelope's code, or "network_error" when the request never completes.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string" && !headers.has("content-type")) headers.set("content-type", "application/json");
  headers.set("accept", "application/json");

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "network_error", "Network request failed");
  }

  if (res.status === 204) return undefined as T;

  let body: unknown = null;
  let parsed = true;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      parsed = false;
    }
  }

  if (res.ok) {
    // A 2xx that is not JSON (e.g. an HTML page from a misrouted rewrite) is not an API answer.
    if (!parsed) throw new ApiError(res.status, "internal_error", "Response was not JSON");
    return body as T;
  }

  if (res.status === 401) redirectToLogin();
  if (isEnvelope(body)) {
    const { code, message, fields, details } = body.error;
    throw new ApiError(res.status, code, message, fields ?? undefined, details ?? undefined);
  }
  // A non-envelope error means the backend was not reached (e.g. the rewrite target is down).
  throw new ApiError(res.status, res.status >= 500 ? "network_error" : "internal_error", `HTTP ${res.status}`);
}
