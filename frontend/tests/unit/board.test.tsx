// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/oversikt", useRouter: () => ({ replace: vi.fn(), back: vi.fn() }) }));

import OverviewPage from "@/app/(app)/oversikt/page";
import type { Meal, Overview, Sleep } from "@/modules/overview/api";
import { TILE_LANDING_CLASS } from "@/modules/overview/components/DayTile";
import { overviewKey } from "@/modules/overview/hooks";
import { boardHeader, tileText, todayEntries, type BoardEntry } from "@/modules/overview/today";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string, details?: unknown) =>
  json(status, { error: { code, message: code, ...(details ? { details } : {}) } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const empty: Overview = { open_sleep: null, last_sleep_ended_at: null, last_meal_started_at: null, last_diaper_changed_at: null, diapers: [], sleeps: [], meals: [] };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const local = (d: number, h: number, m: number, s = 0) => new Date(2026, 11, d, h, m, s);
const at = (d: number, h: number, m: number) => local(d, h, m).toISOString();

const sleep = (id: string, start: string, end: string | null, minutes: number | null = null): Sleep => ({
  id,
  started_at: start,
  ended_at: end,
  quality: "calm",
  duration_minutes: minutes,
});
const meal = (id: string, start: string, rest: Partial<Meal> & Pick<Meal, "meal_type">): Meal => ({
  id,
  started_at: start,
  ended_at: null,
  duration_minutes: null,
  side: null,
  amount_ml: null,
  bottle_subtype: null,
  items: [],
  ...rest,
});
const item = (name: string) => ({ id: `i-${name}`, food_id: `f-${name}`, name, amount: null, unit: null, first_for_child: false });

/** Saturday 12 December, screen 02 (the generator's demo day), sleeping since 13:05. */
const screen02: Overview = {
  open_sleep: sleep("s-live", at(12, 13, 5), null),
  last_sleep_ended_at: at(12, 10, 15),
  last_meal_started_at: at(12, 12, 20), last_diaper_changed_at: null, diapers: [],
  sleeps: [sleep("s-night", at(11, 19, 5), at(12, 6, 20), 675), sleep("s-nap", at(12, 9, 30), at(12, 10, 15), 45)],
  meals: [
    meal("m1", at(12, 6, 40), { meal_type: "bottle", amount_ml: 180, bottle_subtype: "formula" }),
    meal("m2", at(12, 8, 0), { meal_type: "solids", items: [item("Havregrøt"), item("½ banan")] }),
    meal("m3", at(12, 11, 30), { meal_type: "breastfeeding", duration_minutes: 12, side: "left" }),
    meal("m4", at(12, 12, 20), { meal_type: "solids", items: [item("Avokado"), item("Brokkoli")] }),
  ],
};

type Call = { url: string; method: string; body?: Record<string, unknown> };
type Handler = (call: Call) => Response | Promise<Response>;
let server: { state: Overview; overview: Handler; post: Handler };
let calls: Call[];
let client: QueryClient;
const writes = (method: string) => calls.filter((c) => c.method === method);
const overviewCalls = () => calls.filter((c) => c.url.includes("/overview"));
const never = () => new Promise<Response>(() => {});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(12, 14, 30));
  window.sessionStorage.clear();
  calls = [];
  server = { state: empty, overview: () => json(200, server.state), post: () => apiError(500, "internal_error") };
  vi.stubGlobal("location", { ...window.location, pathname: "/oversikt", assign: vi.fn() });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = { url, method: init?.method ?? "GET", body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      calls.push(call);
      if (url === "/api/children") return json(200, [emma]);
      if (url.startsWith("/api/children/c1/overview")) return server.overview(call);
      if (url === "/api/children/c1/sleeps" && call.method === "POST") return server.post(call);
      return apiError(404, "not_found");
    }),
  );
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});

afterEach(() => {
  cleanup();
  client.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderBoard() {
  return render(
    <QueryClientProvider client={client}>
      <OverviewPage />
    </QueryClientProvider>,
  );
}

const title = () => screen.getByRole("heading", { level: 1 });
const subline = () => title().nextElementSibling?.textContent;
const tiles = () => Array.from(document.querySelectorAll<HTMLElement>('[data-slot="day-tile"]'));
const tileTexts = () => tiles().map((t) => t.textContent);
const band = () => document.querySelector<HTMLElement>('[data-slot="day-band"]');
async function loadedBoard() {
  renderBoard();
  await waitFor(() => expect(band()).not.toBeNull());
}

// ------------------------------------------------------------------------- pure helpers

describe("todayEntries", () => {
  it("keeps today's sleeps, the open sleep when it started today, and meals, by started_at then id", () => {
    const entries = todayEntries(
      { ...screen02, meals: [...screen02.meals, meal("m0", at(12, 6, 40), { meal_type: "bottle", amount_ml: 90 })] },
      "2026-12-12",
    );
    expect(entries.map((e) => e.id)).toEqual(["m0", "m1", "m2", "s-nap", "m3", "m4", "s-live"]);
    expect(entries.map((e) => e.live)).toEqual([false, false, false, false, false, false, true]);
    // The night sleep started yesterday stays under yesterday, whole.
    expect(entries.some((e) => e.id === "s-night")).toBe(false);
  });

  it("leaves out an open sleep that started yesterday", () => {
    const night = { ...empty, open_sleep: sleep("s-n", at(11, 19, 30), null) };
    expect(todayEntries(night, "2026-12-12")).toEqual([]);
    expect(todayEntries(night, "2026-12-11").map((e) => e.id)).toEqual(["s-n"]);
  });
});

describe("tileText", () => {
  const one = (overview: Overview): BoardEntry => todayEntries(overview, "2026-12-12")[0];
  it.each<[string, Overview, ReturnType<typeof tileText>]>([
    ["a completed sleep", { ...empty, sleeps: [sleep("s", at(12, 9, 30), at(12, 10, 15), 45)] }, { time: "09:30", role: "Søvn", detail: "45 min", more: null, srDetail: null }],
    ["a long sleep", { ...empty, sleeps: [sleep("s", at(12, 0, 10), at(12, 6, 20), 370)] }, { time: "00:10", role: "Søvn", detail: "6 t 10 min", more: null, srDetail: null }],
    ["the live sleep", { ...empty, open_sleep: sleep("s", at(12, 13, 5), null) }, { time: "13:05", role: "Søvn", detail: "pågår", more: null, srDetail: null }],
    ["amming", { ...empty, meals: [meal("m", at(12, 11, 30), { meal_type: "breastfeeding", duration_minutes: 12, side: "left" })] }, { time: "11:30", role: "Amming", detail: "12 min", more: null, srDetail: "venstre side" }],
    ["amming on both sides", { ...empty, meals: [meal("m", at(12, 11, 30), { meal_type: "breastfeeding", duration_minutes: 8, side: "both" })] }, { time: "11:30", role: "Amming", detail: "8 min", more: null, srDetail: "begge sider" }],
    ["flaske", { ...empty, meals: [meal("m", at(12, 6, 40), { meal_type: "bottle", amount_ml: 180 })] }, { time: "06:40", role: "Flaske", detail: "180 ml", more: null, srDetail: null }],
    ["fast føde, one item", { ...empty, meals: [meal("m", at(12, 8, 0), { meal_type: "solids", items: [item("Søtpotet")] })] }, { time: "08:00", role: "Fast føde", detail: "Søtpotet", more: null, srDetail: null }],
    ["fast føde, three items", { ...empty, meals: [meal("m", at(12, 8, 0), { meal_type: "solids", items: [item("Havregrøt"), item("Pære"), item("Banan")] })] }, { time: "08:00", role: "Fast føde", detail: "Havregrøt", more: " +2", srDetail: null }],
  ])("%s", (_name, overview, expected) => {
    expect(tileText(one(overview))).toEqual(expected);
  });
});

describe("boardHeader", () => {
  it.each<[string, Overview | undefined, Date, { title: string; subline: string }]>([
    ["sleeping", screen02, local(12, 14, 30), { title: "Emma sover nå", subline: "Lørdag 12. desember · siden 13:05" }],
    ["awake", { ...empty, last_sleep_ended_at: at(12, 14, 30) }, local(12, 15, 40), { title: "Emma", subline: "Lørdag 12. desember · våken i 1 t 10 min" }],
    ["awake, woke 24 h ago", { ...empty, last_sleep_ended_at: at(11, 15, 40) }, local(12, 15, 40), { title: "Emma", subline: "Lørdag 12. desember" }],
    ["no sleep yet", empty, local(12, 15, 40), { title: "Emma", subline: "Lørdag 12. desember" }],
    ["loading or failed", undefined, local(12, 15, 40), { title: "Emma", subline: "Lørdag 12. desember" }],
  ])("%s", (_name, overview, now, expected) => {
    expect(boardHeader("Emma", overview, now)).toEqual(expected);
  });
});

// ------------------------------------------------------------------------- the board

describe("sleeping (screen 02)", () => {
  it("shows the status, today's tiles in order with the live one dashed last, and Emma våknet", async () => {
    server.state = screen02;
    await loadedBoard();

    expect(title().textContent).toBe("Emma sover nå");
    expect(subline()).toBe("Lørdag 12. desember · siden 13:05");
    expect(document.querySelector('[data-slot="avatar"]')?.textContent).toBe("E");
    expect(within(band()!).getByRole("heading", { name: "I dag" })).toBeTruthy();
    // The heading opens today's day view, the in-app way to delete a mistake logged today.
    const todayLink = within(band()!).getByRole("link", { name: "I dag" });
    expect(todayLink.getAttribute("href")).toBe("/oversikt/2026-12-12");
    // A 44 px target (DESIGN.md), set as a height: padding around the 15 px title gave 43 px.
    expect(todayLink.className).toMatch(/(^|\s)h-11(\s|$)/);
    expect(tileTexts()).toEqual([
      "06:40 Flaske 180 ml",
      "08:00 Fast føde Havregrøt +1",
      "09:30 Søvn 45 min",
      "11:30 Amming 12 min, venstre side",
      "12:20 Fast føde Avokado +1",
      "13:05 Søvn pågår",
    ]);
    const live = tiles().at(-1)!;
    expect(live.dataset.live).toBe("true");
    expect(live.className).toEqual(expect.stringContaining("border-dashed"));
    expect(live.className).toEqual(expect.stringContaining("border-2"));
    expect(live.className).toEqual(expect.stringContaining("bg-sleep-fill"));
    for (const tile of tiles().slice(0, -1)) {
      expect(tile.className).not.toContain("border-dashed");
      expect(tile.className).toContain("border-transparent");
    }
    // The side is spoken, not shown (it does not fit the tile).
    expect(within(tiles()[3]).getByText(", venstre side").className).toContain("sr-only");
    // ...inside a positioned tile, so the absolute sr-only text is clipped by the band's scroller
    // instead of widening the page when the tile is scrolled out to the right (Story 6.1).
    expect(tiles()[3].className).toEqual(expect.stringContaining("relative"));
    // Tile geometry and type (generator tile()).
    expect(tiles()[0].className).toEqual(expect.stringContaining("h-[104px]"));
    expect(tiles()[0].className).toEqual(expect.stringContaining("w-[94px]"));
    expect(tiles()[0].className).toEqual(expect.stringContaining("rounded-tile"));
    expect(within(tiles()[0]).getByText("06:40").className).toContain("text-tile-time");
    expect(tiles()[0].querySelector('[data-pictogram="bottle"]')?.getAttribute("width")).toBe("26");

    const woke = screen.getByRole("link", { name: "Emma våknet" });
    expect(woke.getAttribute("href")).toBe("/sovn");
    expect(woke.querySelector('[data-pictogram="sun"]')).not.toBeNull();
    expect(woke.className).toContain("bg-(color:--button-primary-background-color)");
    // Exactly one navy primary on the board.
    expect(document.querySelectorAll('[class*="--button-primary-background-color"]')).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Start søvn" })).toBeNull();
  });

  it("leaves a night sleep from yesterday out of today's band while the header says sleeping", async () => {
    server.state = { ...empty, open_sleep: sleep("s-n", at(11, 19, 30), null) };
    vi.setSystemTime(local(12, 5, 10));
    await loadedBoard();
    expect(title().textContent).toBe("Emma sover nå");
    expect(subline()).toBe("Lørdag 12. desember · siden 19:30");
    expect(tiles()).toEqual([]);
    expect(screen.getByRole("link", { name: "Emma våknet" })).toBeTruthy();
  });
});

describe("awake", () => {
  it("says how long the child has been awake, with Start søvn (moon)", async () => {
    vi.setSystemTime(local(12, 15, 40));
    server.state = { ...empty, last_sleep_ended_at: at(12, 14, 30), sleeps: [sleep("s1", at(12, 13, 0), at(12, 14, 30), 90)] };
    await loadedBoard();
    expect(title().textContent).toBe("Emma");
    expect(subline()).toBe("Lørdag 12. desember · våken i 1 t 10 min");
    const start = screen.getByRole("button", { name: "Start søvn" });
    expect(start.querySelector('[data-pictogram="moon"]')).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Emma våknet" })).toBeNull();
    expect(tileTexts()).toEqual(["13:00 Søvn 1 t 30 min"]);
  });

  it("starts a sleep at now with one tap: a dashed live tile, then Emma våknet", async () => {
    await loadedBoard();
    const tap = local(12, 14, 30, 12);
    vi.setSystemTime(tap);
    server.post = ({ body }) => json(201, sleep(body!.id as string, body!.started_at as string, null));
    server.overview = never;
    fireEvent.click(screen.getByRole("button", { name: "Start søvn" }));

    await screen.findByRole("link", { name: "Emma våknet" });
    const [post] = writes("POST");
    expect(post.url).toBe("/api/children/c1/sleeps");
    expect(Object.keys(post.body!).sort()).toEqual(["id", "started_at"]);
    expect(post.body!.id).toMatch(UUID_V4);
    expect(post.body!.started_at).toBe(tap.toISOString());
    expect(tileTexts()).toEqual(["14:30 Søvn pågår"]);
    expect(tiles()[0].className).toContain("border-dashed");
    expect(title().textContent).toBe("Emma sover nå");
    expect(client.getQueryData<Overview>(overviewKey("c1", "2026-12-12"))?.open_sleep?.id).toBe(post.body!.id);
  });

  it("keeps the start on a network failure and retries with the same body", async () => {
    await loadedBoard();
    server.post = () => {
      throw new TypeError("Failed to fetch");
    };
    fireEvent.click(screen.getByRole("button", { name: "Start søvn" }));
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke startet søvnen");
    expect(banner.textContent).toContain("Starttid kl. 14:30 er tatt vare på.");

    vi.setSystemTime(local(12, 14, 33));
    server.post = ({ body }) => {
      server.state = { ...empty, open_sleep: sleep(body!.id as string, body!.started_at as string, null) };
      return json(201, server.state.open_sleep);
    };
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await screen.findByRole("link", { name: "Emma våknet" });
    const [first, retry] = writes("POST");
    expect(retry.body).toEqual(first.body);
    expect(tileTexts()).toEqual(["14:30 Søvn pågår"]);
  });

  it("shows another start failure and refetches", async () => {
    await loadedBoard();
    server.post = () => apiError(409, "sleep_overlap", { conflict: { id: "s9", started_at: at(12, 14, 0), ended_at: null } });
    fireEvent.click(screen.getByRole("button", { name: "Start søvn" }));
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toBe("Overlapper med søvnen som pågår, startet kl. 14:00. Avslutt den eller slett den først.");
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));

    // The next tap clears the message.
    server.post = ({ body }) => json(201, sleep(body!.id as string, body!.started_at as string, null));
    server.overview = never;
    fireEvent.click(screen.getByRole("button", { name: "Start søvn" }));
    await screen.findByRole("link", { name: "Emma våknet" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("drops the start failure once the refetch shows the open sleep", async () => {
    await loadedBoard();
    server.post = () => {
      server.state = { ...empty, open_sleep: sleep("s9", at(12, 14, 0), null) };
      return apiError(409, "sleep_overlap", { conflict: { id: "s9", started_at: at(12, 14, 0), ended_at: null } });
    };
    fireEvent.click(screen.getByRole("button", { name: "Start søvn" }));
    await screen.findByRole("link", { name: "Emma våknet" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(tileTexts()).toEqual(["14:00 Søvn pågår"]);
  });

  it("names the two retries apart when the load and a start both fail", async () => {
    server.overview = () => apiError(500, "internal_error");
    server.post = () => {
      throw new TypeError("Failed to fetch");
    };
    renderBoard();
    fireEvent.click(await screen.findByRole("button", { name: "Start søvn" }));
    await screen.findByRole("button", { name: "Prøv igjen" });
    expect(screen.getByRole("button", { name: "Prøv igjen å hente dagens hendelser" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Prøv igjen" })).toHaveLength(1);
  });
});

describe("empty day (screen 03)", () => {
  it("shows two dashed slots and the first-event line, with no swipe hint", async () => {
    await loadedBoard();
    expect(title().textContent).toBe("Emma");
    expect(subline()).toBe("Lørdag 12. desember");
    expect(tiles()).toEqual([]);
    const slots = band()!.querySelectorAll('[class*="border-dashed"]');
    expect(slots).toHaveLength(2);
    for (const slot of slots) expect(slot.className).toEqual(expect.stringContaining("border-control-edge"));
    expect(band()!.textContent).toContain("Første hendelse havner her, i rekkefølge.");
    expect(screen.queryByText("sveip for tidligere")).toBeNull();
    expect(screen.getByRole("button", { name: "Start søvn" })).toBeTruthy();
  });
});

describe("many tiles", () => {
  afterEach(() => {
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  });

  it("scrolls inside the band to the newest and shows the swipe hint", async () => {
    const scroller = (el: HTMLElement) => el.dataset.slot === "day-band-scroller";
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return scroller(this) ? 100 * tiles().length : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return scroller(this) ? 342 : 0;
      },
    });
    server.state = screen02;
    await loadedBoard();
    const list = document.querySelector<HTMLElement>('[data-slot="day-band-scroller"]')!;
    expect(list.scrollLeft).toBe(600);
    expect(list.tabIndex).toBe(0);
    expect(list.className).toEqual(expect.stringContaining("overflow-x-auto"));
    // Positioned, so absolute descendants (sr-only text) are clipped here, not by the page (Story 6.1).
    expect(list.className).toEqual(expect.stringContaining("relative"));
    expect(list.className).toEqual(expect.stringContaining("ml-inset"));
    const hint = await screen.findByText("sveip for tidligere");
    expect(hint.querySelector('[data-pictogram="back"]')).not.toBeNull();
    expect(hint.textContent).not.toContain("←");
  });

  it("gives a mouse 'tidligere' and 'nyere' buttons that page the band, disabled at either end", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.slot === "day-band-scroller" ? 100 * tiles().length : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.slot === "day-band-scroller" ? 342 : 0;
      },
    });
    server.state = screen02;
    await loadedBoard();
    const list = document.querySelector<HTMLElement>('[data-slot="day-band-scroller"]')!;
    // jsdom does not clamp: put the band where a browser leaves it, at the newest tile.
    list.scrollLeft = 258;
    fireEvent.scroll(list);

    // Touch keeps the swipe hint; a fine pointer (mouse, trackpad) gets the buttons instead.
    expect(screen.getByText("sveip for tidligere").className).toEqual(expect.stringContaining("pointer-fine:hidden"));
    const paging = screen.getByRole("group", { name: "Bla i dagens hendelser" });
    expect(paging.className).toEqual(expect.stringContaining("hidden"));
    expect(paging.className).toEqual(expect.stringContaining("pointer-fine:flex"));
    const earlier = within(paging).getByRole("button", { name: "tidligere" }) as HTMLButtonElement;
    const later = within(paging).getByRole("button", { name: "nyere" }) as HTMLButtonElement;
    expect(earlier.getAttribute("aria-controls")).toBe(list.id);
    expect(later.getAttribute("aria-controls")).toBe(list.id);
    for (const button of [earlier, later]) expect(button.className).toEqual(expect.stringContaining("h-11"));
    await waitFor(() => expect(later.disabled).toBe(true));
    expect(earlier.disabled).toBe(false);

    // A page is the band width less one tile (342 - 104), clamped at both ends.
    fireEvent.click(earlier);
    expect(list.scrollLeft).toBe(20);
    expect(later.disabled).toBe(false);
    fireEvent.click(earlier);
    expect(list.scrollLeft).toBe(0);
    expect(earlier.disabled).toBe(true);
    fireEvent.click(later);
    expect(list.scrollLeft).toBe(238);
    fireEvent.click(later);
    expect(list.scrollLeft).toBe(258);
    expect(later.disabled).toBe(true);
  });

  it("scrolls to a tile added at the end, but not to one inserted mid-list", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.slot === "day-band-scroller" ? 100 * tiles().length : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset.slot === "day-band-scroller" ? 342 : 0;
      },
    });
    server.state = screen02;
    await loadedBoard();
    const list = document.querySelector<HTMLElement>('[data-slot="day-band-scroller"]')!;
    expect(list.scrollLeft).toBe(600);

    // Newest at the end: the band follows it.
    server.state = { ...server.state, meals: [...server.state.meals, meal("m9", at(12, 14, 20), { meal_type: "bottle", amount_ml: 90 })] };
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(tiles()).toHaveLength(7));
    expect(list.scrollLeft).toBe(700);

    // A back-dated tile mid-list: the scroll stays where the parent left it.
    list.scrollLeft = 120;
    server.state = { ...server.state, meals: [...server.state.meals, meal("m0", at(12, 7, 0), { meal_type: "bottle", amount_ml: 60 })] };
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(tiles()).toHaveLength(8));
    expect(list.scrollLeft).toBe(120);
  });

  it("has no hint when the tiles fit", async () => {
    server.state = { ...empty, meals: [meal("m1", at(12, 6, 40), { meal_type: "bottle", amount_ml: 180 })] };
    await loadedBoard();
    expect(tiles()).toHaveLength(1);
    expect(screen.queryByText("sveip for tidligere")).toBeNull();
    expect(screen.queryByRole("group", { name: "Bla i dagens hendelser" })).toBeNull();
  });
});

describe("load failure", () => {
  it("shows the error banner instead of the band; Start søvn and the add row still work", async () => {
    server.overview = () => apiError(500, "internal_error");
    renderBoard();
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke hentet dagens hendelser");
    expect(banner.textContent).toContain("Noe gikk galt hos oss. Prøv igjen om litt.");
    expect(band()).toBeNull();
    expect(title().textContent).toBe("Emma");
    expect(subline()).toBe("Lørdag 12. desember");
    expect(screen.getByRole("button", { name: "Start søvn" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /^Legg til/ })).toHaveLength(4);

    const retry = screen.getByRole("button", { name: "Prøv igjen å hente dagens hendelser" });
    expect(retry.textContent).toBe("Prøv igjen");
    server.overview = () => json(200, screen02);
    fireEvent.click(retry);
    await waitFor(() => expect(band()).not.toBeNull());
    expect(screen.queryByText("Fikk ikke hentet dagens hendelser")).toBeNull();
    expect(screen.getByRole("link", { name: "Emma våknet" })).toBeTruthy();
  });

  it("keeps the band when a background refetch fails", async () => {
    server.state = screen02;
    await loadedBoard();
    server.overview = () => apiError(500, "internal_error");
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    await act(async () => {});
    expect(tiles()).toHaveLength(6);
    expect(screen.queryByText("Fikk ikke hentet dagens hendelser")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows no primary while the overview is loading", async () => {
    server.overview = never;
    renderBoard();
    await screen.findByRole("heading", { name: "Emma" });
    await waitFor(() => expect(overviewCalls()).toHaveLength(1));
    expect(screen.queryByRole("button", { name: "Start søvn" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Emma våknet" })).toBeNull();
    expect(band()).toBeNull();
  });

  it("names a network failure", async () => {
    server.overview = () => {
      throw new TypeError("Failed to fetch");
    };
    renderBoard();
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke kontakt. Sjekk nettet og prøv igjen.");
  });

  it("leaves a 401 to the session guard: no banner", async () => {
    server.overview = () => apiError(401, "unauthorized");
    renderBoard();
    await waitFor(() => expect(overviewCalls()).toHaveLength(1));
    await act(async () => {});
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Fikk ikke hentet dagens hendelser")).toBeNull();
  });
});

describe("midnight", () => {
  it("fetches the new day's window on focus after local midnight and shows the new day", async () => {
    vi.setSystemTime(local(12, 23, 50));
    server.state = { ...empty, meals: [meal("m-late", at(12, 23, 0), { meal_type: "bottle", amount_ml: 120 })] };
    await loadedBoard();
    expect(tileTexts()).toEqual(["23:00 Flaske 120 ml"]);

    vi.setSystemTime(local(13, 0, 20));
    server.state = { ...server.state, meals: [...server.state.meals, meal("m-new", at(13, 0, 10), { meal_type: "breastfeeding", duration_minutes: 9, side: "right" })] };
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(tileTexts()).toEqual(["00:10 Amming 9 min, høyre side"]));
    expect(overviewCalls().at(-1)!.url).toContain(`to=${encodeURIComponent(new Date(2026, 11, 14).toISOString())}`);
    expect(subline()).toBe("Søndag 13. desember");
  });
});

describe("landing motion", () => {
  it("primes silently on the first load, then lands a tile that was not on the board", async () => {
    server.state = { ...empty, meals: [meal("m1", at(12, 6, 40), { meal_type: "bottle", amount_ml: 180 })] };
    await loadedBoard();
    expect(tiles()[0].className).not.toContain("animate-");

    server.state = { ...server.state, meals: [...server.state.meals, meal("m2", at(12, 14, 0), { meal_type: "solids", items: [item("Pære")] })] };
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(tiles()).toHaveLength(2));
    expect(tiles()[0].className).not.toContain("animate-");
    expect(tiles()[1].className).toEqual(expect.stringContaining(TILE_LANDING_CLASS));
    expect(TILE_LANDING_CLASS).toBe("motion-safe:animate-[tile-land_180ms_ease-out]");
    // Another render (a refetch with the same data) keeps the class, so the motion is not cut.
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(overviewCalls()).toHaveLength(3));
    await act(async () => {});
    expect(tiles()[1].className).toEqual(expect.stringContaining(TILE_LANDING_CLASS));
    expect(tiles()[0].className).not.toContain("animate-");

    // Back on the board later in the session: both were seen, nothing lands.
    cleanup();
    await loadedBoard();
    expect(tiles()).toHaveLength(2);
    for (const tile of tiles()) expect(tile.className).not.toContain("animate-");
  });

  it("lands a tile logged elsewhere since the board was last shown", async () => {
    window.sessionStorage.setItem("barneloggen:board-seen:c1", JSON.stringify(["m1"]));
    server.state = {
      ...empty,
      meals: [
        meal("m1", at(12, 6, 40), { meal_type: "bottle", amount_ml: 180 }),
        meal("m2", at(12, 12, 0), { meal_type: "bottle", amount_ml: 150 }),
      ],
    };
    await loadedBoard();
    expect(tiles()[0].className).not.toContain("animate-");
    expect(tiles()[1].className).toContain(TILE_LANDING_CLASS);
  });
});

describe("legg til", () => {
  it("links the four add tiles to the manual form or the diaper form and Skriv en setning to the sentence step", async () => {
    await loadedBoard();
    expect(screen.getByRole("heading", { name: "Legg til" })).toBeTruthy();
    const adds = screen.getAllByRole("link", { name: /^Legg til/ });
    expect(adds.map((a) => [a.getAttribute("aria-label"), a.textContent, a.getAttribute("href")])).toEqual([
      ["Legg til amming", "Amming", "/mat/ny?type=breastfeeding&steg=skjema&fra=/oversikt"],
      ["Legg til flaske", "Flaske", "/mat/ny?type=bottle&steg=skjema&fra=/oversikt"],
      ["Legg til fast føde", "Fast føde", "/mat/ny?type=solids&steg=skjema&fra=/oversikt"],
      ["Legg til bleie", "Bleie", "/bleier/ny?fra=/oversikt"],
    ]);
    // 2×2 on a phone, four in a row from a 480 px viewport.
    const grid = document.querySelector('[data-slot="add-row"]')!;
    expect(grid.className).toEqual(expect.stringContaining("grid-cols-2"));
    expect(grid.className).toEqual(expect.stringContaining("min-[480px]:grid-cols-4"));
    expect(adds[3].className).toEqual(expect.stringContaining("bg-diaper-fill"));
    expect(adds[3].querySelector('[data-pictogram="diaper"]')).not.toBeNull();
    for (const add of adds) {
      expect(add.className).toEqual(expect.stringContaining("h-(--add-tile-height)"));
      expect(add.className).toEqual(expect.stringContaining("rounded-(--add-tile-rounded)"));
      expect(add.className).toEqual(expect.stringContaining("min-h-11"));
      expect(add.className).not.toContain("dashed");
      expect(add.querySelector('[data-pictogram="plus"]')).not.toBeNull();
    }
    const sentence = screen.getByRole("link", { name: "Skriv en setning" });
    expect(sentence.getAttribute("href")).toBe("/mat/ny?fra=/oversikt");
    expect(sentence.className).toEqual(expect.stringContaining("h-12"));
    expect(sentence.className).toEqual(expect.stringContaining("min-h-11"));
    expect(sentence.querySelector('[data-pictogram="pen"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "Start søvn" }).className).toContain("min-h-11");
  });
});

describe("layout", () => {
  it("puts the band full width and the primary and add row in the 480 px form block, in the generator's order", async () => {
    server.state = screen02;
    await loadedBoard();
    const formBlock = "max-w-[calc(480px+2*var(--spacing-gutter))]";
    const bandSlot = band()!.parentElement!;
    expect(bandSlot.className).toEqual(expect.stringContaining("w-full"));
    expect(bandSlot.className).toEqual(expect.stringContaining("bg-surface"));
    expect(bandSlot.className).not.toContain(formBlock);
    expect(band()!.className).toEqual(expect.stringContaining("h-[176px]"));
    const primary = screen.getByRole("link", { name: "Emma våknet" });
    const addHeading = screen.getByRole("heading", { name: "Legg til" });
    expect(primary.closest(`[class*="max-w-[calc(480px"]`)).not.toBeNull();
    expect(addHeading.closest(`[class*="max-w-[calc(480px"]`)).toBe(primary.closest(`[class*="max-w-[calc(480px"]`));
    // Header, band, primary, add row.
    const order = [title(), band()!, primary, addHeading];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});
