// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/oversikt/2026-12-11",
  useRouter: () => ({ replace, back: vi.fn(), push: vi.fn() }),
}));

import DayPage from "@/app/(app)/oversikt/[dato]/page";
import type { Meal, Overview, Sleep } from "@/modules/overview/api";
import { daySubline, entryRowText } from "@/modules/overview/day";
import { todayEntries, type BoardEntry } from "@/modules/overview/today";
import { overviewKey } from "@/modules/overview/hooks";
import { dayKey } from "@/lib/time";
import { foodsKey } from "@/modules/meals/hooks";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string) => json(status, { error: { code, message: code } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const empty: Overview = { open_sleep: null, last_sleep_ended_at: null, last_meal_started_at: null, last_diaper_changed_at: null, diapers: [], sleeps: [], meals: [] };

const local = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m);
const at = (d: number, h: number, m: number) => local(d, h, m).toISOString();

const sleep = (id: string, start: string, end: string | null, minutes: number | null, quality: Sleep["quality"] = "calm"): Sleep => ({
  id,
  started_at: start,
  ended_at: end,
  quality,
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
const item = (name: string, first = false) => ({ id: `i-${name}`, food_id: `f-${name}`, name, amount: null, unit: null, first_for_child: first });

/** Friday 11 December (screen 04): 4 sleeps (one across midnight) and 6 meals; plus the days around it. */
const week: Overview = {
  open_sleep: null,
  last_sleep_ended_at: at(12, 10, 15),
  last_meal_started_at: at(12, 12, 0), last_diaper_changed_at: null, diapers: [],
  sleeps: [
    sleep("s-10", at(10, 19, 30), at(11, 6, 10), 640),
    sleep("s1", at(11, 9, 15), at(11, 10, 0), 45),
    sleep("s2", at(11, 12, 30), at(11, 14, 0), 90, "restless"),
    sleep("s3", at(11, 17, 20), at(11, 17, 50), 30, "not_rated"),
    sleep("s4", at(11, 19, 5), at(12, 6, 20), 675, "not_rated"),
    sleep("s-12", at(12, 9, 30), at(12, 10, 15), 45),
  ],
  meals: [
    meal("m1", at(11, 6, 30), { meal_type: "bottle", amount_ml: 180, bottle_subtype: "formula" }),
    meal("m2", at(11, 8, 0), { meal_type: "solids", items: [item("Havregrøt"), item("Blåbær", true)] }),
    meal("m3", at(11, 11, 0), { meal_type: "breastfeeding", duration_minutes: 15, side: "left" }),
    meal("m4", at(11, 15, 30), { meal_type: "bottle", amount_ml: 150, bottle_subtype: "expressed_breast_milk" }),
    meal("m5", at(11, 16, 45), { meal_type: "solids", items: [item("Avokado")] }),
    meal("m6", at(11, 18, 30), { meal_type: "breastfeeding", duration_minutes: 10, side: "both" }),
    meal("m-12", at(12, 12, 0), { meal_type: "bottle", amount_ml: 120, bottle_subtype: "formula" }),
  ],
};

type Call = { url: string; method: string };
type Handler = (call: Call) => Response | Promise<Response>;
let server: { state: Overview; overview: Handler; del: Handler };
let calls: Call[];
let client: QueryClient;
const writes = (method: string) => calls.filter((c) => c.method === method);
const overviewCalls = () => calls.filter((c) => c.url.includes("/overview"));
const never = () => new Promise<Response>(() => {});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(12, 14, 30));
  replace.mockClear();
  calls = [];
  server = { state: week, overview: () => json(200, server.state), del: () => new Response(null, { status: 204 }) };
  vi.stubGlobal("location", { ...window.location, pathname: "/oversikt/2026-12-11", assign: vi.fn() });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = { url, method: init?.method ?? "GET" };
      calls.push(call);
      if (url === "/api/children") return json(200, [emma]);
      if (url.startsWith("/api/children/c1/overview")) return server.overview(call);
      if (url === "/api/children/c1/foods") return json(200, []);
      if (call.method === "DELETE") return server.del(call);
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

async function renderDay(dato: string) {
  const element = await DayPage({ params: Promise.resolve({ dato }) });
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

const title = () => screen.getByRole("heading", { level: 1 });
const subline = () => title().nextElementSibling?.textContent;
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-slot="entry-row"]'));
const row = (id: string) => document.querySelector<HTMLElement>(`[data-entry-id="${id}"]`) as HTMLElement;
const trash = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
async function loadedDay(dato = "2026-12-11") {
  await renderDay(dato);
  await waitFor(() => expect(rows().length + document.querySelectorAll('[data-slot="empty-day"]').length).toBeGreaterThan(0));
}

// ------------------------------------------------------------------------- pure helpers

const entriesOf = (overview: Overview, dato = "2026-12-11") => todayEntries(overview, dato);
const one = (overview: Overview, dato?: string): BoardEntry =>
  entriesOf(overview, dato ?? dayKey((overview.sleeps[0] ?? overview.meals[0] ?? overview.open_sleep)!.started_at))[0];
const now = local(12, 14, 30);

describe("entryRowText", () => {
  it.each<[string, Overview, ReturnType<typeof entryRowText>]>([
    ["a calm sleep", { ...empty, sleeps: [sleep("s", at(11, 9, 15), at(11, 10, 0), 45)] }, { time: "09:15", title: "Søvn · 45 min", detail: "rolig" }],
    ["a restless sleep", { ...empty, sleeps: [sleep("s", at(11, 12, 30), at(11, 14, 0), 90, "restless")] }, { time: "12:30", title: "Søvn · 1 t 30 min", detail: "urolig" }],
    [
      "a sleep across midnight",
      { ...empty, sleeps: [sleep("s", at(11, 19, 5), at(12, 6, 20), 675, "not_rated")] },
      { time: "19:05", title: "Søvn · 11 t 15 min", detail: "til 06:20 neste dag · ikke vurdert" },
    ],
    [
      "a sleep that ended two days later",
      { ...empty, sleeps: [sleep("s", at(10, 22, 0), at(12, 1, 30), 1650, "not_rated")] },
      { time: "22:00", title: "Søvn · 27 t 30 min", detail: "til 12. des kl. 01:30 · ikke vurdert" },
    ],
    ["amming, left", { ...empty, meals: [meal("m", at(11, 11, 0), { meal_type: "breastfeeding", duration_minutes: 15, side: "left" })] }, { time: "11:00", title: "Amming · 15 min", detail: "venstre side" }],
    ["amming, right", { ...empty, meals: [meal("m", at(11, 11, 0), { meal_type: "breastfeeding", duration_minutes: 8, side: "right" })] }, { time: "11:00", title: "Amming · 8 min", detail: "høyre side" }],
    ["amming, both", { ...empty, meals: [meal("m", at(11, 11, 0), { meal_type: "breastfeeding", duration_minutes: 10, side: "both" })] }, { time: "11:00", title: "Amming · 10 min", detail: "begge sider" }],
    ["amming without values", { ...empty, meals: [meal("m", at(11, 11, 0), { meal_type: "breastfeeding" })] }, { time: "11:00", title: "Amming", detail: "" }],
    ["flaske, formula", { ...empty, meals: [meal("m", at(11, 15, 30), { meal_type: "bottle", amount_ml: 180, bottle_subtype: "formula" })] }, { time: "15:30", title: "Flaske · 180 ml", detail: "morsmelkerstatning" }],
    ["flaske, breast milk", { ...empty, meals: [meal("m", at(11, 15, 30), { meal_type: "bottle", amount_ml: 150, bottle_subtype: "expressed_breast_milk" })] }, { time: "15:30", title: "Flaske · 150 ml", detail: "morsmelk" }],
    ["flaske without an amount", { ...empty, meals: [meal("m", at(11, 15, 30), { meal_type: "bottle", bottle_subtype: "formula" })] }, { time: "15:30", title: "Flaske", detail: "morsmelkerstatning" }],
    [
      "fast føde with a first food",
      { ...empty, meals: [meal("m", at(11, 8, 0), { meal_type: "solids", items: [item("Havregrøt"), item("Blåbær", true), item("Mango", true)] })] },
      { time: "08:00", title: "Fast føde", detail: "havregrøt, blåbær, mango · ny: blåbær, mango" },
    ],
    ["fast føde, nothing new", { ...empty, meals: [meal("m", at(11, 8, 0), { meal_type: "solids", items: [item("Avokado")] })] }, { time: "08:00", title: "Fast føde", detail: "avokado" }],
  ])("%s", (_name, overview, expected) => {
    expect(entryRowText(one(overview), now)).toEqual(expected);
  });

  it("runs the open sleep live, floored to whole minutes", () => {
    const live = one({ ...empty, open_sleep: sleep("o", at(12, 14, 5), null, null) }, "2026-12-12");
    expect(entryRowText(live, now)).toEqual({ time: "14:05", title: "Søvn", detail: "pågår · 25 min" });
    expect(entryRowText(live, new Date(local(12, 15, 10).getTime() + 59_000)).detail).toBe("pågår · 1 t 5 min");
  });
});

describe("daySubline", () => {
  it("sums the server's sleep minutes and counts the meals", () => {
    expect(daySubline(week, entriesOf(week))).toBe("Søvn 14 t · 6 måltider · 0 bleier");
  });
  it("says 1 måltid in the singular and counts the open sleep as 0", () => {
    const day: Overview = {
      ...empty,
      open_sleep: sleep("o", at(12, 14, 5), null, null),
      sleeps: [sleep("s", at(12, 9, 30), at(12, 10, 15), 45)],
      meals: [meal("m", at(12, 12, 0), { meal_type: "bottle", amount_ml: 120 })],
    };
    expect(daySubline(day, entriesOf(day, "2026-12-12"))).toBe("Søvn 45 min · 1 måltid · 0 bleier");
  });
  it("is 'Ingen hendelser' for an empty day and blank without an overview", () => {
    expect(daySubline(empty, [])).toBe("Ingen hendelser");
    expect(daySubline(undefined, [])).toBe("");
  });
});

// ------------------------------------------------------------------------------- screen

describe("a day with entries", () => {
  it("shows the day, its totals and the rows in started_at order", async () => {
    await loadedDay();
    expect(title().textContent).toBe("Fredag 11. desember");
    expect(subline()).toBe("Søvn 14 t · 6 måltider · 0 bleier");
    expect(rows().map((r) => r.dataset.entryId)).toEqual(["m1", "m2", "s1", "m3", "s2", "m4", "m5", "s3", "m6", "s4"]);
    expect(row("m1").textContent).toBe("06:30Flaske · 180 mlmorsmelkerstatning");
    expect(row("m2").textContent).toBe("08:00Fast fødehavregrøt, blåbær · ny: blåbær");
    // Back to the board; the screen sits under the Oversikt tab.
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe("/oversikt");
    expect(replace).not.toHaveBeenCalled();
  });

  it("keeps a sleep across midnight whole under the day it started", async () => {
    await loadedDay();
    expect(row("s4").textContent).toBe("19:05Søvn · 11 t 15 mintil 06:20 neste dag · ikke vurdert");
    cleanup();
    await loadedDay("2026-12-12");
    expect(rows().map((r) => r.dataset.entryId)).toEqual(["s-12", "m-12"]);
    expect(subline()).toBe("Søvn 45 min · 1 måltid · 0 bleier");
    expect(row("s-10")).toBeNull();
  });

  it("draws every row in its role fill, the trash 'on-role', the detail truncating within the row", async () => {
    await loadedDay();
    const bottle = row("m1").firstElementChild as HTMLElement;
    expect(bottle.className).toContain("bg-bottle-fill");
    expect(bottle.className).toContain("text-bottle-ink");
    expect(bottle.className).toContain("h-(--entry-row-height)");
    expect(bottle.className).toContain("min-w-0");
    expect(bottle.className).not.toContain("border-dashed");
    expect(trash("Slett flaske kl. 06:30").dataset.variant).toBe("on-role");
    expect(trash("Slett fast føde kl. 08:00")).toBeTruthy();
    expect(within(row("m2")).getByText("havregrøt, blåbær · ny: blåbær").className).toContain("truncate");
  });

  it("shows the open sleep with a dashed edge and a running duration, and lets it be deleted", async () => {
    server.state = { ...empty, open_sleep: sleep("o", at(12, 14, 5), null, null), sleeps: [sleep("s", at(12, 9, 30), at(12, 10, 15), 45)] };
    await loadedDay("2026-12-12");
    expect(subline()).toBe("Søvn 45 min · 0 måltider · 0 bleier");
    const live = row("o");
    expect(live.dataset.live).toBe("true");
    expect((live.firstElementChild as HTMLElement).className).toContain("border-dashed");
    expect(live.textContent).toBe("14:05Søvnpågår · 25 min");
    vi.setSystemTime(local(12, 14, 31));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(row("o").textContent).toBe("14:05Søvnpågår · 26 min"));
    expect(trash("Slett søvn kl. 14:05")).toBeTruthy();
  });
});

describe("dates outside the window", () => {
  it.each(["2026-12-05", "2026-12-13", "abc", "2026-02-31", "2026-12-1"])("redirects %s to /oversikt", async (dato) => {
    await renderDay(dato);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/oversikt"));
    expect(rows()).toHaveLength(0);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it.each(["2026-12-06", "2026-12-12"])("shows %s (the window's ends)", async (dato) => {
    await loadedDay(dato);
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("delete", () => {
  it("deletes a meal after the inline confirmation, refetches the overview and the Food Catalog, focuses the heading", async () => {
    client.setQueryData(foodsKey("c1"), []);
    await loadedDay();
    fireEvent.click(trash("Slett flaske kl. 15:30"));
    const confirm = screen.getByRole("group", { name: "Slette flaske kl. 15:30?" });
    expect(confirm.textContent).toContain("Kan ikke angres.");
    expect(document.activeElement).toBe(within(confirm).getByRole("button", { name: "Avbryt" }));

    server.state = { ...week, meals: week.meals.filter((m) => m.id !== "m4") };
    fireEvent.click(within(confirm).getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(writes("DELETE")).toHaveLength(1));
    expect(writes("DELETE")[0].url).toBe("/api/children/c1/meals/m4");
    await waitFor(() => expect(row("m4")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(title()));
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    expect(client.getQueryState(foodsKey("c1"))?.isInvalidated).toBe(true);
    expect(subline()).toBe("Søvn 14 t · 5 måltider · 0 bleier");
  });

  it("deletes a sleep through the sleep endpoint", async () => {
    await loadedDay();
    fireEvent.click(trash("Slett søvn kl. 19:05"));
    expect(screen.getByRole("group", { name: "Slette søvn kl. 19:05?" })).toBeTruthy();
    server.state = { ...week, sleeps: week.sleeps.filter((s) => s.id !== "s4") };
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(writes("DELETE")[0]?.url).toBe("/api/children/c1/sleeps/s4"));
    await waitFor(() => expect(row("s4")).toBeNull());
    await waitFor(() => expect(subline()).toBe("Søvn 2 t 45 min · 6 måltider · 0 bleier"));
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
  });

  it("removes the meal from the cache at once, even if the refetch never answers, and moves the last meal back", async () => {
    await loadedDay("2026-12-12");
    server.overview = never;
    fireEvent.click(trash("Slett flaske kl. 12:00"));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(writes("DELETE")[0]?.url).toBe("/api/children/c1/meals/m-12"));
    await waitFor(() => expect(row("m-12")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(title()));
    expect(rows().map((r) => r.dataset.entryId)).toEqual(["s-12"]);
    expect(client.getQueryData<Overview>(overviewKey("c1", "2026-12-12"))?.last_meal_started_at).toBe(at(11, 18, 30));
  });

  it("keeps the confirmation busy and disabled while the DELETE runs", async () => {
    let answer!: (r: Response) => void;
    server.del = () => new Promise<Response>((resolve) => (answer = resolve));
    await loadedDay();
    fireEvent.click(trash("Slett flaske kl. 15:30"));
    const confirm = screen.getByRole("group", { name: "Slette flaske kl. 15:30?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(writes("DELETE")).toHaveLength(1));
    expect(confirm.getAttribute("aria-busy")).toBe("true");
    expect((within(confirm).getByRole("button", { name: "Slett" }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(confirm).getByRole("button", { name: "Avbryt" }) as HTMLButtonElement).disabled).toBe(true);
    server.state = { ...week, meals: week.meals.filter((m) => m.id !== "m4") };
    answer(new Response(null, { status: 204 }));
    await waitFor(() => expect(row("m4")).toBeNull());
  });

  it("deletes the open sleep and invalidates the sleep slice", async () => {
    server.state = { ...empty, open_sleep: sleep("o", at(12, 14, 5), null, null), sleeps: [sleep("s", at(12, 9, 30), at(12, 10, 15), 45)] };
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await loadedDay("2026-12-12");
    server.state = { ...server.state, open_sleep: null };
    fireEvent.click(trash("Slett søvn kl. 14:05"));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(writes("DELETE")[0]?.url).toBe("/api/children/c1/sleeps/o"));
    await waitFor(() => expect(row("o")).toBeNull());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["sleep", "c1"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["overview", "c1"] });
  });

  it("restores the row unchanged with no request and focuses its trash after Avbryt", async () => {
    await loadedDay();
    const before = row("m3").textContent;
    fireEvent.click(trash("Slett amming kl. 11:00"));
    fireEvent.click(screen.getByRole("button", { name: "Avbryt" }));
    expect(row("m3").textContent).toBe(before);
    await waitFor(() => expect(document.activeElement).toBe(trash("Slett amming kl. 11:00")));
    expect(writes("DELETE")).toHaveLength(0);
  });

  it.each<[string, string, string, Handler, string, string]>([
    ["a meal, 500", "m4", "Slett flaske kl. 15:30", () => apiError(500, "internal_error"), "Fikk ikke slettet måltidet", "Måltidet er ikke slettet. Sjekk nettet og prøv igjen."],
    [
      "a sleep, network",
      "s1",
      "Slett søvn kl. 09:15",
      () => {
        throw new TypeError("Failed to fetch");
      },
      "Fikk ikke slettet søvnen",
      "Søvnen er ikke slettet. Sjekk nettet og prøv igjen.",
    ],
  ])("restores %s with the error banner and focuses its trash", async (_name, id, label, handler, bannerTitle, line) => {
    server.del = handler;
    await loadedDay();
    fireEvent.click(trash(label));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    const banner = await waitFor(() => within(row(id)).getByRole("alert"));
    expect(banner.textContent).toContain(bannerTitle);
    expect(banner.textContent).toContain(line);
    await waitFor(() => expect(document.activeElement).toBe(trash(label)));
    expect(overviewCalls()).toHaveLength(1);
    // The next action on that row clears the banner.
    fireEvent.click(trash(label));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows another failure's registry message and refetches", async () => {
    server.del = () => apiError(429, "rate_limited");
    await loadedDay();
    fireEvent.click(trash("Slett flaske kl. 15:30"));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    await waitFor(() =>
      expect(within(row("m4")).getByRole("alert").textContent).toBe("For mange forsøk på kort tid. Vent litt og prøv igjen."),
    );
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
  });

  it("turns into the empty day once the last entry is deleted, focus on the heading", async () => {
    server.state = { ...empty, meals: [meal("m", at(11, 15, 30), { meal_type: "bottle", amount_ml: 90 })] };
    await loadedDay();
    server.state = empty;
    fireEvent.click(trash("Slett flaske kl. 15:30"));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(document.querySelector('[data-slot="empty-day"]')).not.toBeNull());
    expect(subline()).toBe("Ingen hendelser");
    await waitFor(() => expect(document.activeElement).toBe(title()));
  });
});

describe("the empty day", () => {
  it("shows three dashed slots, the copy and the Søvn and Måltid links for the day", async () => {
    server.state = { ...week, sleeps: week.sleeps.filter((s) => s.id === "s-10"), meals: [] };
    await loadedDay("2026-12-09");
    expect(subline()).toBe("Ingen hendelser");
    const card = document.querySelector<HTMLElement>('[data-slot="empty-day"]')!;
    expect(card.querySelectorAll(".border-dashed")).toHaveLength(3);
    expect(card.textContent).toContain("Ingen hendelser denne dagen.");
    expect(card.textContent).toContain("Du kan legge inn søvn, måltider og bleier i ettertid.");
    expect(within(card).getByRole("link", { name: "Søvn" }).getAttribute("href")).toBe("/sovn/ny?dato=2026-12-09");
    expect(within(card).getByRole("link", { name: "Måltid" }).getAttribute("href")).toBe(
      "/mat/ny?dato=2026-12-09&fra=/oversikt/2026-12-09",
    );
    expect(rows()).toHaveLength(0);
  });
});

describe("loading and load failure", () => {
  it("shows the header with a blank subline while loading", async () => {
    server.overview = never;
    await renderDay("2026-12-11");
    await waitFor(() => expect(overviewCalls()).toHaveLength(1));
    expect(title().textContent).toBe("Fredag 11. desember");
    expect(subline()?.trim()).toBe("");
    expect(rows()).toHaveLength(0);
  });

  it("shows the error banner with Prøv igjen, which refetches", async () => {
    server.overview = () => apiError(500, "internal_error");
    await renderDay("2026-12-11");
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke hentet hendelsene");
    expect(banner.textContent).toContain("Noe gikk galt hos oss. Prøv igjen om litt.");
    server.overview = () => json(200, week);
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen å hente hendelsene" }));
    await waitFor(() => expect(rows()).toHaveLength(10));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows no banner on 401 (the session guard's)", async () => {
    server.overview = () => apiError(401, "unauthorized");
    await renderDay("2026-12-11");
    await waitFor(() => expect(overviewCalls()).toHaveLength(1));
    await act(async () => {});
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the rows when a background refetch fails", async () => {
    await loadedDay();
    server.overview = () => apiError(500, "internal_error");
    await act(() => client.invalidateQueries({ queryKey: ["overview"] }));
    await waitFor(() => expect(overviewCalls()).toHaveLength(2));
    expect(rows()).toHaveLength(10);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
