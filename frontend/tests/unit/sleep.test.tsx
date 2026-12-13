// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/sovn", useRouter: () => ({ replace: vi.fn(), back: vi.fn() }) }));

import SleepPage from "@/app/(app)/sovn/page";
import { newClientId } from "@/lib/client-id";
import { SLEEP_NEW_PATH } from "@/lib/routes";
import { overviewKey } from "@/modules/overview/hooks";
import { awakeSubline } from "@/modules/sleep/components/SleepScreen";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string, details?: unknown) =>
  json(status, { error: { code, message: code, ...(details ? { details } : {}) } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const empty = { open_sleep: null, last_sleep_ended_at: null, last_meal_started_at: null, sleeps: [], meals: [] };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Call = { url: string; method: string; body?: Record<string, unknown> };
type Handler = (call: Call) => Response | Promise<Response>;

/**
 * A tiny fake server: the children list, the overview (`server.state` unless replaced), POST
 * on sleeps, and PATCH/DELETE on any sleep id (the id is the last part of `call.url`).
 */
let server: { state: Record<string, unknown>; overview: Handler; post: Handler; patch: Handler; del: Handler };
let calls: Call[];
let client: QueryClient;

const local = (d: number, h: number, m: number, s = 0) => new Date(2026, 11, d, h, m, s);
const at = (d: number, h: number, m: number, s = 0) => local(d, h, m, s).toISOString();
const openSleep = (startedAt: string, quality = "not_rated") => ({
  id: "s1",
  started_at: startedAt,
  ended_at: null,
  quality,
  duration_minutes: null,
});
const writes = (method: string) => calls.filter((c) => c.method === method);
const overviewCalls = () => calls.filter((c) => c.url.includes("/overview"));
const never = () => new Promise<Response>(() => {});

function setNow(date: Date) {
  vi.setSystemTime(date);
  // useNow re-reads the clock on focus (and on its timer).
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

async function renderSleep() {
  render(
    <QueryClientProvider client={client}>
      <SleepPage />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Søvn" });
}

const startButton = () => screen.findByRole("button", { name: "Start søvn" });
const saveButton = () => screen.findByRole("button", { name: "Lagre oppvåkning" });
const wakeField = () => screen.getByLabelText("Våknet kl.") as HTMLInputElement;
const subline = () => screen.getByRole("heading", { name: "Søvn" }).nextElementSibling?.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(12, 15, 40));
  calls = [];
  server = {
    state: empty,
    overview: () => json(200, server.state),
    post: () => apiError(500, "internal_error"),
    patch: () => apiError(500, "internal_error"),
    del: () => apiError(500, "internal_error"),
  };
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
      if (url.startsWith("/api/children/c1/overview")) return server.overview(call);
      if (url === "/api/children/c1/sleeps" && call.method === "POST") return server.post(call);
      if (/^\/api\/children\/c1\/sleeps\/[^/]+$/.test(url)) {
        if (call.method === "PATCH") return server.patch(call);
        if (call.method === "DELETE") return server.del(call);
      }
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

describe("awake (screen 19)", () => {
  it("says how long the child has been awake, with Start søvn and the after-the-fact link", async () => {
    server.overview = () => json(200, { ...empty, last_sleep_ended_at: at(12, 14, 30) });
    await renderSleep();
    await screen.findByText("Emma har vært våken i 1 t 10 min");
    expect(await startButton()).toBeTruthy();
    const link = screen.getByRole("link", { name: "Legg inn søvn i ettertid" });
    expect(link.getAttribute("href")).toBe(SLEEP_NEW_PATH);
    expect(SLEEP_NEW_PATH).toBe("/sovn/ny");
    // One navy primary; every control is a 44 px target at least.
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(link.className).toContain("min-h-11");
    expect(screen.getByRole("button").className).toContain("min-h-11");
  });

  it("shows the date when there is no sleep yet, or the last one ended 24 h or more ago", async () => {
    await renderSleep();
    await startButton();
    expect(subline()).toBe("Lørdag 12. desember");

    expect(awakeSubline("Emma", at(11, 15, 41), local(12, 15, 40))).toBe("Emma har vært våken i 23 t 59 min");
    expect(awakeSubline("Emma", at(11, 15, 40), local(12, 15, 40))).toBe("Lørdag 12. desember");
    expect(awakeSubline("Emma", null, local(12, 15, 40))).toBe("Lørdag 12. desember");
  });

  it("starts a sleep at now with one tap and shows it running before the refetch answers", async () => {
    await renderSleep();
    await startButton();
    const tap = local(12, 15, 40, 12);
    vi.setSystemTime(tap);
    server.post = ({ body }) => json(201, openSleep(body!.started_at as string));
    server.overview = never;
    fireEvent.click(await startButton());

    await screen.findByText("Sover nå");
    const [post] = writes("POST");
    expect(post.url).toBe("/api/children/c1/sleeps");
    expect(Object.keys(post.body!).sort()).toEqual(["id", "started_at"]);
    expect(post.body!.id).toMatch(UUID_V4);
    expect(post.body!.started_at).toBe(tap.toISOString());
    expect(screen.getByText("Startet kl. 15:40")).toBeTruthy();
    expect(subline()).toBe("Lørdag 12. desember");
    // The overview and sleep queries are refetched after the write.
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    expect(client.getQueryData<{ open_sleep: { id: string } }>(overviewKey("c1", "2026-12-12"))?.open_sleep.id).toBe("s1");
  });

  it("keeps the start time on a network failure and retries with the same id and started_at", async () => {
    await renderSleep();
    server.post = () => {
      throw new TypeError("Failed to fetch");
    };
    fireEvent.click(await startButton());

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke startet søvnen");
    expect(banner.textContent).toContain("Starttid kl. 15:40 er tatt vare på.");
    expect(banner.textContent).toContain("Sjekk nettet og trykk Prøv igjen.");

    // A retry that fails again is a new alert (remounted), so it is announced again.
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(writes("POST")).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole("alert")).not.toBe(banner));
    expect(screen.getByRole("alert").textContent).toContain("Fikk ikke startet søvnen");

    setNow(local(12, 15, 43));
    server.post = ({ body }) => {
      server.state = { ...empty, open_sleep: openSleep(body!.started_at as string) };
      return json(200, server.state.open_sleep);
    };
    fireEvent.click(await screen.findByRole("button", { name: "Prøv igjen" }));
    await screen.findByText("Sover nå");
    const [first, again, retry] = writes("POST");
    expect(again.body).toEqual(first.body);
    expect(retry.body).toEqual(first.body);
    expect(screen.getByText("Startet kl. 15:40")).toBeTruthy();
  });

  it("shows another start failure, drops the id and refetches", async () => {
    await renderSleep();
    server.post = () =>
      apiError(409, "sleep_overlap", { conflict: { id: "s9", started_at: at(12, 15, 30), ended_at: null } });
    fireEvent.click(await startButton());

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toBe("Overlapper med søvnen som pågår, startet kl. 15:30. Avslutt den eller slett den først.");
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    expect(screen.getByRole("button", { name: "Start søvn" })).toBeTruthy();

    // The next start clears the message.
    server.post = ({ body }) => {
      server.state = { ...empty, open_sleep: openSleep(body!.started_at as string) };
      return json(201, server.state.open_sleep);
    };
    fireEvent.click(screen.getByRole("button", { name: "Start søvn" }));
    await screen.findByText("Sover nå");
    expect(screen.queryByRole("alert")).toBeNull();
    const [first, second] = writes("POST");
    expect(second.body!.id).not.toBe(first.body!.id);
  });

  it("sends one start for a double tap", async () => {
    await renderSleep();
    server.post = never;
    const button = await startButton();
    fireEvent.click(button);
    fireEvent.click(button);
    await act(async () => {});
    fireEvent.click(button);
    await act(async () => {});
    expect(writes("POST")).toHaveLength(1);
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("sleeping (screen 05)", () => {
  it("shows the live card with a minute-floored running duration", async () => {
    vi.setSystemTime(local(12, 14, 30, 59));
    server.overview = () => json(200, { ...empty, open_sleep: openSleep(at(12, 13, 5)) });
    await renderSleep();

    const card = await screen.findByRole("region", { name: "Sover nå" });
    expect(screen.getByTestId("live-duration").textContent).toBe("1 t 25 min");
    expect(card.textContent).toContain("Startet kl. 13:05");
    expect(card.className).toEqual(expect.stringContaining("border-dashed"));
    expect(card.className).toEqual(expect.stringContaining("rounded-card-lg"));
    expect(card.className).toEqual(expect.stringContaining("bg-sleep-fill"));
    expect(screen.getByTestId("live-duration").className).toContain("text-display");
    expect(subline()).toBe("Lørdag 12. desember");

    // The wake-up field follows the clock, with the note; quality starts at the open sleep's.
    expect(wakeField().value).toBe("14:30");
    expect(screen.getByText("Satt til nå. Trykk for å endre.")).toBeTruthy();
    expect((screen.getByRole("radio", { name: "Ikke vurdert" }) as HTMLInputElement).checked).toBe(true);

    setNow(local(12, 14, 31));
    expect(screen.getByTestId("live-duration").textContent).toBe("1 t 26 min");
    expect(wakeField().value).toBe("14:31");
  });

  it("saves the exact instant of the tap when the field is untouched, without an unchanged quality", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5), "restless") };
    await renderSleep();
    expect(((await screen.findByRole("radio", { name: "Urolig" })) as HTMLInputElement).checked).toBe(true);

    const tap = local(12, 14, 31, 17);
    vi.setSystemTime(tap);
    server.patch = ({ body }) => json(200, { ...openSleep(at(12, 13, 5), "restless"), ended_at: body!.ended_at, duration_minutes: 86 });
    server.overview = never;
    fireEvent.click(await saveButton());

    await startButton();
    expect(writes("PATCH")[0].body).toEqual({ ended_at: tap.toISOString() });
    expect(subline()).toBe("Emma har vært våken i 0 min");
    const cached = client.getQueryData<typeof empty>(overviewKey("c1", "2026-12-12"));
    expect(cached?.open_sleep).toBeNull();
    expect(cached?.last_sleep_ended_at).toBe(tap.toISOString());
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
  });

  it("records a wake-up the next morning across midnight; a quality tap is its own PATCH", async () => {
    vi.setSystemTime(new Date(2026, 11, 13, 7, 10));
    let quality = "not_rated";
    server.state = { ...empty, open_sleep: openSleep(at(12, 22, 40)) };
    server.patch = ({ body }) => {
      if (body!.quality) {
        quality = body!.quality as string;
        server.state = { ...empty, open_sleep: openSleep(at(12, 22, 40), quality) };
        return json(200, openSleep(at(12, 22, 40), quality));
      }
      server.state = { ...empty, last_sleep_ended_at: body!.ended_at };
      return json(200, { ...openSleep(at(12, 22, 40), quality), ...body, duration_minutes: 275 });
    };
    await renderSleep();

    fireEvent.change(await screen.findByLabelText("Våknet kl."), { target: { value: "03:15" } });
    expect(screen.queryByText("Satt til nå. Trykk for å endre.")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Rolig" }));
    await waitFor(() => expect(writes("PATCH")).toHaveLength(1));
    expect(writes("PATCH")[0]).toMatchObject({ url: "/api/children/c1/sleeps/s1", body: { quality: "calm" } });
    fireEvent.click(await saveButton());

    await startButton();
    expect(writes("PATCH")[1].body).toEqual({ ended_at: new Date(2026, 11, 13, 3, 15).toISOString() });
    expect(writes("PATCH")[1].body!.ended_at).toBe("2026-12-13T02:15:00.000Z");
  });

  it("resolves a time later than now to yesterday and shows the server's 422 on the field", async () => {
    vi.setSystemTime(new Date(2026, 11, 13, 7, 10));
    server.overview = () => json(200, { ...empty, open_sleep: openSleep(at(12, 22, 40)) });
    server.patch = () => apiError(422, "sleep_end_before_start");
    await renderSleep();

    fireEvent.change(await screen.findByLabelText("Våknet kl."), { target: { value: "07:30" } });
    fireEvent.click(await saveButton());

    await screen.findByText("Våknet må være etter sovnet.");
    expect(writes("PATCH")[0].body).toEqual({ ended_at: "2026-12-12T06:30:00.000Z" });
    expect(wakeField().getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    // Focus goes to the field, so its error (aria-describedby) is read.
    await waitFor(() => expect(document.activeElement).toBe(wakeField()));

    // Editing the field clears the error.
    fireEvent.change(wakeField(), { target: { value: "06:45" } });
    expect(screen.queryByText("Våknet må være etter sovnet.")).toBeNull();
  });

  it("shows in_future on the field too", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.overview = () => json(200, { ...empty, open_sleep: openSleep(at(12, 13, 5)) });
    server.patch = () => apiError(422, "in_future");
    await renderSleep();
    fireEvent.click(await saveButton());
    await screen.findByText("Tidspunktet kan ikke være frem i tid.");
  });

  it("asks for a time when the field is empty, without a request", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.overview = () => json(200, { ...empty, open_sleep: openSleep(at(12, 13, 5)) });
    await renderSleep();

    fireEvent.change(await screen.findByLabelText("Våknet kl."), { target: { value: "" } });
    fireEvent.click(await saveButton());
    await screen.findByText("Skriv inn når Emma våknet.");
    expect(document.activeElement).toBe(wakeField());
    expect(document.getElementById(wakeField().getAttribute("aria-describedby")!)?.textContent).toBe("Skriv inn når Emma våknet.");
    expect(writes("PATCH")).toHaveLength(0);
  });

  it("freezes the field on a network failure and resends the identical body until an edit", async () => {
    vi.setSystemTime(local(12, 14, 30, 5));
    server.overview = () => json(200, { ...empty, open_sleep: openSleep(at(12, 13, 5)) });
    server.patch = () => {
      throw new TypeError("Failed to fetch");
    };
    await renderSleep();
    fireEvent.click(await saveButton());

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke lagret oppvåkningen");
    expect(banner.textContent).toContain("Våknet kl. 14:30 er tatt vare på.");
    expect(banner.textContent).toContain("Sjekk nettet og trykk Prøv igjen.");

    // The clock moves on; the field stays at the sent time.
    setNow(local(12, 14, 33));
    expect(wakeField().value).toBe("14:30");
    expect(screen.queryByText("Satt til nå. Trykk for å endre.")).toBeNull();

    // A 5xx keeps the retry too, and the failure is a new alert, so it is announced again.
    server.patch = () => apiError(503, "internal_error");
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(writes("PATCH")).toHaveLength(2));
    await screen.findByRole("button", { name: "Prøv igjen" });
    await waitFor(() => expect(screen.getByRole("alert")).not.toBe(banner));
    const [first, second] = writes("PATCH");
    expect(second.body).toEqual(first.body);
    expect(first.body).toEqual({ ended_at: local(12, 14, 30, 5).toISOString() });

    // A quality tap is its own PATCH and keeps the retry.
    await waitFor(() => expect((screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement).disabled).toBe(false));
    server.patch = ({ body }) => json(200, openSleep(at(12, 13, 5), body!.quality as string));
    fireEvent.click(screen.getByRole("radio", { name: "Urolig" }));
    await waitFor(() => expect(writes("PATCH")).toHaveLength(3));
    expect(writes("PATCH")[2].body).toEqual({ quality: "restless" });
    expect(screen.getByRole("button", { name: "Prøv igjen" })).toBeTruthy();
    expect(wakeField().value).toBe("14:30");

    // Editing the time ends the retry; the next save sends the edited time only.
    fireEvent.change(wakeField(), { target: { value: "14:29" } });
    server.patch = () => never();
    fireEvent.click(await saveButton());
    await waitFor(() => expect(writes("PATCH")).toHaveLength(4));
    expect(writes("PATCH")[3].body).toEqual({ ended_at: local(12, 14, 29).toISOString() });
  });

  it("sends one wake-up for a double tap", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5)) };
    server.patch = never;
    await renderSleep();
    const button = await saveButton();
    fireEvent.click(button);
    fireEvent.click(button);
    await act(async () => {});
    fireEvent.click(button);
    await act(async () => {});
    expect(writes("PATCH")).toHaveLength(1);
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("stops following the clock once the parent taps into the field", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5)) };
    await renderSleep();
    await saveButton();
    fireEvent.focus(wakeField());
    setNow(local(12, 14, 31));
    expect(wakeField().value).toBe("14:30");
    expect(screen.queryByText("Satt til nå. Trykk for å endre.")).toBeNull();
    expect(screen.getByTestId("live-duration").textContent).toBe("1 t 26 min");
  });

  it("never sends the quality with the wake-up, and shows one changed on another device", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5)) };
    server.patch = never;
    await renderSleep();
    await saveButton();
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5), "calm") };
    await act(() => client.invalidateQueries());
    await waitFor(() => expect((screen.getByRole("radio", { name: "Rolig" }) as HTMLInputElement).checked).toBe(true));
    fireEvent.click(await saveButton());
    await waitFor(() => expect(writes("PATCH")).toHaveLength(1));
    expect(writes("PATCH")[0].body).toEqual({ ended_at: local(12, 14, 30).toISOString() });
  });

  it("ticks the live duration on its own timer, without focus or visibility events", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    vi.setSystemTime(local(12, 14, 30));
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5)) };
    render(
      <QueryClientProvider client={client}>
        <SleepPage />
      </QueryClientProvider>,
    );
    for (let i = 0; i < 10 && !screen.queryByTestId("live-duration"); i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
    }
    expect(screen.getByTestId("live-duration").textContent).toBe("1 t 25 min");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByTestId("live-duration").textContent).toBe("1 t 26 min");
  });

  it("shows an overlap in a banner", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.overview = () => json(200, { ...empty, open_sleep: openSleep(at(12, 13, 5)) });
    server.patch = () =>
      apiError(409, "sleep_overlap", { conflict: { id: "s2", started_at: at(12, 13, 30), ended_at: at(12, 14, 0) } });
    await renderSleep();
    fireEvent.click(await saveButton());
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toBe("Overlapper med søvnen 13:30–14:00. Endre tidene, eller slett den andre søvnen først.");
  });

  it.each([
    [409, "sleep_already_completed", "Denne søvnen er allerede avsluttet."],
    [404, "not_found", "Fant det ikke. Det kan være slettet."],
  ])("a sleep finished on another device (%i %s) shows a banner and refetches", async (status, code, text) => {
    vi.setSystemTime(local(12, 14, 30));
    let overview: unknown = { ...empty, open_sleep: openSleep(at(12, 13, 5)) };
    server.overview = () => json(200, overview);
    server.patch = () => {
      overview = { ...empty, last_sleep_ended_at: at(12, 14, 0) };
      return apiError(status, code);
    };
    await renderSleep();
    fireEvent.click(await saveButton());

    await startButton();
    expect(screen.getByRole("alert").textContent).toBe(text);
    expect(subline()).toBe("Emma har vært våken i 30 min");
    expect(overviewCalls()).toHaveLength(2);
  });
});

describe("today's sleeps (Story 2.4)", () => {
  const done = (id: string, startedAt: string, endedAt: string, minutes: number, quality = "not_rated") => ({
    id,
    started_at: startedAt,
    ended_at: endedAt,
    quality,
    duration_minutes: minutes,
  });
  const night = done("a0", at(11, 22, 40), at(12, 7, 10), 510, "restless");
  const morning = done("a1", at(12, 9, 30), at(12, 10, 15), 45, "calm");
  const nap = done("a2", at(12, 13, 5), at(12, 14, 30), 85);
  const awakeDay = { ...empty, last_sleep_ended_at: at(12, 14, 30), sleeps: [night, nap, morning] };

  const card = (range: string) => screen.getByText(range).closest("li") as HTMLElement;
  const radio = (scope: HTMLElement, name: string) => within(scope).getByRole("radio", { name }) as HTMLInputElement;
  const trash = (clock: string) => screen.getByRole("button", { name: `Slett søvn kl. ${clock}` });
  const listHeading = (name: string) => screen.getByRole("heading", { level: 2, name });
  function deferred() {
    let resolve!: (response: Response) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<Response>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  it("lists today's completed sleeps in start order with the total, not yesterday's night", async () => {
    server.state = awakeDay;
    await renderSleep();
    await screen.findByText("09:30 – 10:15");

    const heading = listHeading("I dag");
    expect(heading.nextElementSibling?.textContent).toBe("2 t 10 min søvn");
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.textContent?.slice(0, 13))).toEqual(["09:30 – 10:15", "13:05 – 14:30"]);
    expect(screen.queryByText("22:40 – 07:10")).toBeNull();

    const first = card("09:30 – 10:15");
    expect(first.textContent).toContain("45 min");
    expect(first.className).toEqual(expect.stringContaining("rounded-card"));
    expect(first.className).toEqual(expect.stringContaining("bg-surface"));
    expect(radio(first, "Rolig").checked).toBe(true);
    const second = card("13:05 – 14:30");
    expect(second.textContent).toContain("1 t 25 min");
    expect(radio(second, "Ikke vurdert").checked).toBe(true);
    expect(radio(second, "Rolig").checked).toBe(false);

    // The chip question is for screen readers only; every control is a 44 px target.
    const group = screen.getByRole("radiogroup", { name: "Hvordan var søvnen 13:05 – 14:30?" });
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.className).toBe("sr-only");
    expect(trash("13:05").className).toContain("size-(--button-delete-on-role-size)");
    expect(trash("13:05").getAttribute("data-variant")).toBe("on-surface");
    expect(radio(second, "Urolig").closest("label")?.className).toContain("h-(--chip-choice-height)");
    expect(within(second).getByRole("radiogroup").className).toContain("max-w-[300px]");

    expect(screen.getByText("Søvnkvalitet kan endres når som helst.")).toBeTruthy();
    expect(screen.getByText("Tidspunkter rettes ved å slette og legge inn på nytt.")).toBeTruthy();
    expect(screen.queryByText("Ingen søvn logget i dag.")).toBeNull();
  });

  it("says no sleep was logged today, without a total, when the day is empty", async () => {
    server.state = { ...empty, sleeps: [night], last_sleep_ended_at: night.ended_at };
    await renderSleep();
    await screen.findByText("Ingen søvn logget i dag.");
    expect(listHeading("I dag").nextElementSibling).toBeNull();
    expect(screen.queryByText(/\d+ (min|t) søvn$/)).toBeNull();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText("Søvnkvalitet kan endres når som helst.")).toBeTruthy();
  });

  it("shows 'Tidligere i dag' without a total while sleeping, and leaves it out when empty", async () => {
    server.state = { ...empty, open_sleep: { ...openSleep(at(12, 15, 0)), id: "s1" }, sleeps: [morning] };
    await renderSleep();
    await screen.findByText("09:30 – 10:15");
    expect(listHeading("Tidligere i dag").nextElementSibling).toBeNull();
    expect(screen.queryByRole("heading", { name: "I dag" })).toBeNull();
    cleanup();
    client.clear();

    server.state = { ...empty, open_sleep: openSleep(at(12, 15, 0)) };
    await renderSleep();
    await saveButton();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByText("Ingen søvn logget i dag.")).toBeNull();
    expect(screen.getByText("Tidspunkter rettes ved å slette og legge inn på nytt.")).toBeTruthy();
  });

  it("saves a quality tap at once with only the quality, and refetches when it settles", async () => {
    server.state = awakeDay;
    const answer = deferred();
    server.patch = () => answer.promise;
    await renderSleep();
    await screen.findByText("09:30 – 10:15");

    fireEvent.click(radio(card("09:30 – 10:15"), "Urolig"));
    await waitFor(() => expect(radio(card("09:30 – 10:15"), "Urolig").checked).toBe(true));
    expect(writes("PATCH")).toEqual([{ url: "/api/children/c1/sleeps/a1", method: "PATCH", body: { quality: "restless" } }]);
    expect(overviewCalls()).toHaveLength(1);

    server.state = { ...awakeDay, sleeps: [night, nap, { ...morning, quality: "restless" }] };
    answer.resolve(json(200, { ...morning, quality: "restless" }));
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    expect(radio(card("09:30 – 10:15"), "Urolig").checked).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("puts the chip back with a banner on the card when the quality cannot be saved", async () => {
    server.state = awakeDay;
    server.patch = () => {
      throw new TypeError("Failed to fetch");
    };
    await renderSleep();
    await screen.findByText("09:30 – 10:15");

    fireEvent.click(radio(card("09:30 – 10:15"), "Urolig"));
    const banner = await within(card("09:30 – 10:15")).findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke lagret søvnkvaliteten");
    expect(banner.textContent).toContain("Kvaliteten står som før. Sjekk nettet og prøv igjen.");
    expect(radio(card("09:30 – 10:15"), "Rolig").checked).toBe(true);
    expect(within(card("13:05 – 14:30")).queryByRole("alert")).toBeNull();

    // The next action on that sleep clears the banner.
    server.patch = never;
    fireEvent.click(radio(card("09:30 – 10:15"), "Ikke vurdert"));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("shows another quality failure's message and refetches", async () => {
    server.state = awakeDay;
    server.patch = () => apiError(404, "not_found");
    await renderSleep();
    await screen.findByText("13:05 – 14:30");
    fireEvent.click(radio(card("13:05 – 14:30"), "Rolig"));
    const banner = await within(card("13:05 – 14:30")).findByRole("alert");
    expect(banner.textContent).toBe("Fant det ikke. Det kan være slettet.");
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
  });

  it("sends quality PATCHes one after another; an older failure does not undo a newer tap; refetch after the last", async () => {
    server.state = awakeDay;
    const first = deferred();
    const second = deferred();
    const answers = [first, second];
    server.patch = () => answers.shift()!.promise;
    await renderSleep();
    await screen.findByText("09:30 – 10:15");

    fireEvent.click(radio(card("09:30 – 10:15"), "Urolig"));
    await waitFor(() => expect(writes("PATCH")).toHaveLength(1));
    fireEvent.click(radio(card("09:30 – 10:15"), "Ikke vurdert"));
    // Shown at once, but sent only after the first PATCH settles.
    await waitFor(() => expect(radio(card("09:30 – 10:15"), "Ikke vurdert").checked).toBe(true));
    await act(async () => {});
    expect(writes("PATCH")).toHaveLength(1);

    first.reject(new TypeError("Failed to fetch"));
    await within(card("09:30 – 10:15")).findByRole("alert");
    await waitFor(() => expect(writes("PATCH")).toHaveLength(2));
    expect(writes("PATCH")[1].body).toEqual({ quality: "not_rated" });
    expect(radio(card("09:30 – 10:15"), "Ikke vurdert").checked).toBe(true);
    expect(overviewCalls()).toHaveLength(1);

    server.state = { ...awakeDay, sleeps: [night, nap, { ...morning, quality: "not_rated" }] };
    second.resolve(json(200, { ...morning, quality: "not_rated" }));
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    expect(radio(card("09:30 – 10:15"), "Ikke vurdert").checked).toBe(true);
  });

  it("saves the live sleep's quality at once; the failure banner follows the sleep into the list", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5)) };
    server.patch = () => {
      throw new TypeError("Failed to fetch");
    };
    await renderSleep();
    fireEvent.click(await screen.findByRole("radio", { name: "Rolig" }));
    await waitFor(() => expect(writes("PATCH")).toHaveLength(1));
    expect(writes("PATCH")[0]).toMatchObject({ url: "/api/children/c1/sleeps/s1", body: { quality: "calm" } });

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke lagret søvnkvaliteten");
    expect(banner.closest("form")).toBeTruthy();
    expect((screen.getByRole("radio", { name: "Ikke vurdert" }) as HTMLInputElement).checked).toBe(true);

    // Completed on another device: the banner now sits on its card.
    server.state = {
      ...empty,
      last_sleep_ended_at: at(12, 14, 20),
      sleeps: [done("s1", at(12, 13, 5), at(12, 14, 20), 75)],
    };
    await act(() => client.invalidateQueries());
    await startButton();
    expect(within(card("13:05 – 14:20")).getByRole("alert").textContent).toContain("Fikk ikke lagret søvnkvaliteten");
  });

  it("shows a quality failure at the top when the refetch removes its card, until the next start", async () => {
    server.state = awakeDay;
    server.patch = () => {
      server.state = { ...awakeDay, sleeps: [night, nap] };
      return apiError(404, "not_found");
    };
    await renderSleep();
    await screen.findByText("09:30 – 10:15");
    fireEvent.click(radio(card("09:30 – 10:15"), "Urolig"));

    await waitFor(() => expect(screen.queryByText("09:30 – 10:15")).toBeNull());
    const banner = screen.getByRole("alert");
    expect(banner.textContent).toBe("Fant det ikke. Det kan være slettet.");
    expect(banner.closest("li")).toBeNull();

    server.post = never;
    fireEvent.click(await startButton());
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("puts the completed sleep in the list at once, with the quality picked while it ran", async () => {
    vi.setSystemTime(local(12, 14, 30));
    server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5)), sleeps: [morning] };
    server.patch = ({ body }) => {
      server.state = { ...empty, open_sleep: openSleep(at(12, 13, 5), "calm"), sleeps: [morning] };
      return json(200, openSleep(at(12, 13, 5), body!.quality as string));
    };
    await renderSleep();
    fireEvent.click(radio((await saveButton()).closest("form") as HTMLElement, "Rolig"));
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));

    const tap = local(12, 14, 31, 10);
    vi.setSystemTime(tap);
    server.patch = ({ body }) =>
      json(200, { ...openSleep(at(12, 13, 5), "not_rated"), ended_at: body!.ended_at, duration_minutes: 86 });
    fireEvent.click(await saveButton());
    server.overview = never;

    const added = await waitFor(() => card("13:05 – 14:31"));
    expect(added.textContent).toContain("1 t 26 min");
    expect(radio(added, "Rolig").checked).toBe(true);
    expect(listHeading("I dag").nextElementSibling?.textContent).toBe("2 t 11 min søvn");
  });

  it("deletes a sleep after the inline confirmation and focuses the list heading", async () => {
    server.state = awakeDay;
    const answer = deferred();
    server.del = () => answer.promise;
    await renderSleep();
    await screen.findByText("09:30 – 10:15");

    fireEvent.click(trash("09:30"));
    const confirm = screen.getByRole("group", { name: "Slette søvn kl. 09:30?" });
    expect(confirm.textContent).toContain("Kan ikke angres.");
    expect(document.activeElement).toBe(within(confirm).getByRole("button", { name: "Avbryt" }));
    expect(screen.queryByText("09:30 – 10:15")).toBeNull();

    fireEvent.click(within(confirm).getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(writes("DELETE")).toHaveLength(1));
    expect(writes("DELETE")[0].url).toBe("/api/children/c1/sleeps/a1");
    expect(confirm.getAttribute("aria-busy")).toBe("true");
    expect((within(confirm).getByRole("button", { name: "Slett" }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(confirm).getByRole("button", { name: "Avbryt" }) as HTMLButtonElement).disabled).toBe(true);

    server.state = { ...awakeDay, sleeps: [night, nap] };
    answer.resolve(new Response(null, { status: 204 }));
    await waitFor(() => expect(screen.queryByRole("group")).toBeNull());
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(listHeading("I dag")));
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    expect(listHeading("I dag").nextElementSibling?.textContent).toBe("1 t 25 min søvn");
  });

  it("restores the card with no request and focuses its trash after Avbryt", async () => {
    server.state = awakeDay;
    await renderSleep();
    await screen.findByText("13:05 – 14:30");
    fireEvent.click(trash("13:05"));
    fireEvent.click(screen.getByRole("button", { name: "Avbryt" }));
    expect(card("13:05 – 14:30")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(trash("13:05")));
    expect(writes("DELETE")).toHaveLength(0);
  });

  it("restores the card with a banner and focuses its trash when the delete fails", async () => {
    server.state = awakeDay;
    server.del = () => {
      throw new TypeError("Failed to fetch");
    };
    await renderSleep();
    await screen.findByText("13:05 – 14:30");
    fireEvent.click(trash("13:05"));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));

    const banner = await within(await waitFor(() => card("13:05 – 14:30"))).findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke slettet søvnen");
    expect(banner.textContent).toContain("Søvnen er ikke slettet. Sjekk nettet og prøv igjen.");
    await waitFor(() => expect(document.activeElement).toBe(trash("13:05")));
    expect(overviewCalls()).toHaveLength(1);

    // The next action on that sleep clears the banner.
    fireEvent.click(trash("13:05"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows another delete failure's message and refetches", async () => {
    server.state = awakeDay;
    server.del = () => apiError(404, "not_found");
    await renderSleep();
    await screen.findByText("13:05 – 14:30");
    fireEvent.click(trash("13:05"));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    await waitFor(() =>
      expect(within(card("13:05 – 14:30")).getByRole("alert").textContent).toBe("Fant det ikke. Det kan være slettet."),
    );
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
  });

  it("focuses the screen heading when the last earlier sleep is deleted while sleeping", async () => {
    server.state = { ...empty, open_sleep: openSleep(at(12, 15, 0)), sleeps: [morning] };
    server.del = () => {
      server.state = { ...empty, open_sleep: openSleep(at(12, 15, 0)) };
      return new Response(null, { status: 204 });
    };
    await renderSleep();
    await screen.findByText("09:30 – 10:15");
    fireEvent.click(trash("09:30"));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(screen.queryByRole("heading", { level: 2 })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Søvn" })));
  });
});

describe("loading and load failure", () => {
  it("shows only the header while loading", async () => {
    server.overview = never;
    await renderSleep();
    await waitFor(() => expect(overviewCalls()).toHaveLength(1));
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(subline()).toBeUndefined();
  });

  it("shows an error banner with Prøv igjen when the overview cannot be read", async () => {
    server.overview = () => {
      throw new TypeError("Failed to fetch");
    };
    await renderSleep();
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke kontakt. Sjekk nettet og prøv igjen.");

    server.overview = () => json(200, empty);
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await startButton();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("newClientId", () => {
  it("is a v4 UUID, also without crypto.randomUUID (non-secure contexts)", () => {
    expect(newClientId()).toMatch(UUID_V4);
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true, writable: true });
    try {
      const ids = new Set(Array.from({ length: 50 }, () => newClientId()));
      expect(ids.size).toBe(50);
      for (const id of ids) expect(id).toMatch(UUID_V4);
    } finally {
      Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true, writable: true });
    }
  });
});
