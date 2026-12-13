import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "@/lib/api/client";

function mockFetch(impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const fn = vi.fn(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("calls the relative /api path and returns the JSON body", async () => {
    const fn = mockFetch(async () => json(200, { status: "ok" }));
    await expect(apiFetch("/health")).resolves.toEqual({ status: "ok" });
    expect(fn.mock.calls[0][0]).toBe("/api/health");
  });

  it("parses the error envelope into an ApiError", async () => {
    mockFetch(async () =>
      json(422, { error: { code: "validation_error", message: "bad", fields: { "items[0].amount": "x" } } }),
    );
    const err = await apiFetch("/x", { method: "POST", body: "{}" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: "validation_error", fields: { "items[0].amount": "x" } });
  });

  it("turns a failed request into network_error", async () => {
    mockFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(apiFetch("/health")).rejects.toMatchObject({ code: "network_error", status: 0 });
  });

  it("sends the user to /logg-inn on 401 and still throws", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/oversikt", assign } });
    mockFetch(async () => json(401, { error: { code: "unauthorized", message: "no session" } }));
    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ code: "unauthorized" });
    expect(assign).toHaveBeenCalledWith("/logg-inn");
  });

  it("does not redirect when already on /logg-inn", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/logg-inn", assign } });
    mockFetch(async () => json(401, { error: { code: "invalid_credentials", message: "wrong" } }));
    await expect(apiFetch("/auth/login", { method: "POST", body: "{}" })).rejects.toMatchObject({
      code: "invalid_credentials",
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it("does not redirect from /registrer, where no session is the expected answer", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/registrer", assign } });
    mockFetch(async () => json(401, { error: { code: "unauthorized", message: "no session" } }));
    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ code: "unauthorized" });
    expect(assign).not.toHaveBeenCalled();
  });

  it("returns undefined for 204", async () => {
    mockFetch(async () => new Response(null, { status: 204 }));
    await expect(apiFetch("/x", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("treats a non-envelope 5xx (proxy could not reach the backend) as network_error", async () => {
    mockFetch(async () => new Response("Bad Gateway", { status: 502 }));
    await expect(apiFetch("/health")).rejects.toMatchObject({ code: "network_error", status: 502 });
  });

  it("treats a non-envelope 4xx as internal_error", async () => {
    mockFetch(async () => new Response("<html>nope</html>", { status: 404 }));
    await expect(apiFetch("/health")).rejects.toMatchObject({ code: "internal_error", status: 404 });
  });

  it("rejects a 2xx that is not JSON", async () => {
    mockFetch(async () => new Response("<html></html>", { status: 200 }));
    await expect(apiFetch("/health")).rejects.toMatchObject({ code: "internal_error" });
  });

  it("sets a JSON content-type only for string bodies", async () => {
    const fn = mockFetch(async () => json(200, {}));
    await apiFetch("/x", { method: "POST", body: "{}" });
    await apiFetch("/y", { method: "POST", body: new URLSearchParams({ a: "1" }) });
    const headers = (i: number) => new Headers(fn.mock.calls[i][1]?.headers);
    expect(headers(0).get("content-type")).toBe("application/json");
    expect(headers(1).get("content-type")).not.toBe("application/json");
  });
});
