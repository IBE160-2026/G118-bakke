// @vitest-environment jsdom
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getOverview } from "@/modules/overview/api";
import { invalidateAfterWrite, overviewKey, totalMinutes, useLocalDate, useOverview } from "@/modules/overview/hooks";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const empty = { open_sleep: null, last_sleep_ended_at: null, last_meal_started_at: null, sleeps: [], meals: [] };

let fetchMock: ReturnType<typeof vi.fn>;
let client: QueryClient;

/** Answers /api/children with Emma and every overview call with `overview`. */
function serve(overview: unknown = empty) {
  fetchMock.mockImplementation(async (url: string) =>
    url === "/api/children" ? json(200, [emma]) : json(200, overview),
  );
}
const overviewCalls = () => fetchMock.mock.calls.map((c) => c[0] as string).filter((u) => u.includes("/overview"));

function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  // Saturday 12 December 2026, 12:00 on the device (Europe/Oslo, see vitest.config.ts).
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 12, 12, 0));
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  cleanup();
  client.clear();
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("getOverview", () => {
  it("calls the overview route with the window as query parameters", async () => {
    fetchMock.mockResolvedValueOnce(json(200, empty));
    await getOverview("c1", "2026-12-06T23:00:00.000Z", "2026-12-13T23:00:00.000Z");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/children/c1/overview?from=2026-12-06T23%3A00%3A00.000Z&to=2026-12-13T23%3A00%3A00.000Z",
    );
  });
});

describe("useOverview", () => {
  it("fetches the 7-day window of the active child under ['overview', child_id, localDate]", async () => {
    const sleep = { id: "s1", started_at: "2026-12-12T08:30:00Z", ended_at: "2026-12-12T09:15:00Z", quality: "calm", duration_minutes: 45 };
    serve({ ...empty, sleeps: [sleep] });
    const { result } = renderHook(() => useOverview(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.localDate).toBe("2026-12-12");
    expect(result.current.week.days).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(overviewCalls()).toEqual([
      "/api/children/c1/overview?from=2026-12-05T23%3A00%3A00.000Z&to=2026-12-12T23%3A00%3A00.000Z",
    ]);
    expect(client.getQueryData(overviewKey("c1", "2026-12-12"))).toEqual({ ...empty, sleeps: [sleep] });
    expect(result.current.data?.sleeps[0].duration_minutes).toBe(45);
  });

  it("does not fetch before the active child is known", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(() => useOverview(), { wrapper: Wrapper });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/children");
    expect(result.current.fetchStatus).toBe("idle");
    expect(overviewCalls()).toEqual([]);
  });

  it("two consumers on one screen share one request", async () => {
    serve();
    function Consumer({ name }: { name: string }) {
      const { data } = useOverview();
      return <p>{data ? `${name} klar` : `${name} laster`}</p>;
    }
    render(
      <Wrapper>
        <Consumer name="Søvn" />
        <Consumer name="Oversikt" />
      </Wrapper>,
    );
    expect(await screen.findByText("Søvn klar")).toBeTruthy();
    expect(await screen.findByText("Oversikt klar")).toBeTruthy();
    expect(overviewCalls()).toHaveLength(1);
  });

  it("a consumer mounting shortly after reuses the cached answer", async () => {
    serve();
    const first = renderHook(() => useOverview(), { wrapper: Wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    const second = renderHook(() => useOverview(), { wrapper: Wrapper });
    expect(second.result.current.isSuccess).toBe(true);
    await act(async () => {});
    expect(overviewCalls()).toHaveLength(1);
  });

  it("refetches when the window regains focus", async () => {
    serve();
    const { result } = renderHook(() => useOverview(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(overviewCalls()).toHaveLength(1);

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
  });

  it("switches to the new day's window after local midnight", async () => {
    serve();
    const { result } = renderHook(() => useOverview(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    vi.setSystemTime(new Date(2026, 11, 13, 0, 0, 30));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(result.current.localDate).toBe("2026-12-13"));
    await waitFor(() => expect(overviewCalls()).toContain(
      "/api/children/c1/overview?from=2026-12-06T23%3A00%3A00.000Z&to=2026-12-13T23%3A00%3A00.000Z",
    ));
    expect(client.getQueryData(overviewKey("c1", "2026-12-13"))).toEqual(empty);
    // The old day's cache stays until garbage-collected.
    expect(client.getQueryData(overviewKey("c1", "2026-12-12"))).toEqual(empty);
  });
});

describe("useLocalDate", () => {
  it("switches at local midnight by timer", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(new Date(2026, 11, 12, 23, 59, 30));
    const { result } = renderHook(() => useLocalDate());
    expect(result.current).toBe("2026-12-12");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(29_000);
    });
    expect(result.current).toBe("2026-12-12");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(result.current).toBe("2026-12-13");

    // And again the next night (the timer is re-armed).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(24 * 3_600_000);
    });
    expect(result.current).toBe("2026-12-14");
  });

  it("re-checks the day when the page becomes visible (timers stall while a phone sleeps)", () => {
    const { result } = renderHook(() => useLocalDate());
    expect(result.current).toBe("2026-12-12");
    vi.setSystemTime(new Date(2026, 11, 14, 7, 0));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toBe("2026-12-14");
  });
});

describe("invalidateAfterWrite", () => {
  it("invalidates the overview and the written slice of that child only", async () => {
    const keys = [
      ["overview", "c1", "2026-12-12"],
      ["overview", "c1", "2026-12-11"],
      ["sleep", "c1"],
      ["overview", "c2", "2026-12-12"],
      ["sleep", "c2"],
      ["meals", "c1"],
      ["children"],
    ];
    for (const key of keys) client.setQueryData(key, {});
    await invalidateAfterWrite(client, "sleep", "c1");
    const stale = keys.filter((key) => client.getQueryState(key)?.isInvalidated).map((k) => k.join("/"));
    expect(stale).toEqual(["overview/c1/2026-12-12", "overview/c1/2026-12-11", "sleep/c1"]);
  });
});

describe("totalMinutes", () => {
  it("sums the server's duration_minutes; open entries count 0", () => {
    expect(totalMinutes([])).toBe(0);
    expect(totalMinutes([{ duration_minutes: 45 }, { duration_minutes: 275 }, { duration_minutes: null }])).toBe(320);
  });
});
