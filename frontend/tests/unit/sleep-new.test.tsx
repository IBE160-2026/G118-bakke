// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ search: new URLSearchParams(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/sovn/ny",
  useRouter: () => ({ replace: nav.replace, back: vi.fn() }),
  useSearchParams: () => nav.search,
}));

import NewSleepPage from "@/app/(app)/sovn/ny/page";
import type { Overview } from "@/modules/overview/api";
import { overviewKey } from "@/modules/overview/hooks";
import { clashingFields } from "@/modules/sleep/new-sleep";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string, extra: Record<string, unknown> = {}) =>
  json(status, { error: { code, message: code, ...extra } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const empty: Overview = { open_sleep: null, last_sleep_ended_at: null, last_meal_started_at: null, last_diaper_changed_at: null, diapers: [], sleeps: [], meals: [] };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Call = { url: string; method: string; body?: Record<string, unknown> };
let calls: Call[];
let post: (call: Call) => Response | Promise<Response>;
let client: QueryClient;

const local = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m);
const at = (d: number, h: number, m: number) => local(d, h, m).toISOString();
const posts = () => calls.filter((c) => c.method === "POST");
const stored = (body: Record<string, unknown>) =>
  json(201, { id: body.id, started_at: body.started_at, ended_at: body.ended_at, quality: body.quality, duration_minutes: 1 });
const conflictOf = (startedAt: string, endedAt: string | null) => ({
  details: { conflict: { id: "other", started_at: startedAt, ended_at: endedAt } },
});

async function renderPage() {
  render(
    <QueryClientProvider client={client}>
      <NewSleepPage />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Lagre søvn" });
}

const startField = () => screen.getByLabelText("Sovnet") as HTMLInputElement;
const endField = () => screen.getByLabelText("Våknet") as HTMLInputElement;
const help = (input: HTMLInputElement) => {
  const id = input.getAttribute("aria-describedby");
  return id ? document.getElementById(id)?.textContent : undefined;
};
const primary = () => screen.getByRole("button", { name: /Lagre søvn|Prøv igjen/ }) as HTMLButtonElement;
const subline = () => screen.getByRole("heading", { name: "Legg inn søvn" }).nextElementSibling?.textContent;

function fill(start: string, end: string) {
  fireEvent.change(startField(), { target: { value: start } });
  fireEvent.change(endField(), { target: { value: end } });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(12, 7, 10));
  nav.search = new URLSearchParams();
  nav.replace = vi.fn();
  calls = [];
  post = ({ body }) => stored(body!);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = {
        url,
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      };
      calls.push(call);
      if (url === "/api/children") return json(200, [emma]);
      if (url.startsWith("/api/children/c1/overview")) return json(200, empty);
      if (url === "/api/children/c1/sleeps" && call.method === "POST") return post(call);
      return apiError(404, "not_found");
    }),
  );
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  cleanup();
  client.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Legg inn søvn (screen 06)", () => {
  it("has the back header, both fields side by side, the chips and one primary", async () => {
    await renderPage();
    expect(subline()).toBe("Lørdag 12. desember");
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe("/sovn");
    expect(startField().inputMode).toBe("numeric"); // 24-hour text field, never AM/PM
    expect(endField().inputMode).toBe("numeric");
    expect(startField().closest(".grid")).toBe(endField().closest(".grid"));
    expect(screen.getByRole("radio", { name: "Ikke vurdert" })).toHaveProperty("checked", true);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(primary().className).toContain("min-h-11");
  });

  it("saves 22:40 / 03:15 across midnight with a client id and returns to the Søvn tab", async () => {
    client.setQueryData(overviewKey("c1", "2026-12-12"), empty);
    await renderPage();
    fill("22:40", "03:15");
    fireEvent.click(screen.getByRole("radio", { name: "Rolig" }));
    fireEvent.click(primary());

    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sovn"));
    const [call] = posts();
    expect(call.url).toBe("/api/children/c1/sleeps");
    expect(call.body).toEqual({ id: expect.stringMatching(UUID_V4), started_at: at(11, 22, 40), ended_at: at(12, 3, 15), quality: "calm" });
    // The cached overview shows it at once (the refetch follows).
    const cached = client.getQueryData<Overview>(overviewKey("c1", "2026-12-12"))!;
    expect(cached.sleeps.map((s) => s.id)).toEqual([call.body!.id]);
    expect(cached.last_sleep_ended_at).toBe(at(12, 3, 15));
  });

  it("puts the sleep in order into the cached weeks that hold its start, once", async () => {
    const later = { id: "s9", started_at: at(12, 1, 0), ended_at: at(12, 2, 0), quality: "calm" as const, duration_minutes: 60 };
    client.setQueryData(overviewKey("c1", "2026-12-12"), { ...empty, sleeps: [later], last_sleep_ended_at: later.ended_at });
    client.setQueryData(overviewKey("c1", "2026-12-01"), empty);
    // The overview refetch answers later than the checks below.
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const url = String(input);
      const call: Call = { url, method: init?.method ?? "GET", body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      calls.push(call);
      if (url === "/api/children") return json(200, [emma]);
      if (url.startsWith("/api/children/c1/overview")) return gate.then(() => json(200, empty));
      if (call.method === "POST") return stored(call.body!);
      return apiError(404, "not_found");
    });
    await renderPage();
    fill("22:40", "03:15");
    fireEvent.click(primary());
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sovn"));
    const id = posts()[0].body!.id;

    const week = client.getQueryData<Overview>(overviewKey("c1", "2026-12-12"))!;
    expect(week.sleeps.map((s) => s.id)).toEqual([id, "s9"]);
    expect(week.last_sleep_ended_at).toBe(at(12, 3, 15));
    // Another week: no entry, but the last wake-up moves on.
    const old = client.getQueryData<Overview>(overviewKey("c1", "2026-12-01"))!;
    expect(old.sleeps).toEqual([]);
    expect(old.last_sleep_ended_at).toBe(at(12, 3, 15));
    release();
  });

  it("puts a Våknet later than now on yesterday", async () => {
    await renderPage();
    fill("06:00", "07:30");
    fireEvent.click(primary());
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].body).toMatchObject({ started_at: at(11, 6, 0), ended_at: at(11, 7, 30), quality: "not_rated" });
  });

  it("pins Sovnet to ?dato= and shows that day in the subline", async () => {
    nav.search = new URLSearchParams("dato=2026-12-10");
    await renderPage();
    expect(subline()).toBe("Torsdag 10. desember");
    fill("22:40", "03:15");
    fireEvent.click(primary());
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].body).toMatchObject({ started_at: at(10, 22, 40), ended_at: at(11, 3, 15) });
  });

  it.each(["2026-13-40", "2026-12-13", "i går"])("ignores ?dato=%s", async (dato) => {
    nav.search = new URLSearchParams({ dato });
    await renderPage();
    expect(subline()).toBe("Lørdag 12. desember");
    fill("22:40", "03:15");
    fireEvent.click(primary());
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].body).toMatchObject({ started_at: at(11, 22, 40), ended_at: at(12, 3, 15) });
  });

  it("asks for missing times and rejects equal ones without a request", async () => {
    await renderPage();
    fireEvent.click(primary());
    expect(help(startField())).toBe("Skriv inn når Emma sovnet.");
    expect(help(endField())).toBe("Skriv inn når Emma våknet.");
    // Focus goes to the first invalid field, so its error is read.
    expect(document.activeElement).toBe(startField());
    expect(startField().getAttribute("aria-invalid")).toBe("true");

    fill("09:00", "09:00");
    fireEvent.click(primary());
    expect(help(endField())).toBe("Våknet må være etter sovnet.");
    expect(endField().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(endField());
    expect(posts()).toHaveLength(0);
  });

  it("on an overlap names the other sleep, marks Våknet and waits for a time change", async () => {
    post = () => apiError(409, "sleep_overlap", conflictOf(at(12, 9, 30), at(12, 10, 15)));
    vi.setSystemTime(local(12, 15, 40));
    await renderPage();
    fill("09:00", "09:50");
    fireEvent.click(primary());

    await screen.findByText("Overlapper med en annen søvn");
    screen.getByText("Emma sov 09:30–10:15. Endre tidene, eller slett den andre søvnen først.");
    expect(help(endField())).toBe("Må være 09:30 eller tidligere");
    expect(document.activeElement).toBe(endField());
    expect(screen.getByRole("alert").textContent).toContain("Overlapper med en annen søvn");
    expect(primary().disabled).toBe(true);
    screen.getByText("Lagres når tidene ikke overlapper.");
    // Disabled means no second request, even from a submit.
    fireEvent.submit(primary().closest("form")!);
    expect(posts()).toHaveLength(1);

    // Quality is not a time: still blocked.
    fireEvent.click(screen.getByRole("radio", { name: "Urolig" }));
    expect(primary().disabled).toBe(true);

    fireEvent.change(endField(), { target: { value: "09:30" } });
    expect(primary().disabled).toBe(false);
    expect(help(endField())).toBeUndefined();
    expect(screen.queryByText("Lagres når tidene ikke overlapper.")).toBeNull();
    // The banner keeps saying which sleep is in the way until the next save.
    screen.getByText("Overlapper med en annen søvn");

    post = ({ body }) => stored(body!);
    fireEvent.click(primary());
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sovn"));
    const [first, second] = posts();
    expect(second.body!.id).not.toBe(first.body!.id);
    expect(second.body).toMatchObject({ ended_at: at(12, 9, 30), quality: "restless" });
  });

  it("marks Sovnet when the new sleep starts inside the other one", async () => {
    post = () => apiError(409, "sleep_overlap", conflictOf(at(12, 9, 30), at(12, 10, 15)));
    vi.setSystemTime(local(12, 15, 40));
    await renderPage();
    fill("10:00", "11:00");
    fireEvent.click(primary());
    await screen.findByText("Overlapper med en annen søvn");
    expect(help(startField())).toBe("Må være 10:15 eller senere");
    expect(help(endField())).toBeUndefined();
    expect(document.activeElement).toBe(startField());
  });

  it("marks only Våknet when the new sleep starts before a running one", async () => {
    post = () => apiError(409, "sleep_overlap", conflictOf(at(12, 13, 5), null));
    vi.setSystemTime(local(12, 15, 40));
    await renderPage();
    fill("12:30", "13:30");
    fireEvent.click(primary());
    await screen.findByText("Overlapper med en annen søvn");
    expect(help(endField())).toBe("Må være 13:05 eller tidligere");
    expect(help(startField())).toBeUndefined();
  });

  it("uses the pågår wording for a running sleep and marks both times when the new one starts inside it", async () => {
    post = () => apiError(409, "sleep_overlap", conflictOf(at(12, 13, 5), null));
    vi.setSystemTime(local(12, 15, 40));
    await renderPage();
    fill("14:00", "15:00");
    fireEvent.click(primary());
    await screen.findByText("Emma sover fortsatt – søvnen pågår siden kl. 13:05. Avslutt den eller slett den først.");
    expect(help(endField())).toBe("Må være 13:05 eller tidligere");
    expect(help(startField())).toBe("Må være 13:05 eller tidligere");
    // Both marked: the first one in the form takes focus.
    expect(document.activeElement).toBe(startField());
    expect(primary().disabled).toBe(true);
  });

  it("without details uses the generic line, marks no field and still waits for a time change", async () => {
    post = () => apiError(409, "sleep_overlap");
    await renderPage();
    fill("22:40", "03:15");
    const before = document.activeElement;
    fireEvent.click(primary());
    await screen.findByText("Endre tidene, eller slett den andre søvnen først.");
    expect(help(startField())).toBeUndefined();
    expect(help(endField())).toBeUndefined();
    // No field to go to: the alert banner speaks, and focus is not moved.
    expect(document.activeElement).toBe(before);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(primary().disabled).toBe(true);
  });

  it("puts the server's 422s on the fields", async () => {
    post = () => apiError(422, "sleep_end_before_start", { fields: { ended_at: "Must be after started_at" } });
    await renderPage();
    fill("22:40", "03:15");
    fireEvent.click(primary());
    await waitFor(() => expect(help(endField())).toBe("Våknet må være etter sovnet."));
    await waitFor(() => expect(document.activeElement).toBe(endField()));

    post = () => apiError(422, "in_future", { fields: { started_at: "Is in the future" } });
    fireEvent.change(startField(), { target: { value: "22:41" } });
    fireEvent.click(primary());
    await waitFor(() => expect(help(startField())).toBe("Tidspunktet kan ikke være frem i tid."));
    await waitFor(() => expect(document.activeElement).toBe(startField()));
    expect(help(endField())).toBeUndefined();
    expect(primary().disabled).toBe(false);
  });

  it("shows other failures in a banner", async () => {
    post = () => apiError(404, "not_found");
    await renderPage();
    fill("22:40", "03:15");
    fireEvent.click(primary());
    await screen.findByText("Fant det ikke. Det kan være slettet.");
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("keeps the times after a network failure and resends the same id until an edit", async () => {
    post = () => Promise.reject(new TypeError("Failed to fetch"));
    await renderPage();
    fill("22:40", "03:15");
    fireEvent.click(primary());

    await screen.findByText("Fikk ikke lagret søvnen");
    screen.getByText("Tidene 22:40–03:15 er tatt vare på.");
    screen.getByText("Sjekk nettet og trykk Prøv igjen.");
    expect(primary().textContent).toBe("Prøv igjen");

    // Retry later: the identical body, although now has moved on.
    const firstAlert = screen.getByRole("alert");
    vi.setSystemTime(local(12, 7, 20));
    fireEvent.click(primary());
    await waitFor(() => expect(posts()).toHaveLength(2));
    await screen.findByRole("button", { name: "Prøv igjen" });
    expect(posts()[1].body).toEqual(posts()[0].body);
    // The same failure again is a new alert (remounted), so it is announced again.
    await waitFor(() => expect(screen.getByRole("alert")).not.toBe(firstAlert));
    expect(screen.getByRole("alert").textContent).toContain("Fikk ikke lagret søvnen");

    // Any edit (here the quality) drops the id; the next save is a new entry.
    fireEvent.click(screen.getByRole("radio", { name: "Rolig" }));
    expect(screen.queryByText("Fikk ikke lagret søvnen")).toBeNull();
    post = ({ body }) => stored(body!);
    fireEvent.click(primary());
    await waitFor(() => expect(posts()).toHaveLength(3));
    expect(posts()[2].body!.id).not.toBe(posts()[0].body!.id);
    expect(posts()[2].body).toMatchObject({ started_at: at(11, 22, 40), ended_at: at(12, 3, 15), quality: "calm" });
  });

  it("sends one request for a double tap", async () => {
    let answer: (r: Response) => void = () => {};
    post = () => new Promise<Response>((resolve) => (answer = resolve));
    await renderPage();
    fill("22:40", "03:15");
    fireEvent.click(primary());
    fireEvent.click(primary());
    await waitFor(() => expect(primary().disabled).toBe(true));
    expect(posts()).toHaveLength(1);
    answer(stored(posts()[0].body!));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledTimes(1));
  });
});

describe("clashingFields", () => {
  it("marks nothing without a conflict", () => {
    expect(clashingFields(at(12, 9, 0), null)).toEqual({});
    expect(clashingFields(at(12, 9, 0), undefined)).toEqual({});
  });

  it("touching the other sleep's start counts as starting inside it", () => {
    const conflict = { id: "x", started_at: at(12, 9, 30), ended_at: at(12, 10, 15) };
    expect(clashingFields(at(12, 9, 30), conflict)).toEqual({ start: "Må være 10:15 eller senere" });
  });
});
