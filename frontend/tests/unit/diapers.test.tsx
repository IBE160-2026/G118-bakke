// @vitest-environment jsdom
// Stories 7.4 and 7.5: the Bleie tab, the diaper form, and diapers on the band, the week rows
// and the day view.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn(), pathname: "/bleier" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: nav.replace, back: vi.fn(), push: vi.fn() }),
}));

import BleiePage from "@/app/(app)/bleier/page";
import NewDiaperPage from "@/app/(app)/bleier/ny/page";
import DayPage from "@/app/(app)/oversikt/[dato]/page";
import OverviewPage from "@/app/(app)/oversikt/page";
import { ApiError } from "@/lib/api/client";
import { safeReturnPath } from "@/lib/routes";
import type { Diaper } from "@/modules/diapers/api";
import { lastDiaperKind } from "@/modules/diapers/components/DiapersScreen";
import { parseDato } from "@/modules/diapers/components/NewDiaperScreen";
import { emptyDiaperForm, serverFieldErrors, toCreatePayload, withKind } from "@/modules/diapers/form";
import { daySummary, diaperCount } from "@/modules/diapers/messages";
import type { Meal, Overview, Sleep } from "@/modules/overview/api";
import { daySubline, entryRowText } from "@/modules/overview/day";
import { overviewKey } from "@/modules/overview/hooks";
import { tileText, todayEntries } from "@/modules/overview/today";
import { weekRows } from "@/modules/overview/week";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string, fields?: Record<string, string>) =>
  json(status, { error: { code, message: code, ...(fields ? { fields } : {}) } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const empty: Overview = { open_sleep: null, last_sleep_ended_at: null, last_meal_started_at: null, last_diaper_changed_at: null, diapers: [], sleeps: [], meals: [] };

const local = (d: number, h: number, m: number, s = 0) => new Date(2026, 11, d, h, m, s);
const at = (d: number, h: number, m: number) => local(d, h, m).toISOString();

const diaper = (id: string, changed_at: string, kind: Diaper["kind"], rest: Partial<Diaper> = {}): Diaper => ({
  id,
  child_id: "c1",
  changed_at,
  kind,
  colour: null,
  consistency: null,
  comment: null,
  ...rest,
});
const sleep = (id: string, start: string, end: string, minutes: number): Sleep => ({
  id,
  started_at: start,
  ended_at: end,
  quality: "calm",
  duration_minutes: minutes,
});
const meal = (id: string, start: string): Meal => ({
  id,
  meal_type: "bottle",
  started_at: start,
  ended_at: null,
  duration_minutes: null,
  side: null,
  amount_ml: 120,
  bottle_subtype: "formula",
  items: [],
});

/** Saturday 12 December 14:30; diapers today and on Friday, with a meal and a sleep between them. */
const week: Overview = {
  ...empty,
  last_sleep_ended_at: at(12, 10, 15),
  last_meal_started_at: at(12, 12, 0),
  last_diaper_changed_at: at(12, 12, 15),
  sleeps: [sleep("s1", at(12, 9, 30), at(12, 10, 15), 45), sleep("s-11", at(11, 13, 0), at(11, 14, 0), 60)],
  meals: [meal("m1", at(12, 12, 0)), meal("m-11", at(11, 8, 0))],
  diapers: [
    diaper("d-11a", at(11, 7, 55), "wet"),
    diaper("d-11b", at(11, 8, 0), "dirty", { colour: "green", consistency: "runny" }),
    diaper("d1", at(12, 7, 10), "wet"),
    diaper("d2", at(12, 9, 0), "dirty", { colour: "brown", consistency: "soft", comment: "Litt sår" }),
    diaper("d3", at(12, 11, 40), "wet"),
    diaper("d4", at(12, 12, 15), "both", { colour: "yellow" }),
  ],
};

type Call = { url: string; method: string; body?: Record<string, unknown> };
type Handler = (call: Call) => Response | Promise<Response>;
let server: { state: Overview; overview: Handler; post: Handler; del: Handler };
let calls: Call[];
let client: QueryClient;
const posts = () => calls.filter((c) => c.method === "POST");
const overviewCalls = () => calls.filter((c) => c.url.includes("/overview"));
const saved = (body: Record<string, unknown>) =>
  json(201, { child_id: "c1", colour: null, consistency: null, comment: null, ...body });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(12, 14, 30));
  window.sessionStorage.clear();
  nav.replace.mockReset();
  nav.pathname = "/bleier";
  calls = [];
  server = {
    state: week,
    overview: () => json(200, server.state),
    post: ({ body }) => saved(body!),
    del: () => new Response(null, { status: 204 }),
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
      if (url === "/api/children/c1/diapers" && call.method === "POST") return server.post(call);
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

// ------------------------------------------------------------------------- pure helpers

describe("counts and the day summary", () => {
  it("says 1 bleie and {n} bleier", () => {
    expect([0, 1, 2, 7].map(diaperCount)).toEqual(["0 bleier", "1 bleie", "2 bleier", "7 bleier"]);
  });

  it.each<[Diaper["kind"][], string]>([
    [["wet", "wet", "dirty", "wet"], "4 bleier · 3 våte, 1 skitten"],
    [["wet"], "1 bleie · 1 våt"],
    [["dirty", "dirty"], "2 bleier · 2 skitne"],
    [["both", "wet", "dirty"], "3 bleier · 1 våt, 1 skitten, 1 begge"],
    [["both", "both"], "2 bleier · 2 begge"],
    [[], "0 bleier"],
  ])("%j -> %s", (kinds, text) => {
    expect(daySummary(kinds.map((kind) => ({ kind })))).toBe(text);
  });

  it("finds the kind of the last diaper in the window, else null", () => {
    expect(lastDiaperKind(week.diapers, at(12, 12, 15))).toBe("both");
    expect(lastDiaperKind(week.diapers, at(1, 12, 0))).toBeNull();
  });
});

describe("toCreatePayload", () => {
  const now = local(12, 14, 30, 20);

  it("an untouched time is the tap instant; wet sends colour and consistency as null and no comment", () => {
    const result = toCreatePayload({ ...emptyDiaperForm(), kind: "wet" }, { now, dato: null });
    expect(result).toEqual({
      ok: true,
      body: { changed_at: now.toISOString(), kind: "wet", colour: null, consistency: null, comment: null },
    });
  });

  it("a dirty diaper carries its colour, consistency and trimmed comment", () => {
    const state = { ...emptyDiaperForm(), time: "09:05", kind: "dirty" as const, colour: "brown" as const, consistency: "soft" as const, comment: "  Litt sår  " };
    const result = toCreatePayload(state, { now, dato: null });
    expect(result).toEqual({
      ok: true,
      body: { changed_at: at(12, 9, 5), kind: "dirty", colour: "brown", consistency: "soft", comment: "Litt sår" },
    });
  });

  it("a typed time later than now is yesterday's; with dato it is on that day", () => {
    const later = toCreatePayload({ ...emptyDiaperForm(), time: "20:00", kind: "wet" }, { now, dato: null });
    expect(later.ok && later.body.changed_at).toBe(at(11, 20, 0));
    const pinned = toCreatePayload({ ...emptyDiaperForm(), time: "20:00", kind: "wet" }, { now, dato: "2026-12-09" });
    expect(pinned.ok && pinned.body.changed_at).toBe(at(9, 20, 0));
  });

  it("asks for the kind, a time on a past day, and a comment of at most 500 characters", () => {
    expect(toCreatePayload(emptyDiaperForm(), { now, dato: "2026-12-09" })).toEqual({
      ok: false,
      errors: { changed_at: "Skriv inn et klokkeslett, for eksempel 08:30.", kind: "Velg våt, skitten eller begge." },
    });
    const long = toCreatePayload({ ...emptyDiaperForm(), kind: "wet", comment: "x".repeat(501) }, { now, dato: null });
    expect(long).toEqual({ ok: false, errors: { comment: "Kommentaren kan være høyst 500 tegn." } });
  });

  it("switching to wet clears colour and consistency; dirty and both keep them", () => {
    const dirty = { ...emptyDiaperForm(), kind: "dirty" as const, colour: "green" as const, consistency: "firm" as const };
    expect(withKind(dirty, "wet")).toMatchObject({ kind: "wet", colour: null, consistency: null });
    expect(withKind(dirty, "both")).toMatchObject({ kind: "both", colour: "green", consistency: "firm" });
  });

  it("maps server field errors to the form and flags the rest for a banner", () => {
    expect(serverFieldErrors(new ApiError(422, "in_future", "x", { changed_at: "Is in the future" }), "wet")).toEqual({
      errors: { changed_at: "Tidspunktet kan ikke være frem i tid." },
      unmapped: false,
    });
    expect(serverFieldErrors(new ApiError(422, "validation_error", "x", { comment: "too long", body: "bad" }), "wet")).toEqual({
      errors: { comment: "Kommentaren kan være høyst 500 tegn." },
      unmapped: true,
    });
    expect(serverFieldErrors(new ApiError(422, "validation_error", "x"), null).unmapped).toBe(true);
    // Colour and consistency are on the form only for dirty or both; else the banner says it.
    const colour = new ApiError(422, "validation_error", "x", { colour: "Only for dirty or both" });
    expect(serverFieldErrors(colour, "dirty")).toEqual({ errors: { colour: "Farge gjelder bare skitne bleier." }, unmapped: false });
    expect(serverFieldErrors(colour, "wet")).toEqual({ errors: {}, unmapped: true });
  });

  it("reads ?dato= only as a real day before today, and /bleier as a return path", () => {
    expect(parseDato("2026-12-10", local(12, 9, 0))).toBe("2026-12-10");
    for (const raw of ["2026-12-12", "2026-12-13", "2026-02-31", "12.12.2026", null]) expect(parseDato(raw, local(12, 9, 0))).toBeNull();
    expect(safeReturnPath("/bleier", "/oversikt")).toBe("/bleier");
    expect(safeReturnPath("https://example.com", "/bleier")).toBe("/bleier");
  });
});

describe("diapers on the board, the week and the day view (helpers)", () => {
  it("puts today's diapers among the other tiles by time, with the kind as the detail", () => {
    const entries = todayEntries(week, "2026-12-12");
    expect(entries.map((e) => e.id)).toEqual(["d1", "d2", "s1", "d3", "m1", "d4"]);
    const d2 = entries[1];
    expect(d2.role).toBe("diaper");
    expect(tileText(d2)).toEqual({ time: "09:00", role: "Bleie", detail: "skitten", more: null, srDetail: null });
    expect(tileText(entries[5]).detail).toBe("begge");
  });

  it("writes a day-view row with the kind, then colour, consistency and comment when set", () => {
    const [d1, d2, , , , d4] = todayEntries(week, "2026-12-12");
    const now = local(12, 14, 30);
    expect(entryRowText(d1, now)).toEqual({ time: "07:10", title: "Bleie · våt", detail: "" });
    expect(entryRowText(d2, now)).toEqual({ time: "09:00", title: "Bleie · skitten", detail: "brun · myk · Litt sår" });
    expect(entryRowText(d4, now)).toEqual({ time: "12:15", title: "Bleie · begge", detail: "gul" });
  });

  it("counts diapers in the day subline", () => {
    expect(daySubline(week, todayEntries(week, "2026-12-12"))).toBe("Søvn 45 min · 1 måltid · 4 bleier");
    const one = { ...empty, diapers: [diaper("d", at(12, 7, 0), "wet")] };
    expect(daySubline(one, todayEntries(one, "2026-12-12"))).toBe("Søvn 0 min · 0 måltider · 1 bleie");
  });

  it("draws diapers as droplets in the meal lane, in time order with the meals, and counts them", () => {
    const days = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
    const [fri, thu] = weekRows(week, days, local(12, 14, 30));
    expect(fri.totals).toBe("1 t 00 søvn · 1 mål · 2 bleier");
    expect(fri.marks.map((m) => [m.id, m.role])).toEqual([
      ["d-11a", "diaper"],
      ["d-11b", "diaper"],
      ["m-11", "bottle"],
    ]);
    // Same time: by id, so the order is stable.
    expect(fri.marks[1].at).toBe(fri.marks[2].at);
    expect(thu.totals).toBe("0 t 00 søvn · 0 mål · 0 bleier");
  });
});

// ------------------------------------------------------------------------- the Bleie tab

async function renderTab() {
  render(
    <QueryClientProvider client={client}>
      <BleiePage />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { level: 1, name: "Bleie" });
}

const lastCard = () => document.querySelector<HTMLElement>('[data-slot="last-diaper"]');

describe("Bleie tab", () => {
  it("shows the date, the one primary, the last diaper and today's count with its kinds", async () => {
    await renderTab();
    expect(screen.getByRole("heading", { level: 1, name: "Bleie" }).nextElementSibling?.textContent).toBe("Lørdag 12. desember");
    const primary = screen.getByRole("link", { name: "Nytt bleieskift" });
    expect(primary.getAttribute("href")).toBe("/bleier/ny");
    expect(primary.querySelector('[data-pictogram="plus"]')).not.toBeNull();
    await waitFor(() => expect(lastCard()).not.toBeNull());
    expect(lastCard()!.textContent).toContain("Siste bleie kl. 12:15");
    expect(lastCard()!.textContent).toContain("Begge · 2 t 15 min siden");
    expect(lastCard()!.querySelector('[data-pictogram="diaper"]')).not.toBeNull();
    const today = document.querySelector<HTMLElement>('[data-slot="diapers-today"]')!;
    expect(within(today).getByRole("heading", { name: "I dag" })).toBeTruthy();
    expect(today.textContent).toContain("4 bleier · 2 våte, 1 skitten, 1 begge");
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  });

  it("names the day of a last diaper before today, and says when none is logged today", async () => {
    server.state = { ...empty, last_diaper_changed_at: at(11, 8, 0), diapers: [diaper("d", at(11, 8, 0), "dirty")] };
    await renderTab();
    await waitFor(() => expect(lastCard()?.textContent).toContain("Siste bleie 11. des kl. 08:00"));
    expect(lastCard()!.textContent).toContain("Skitten · 1 dag siden");
    expect(screen.getByText("Ingen bleier logget i dag.")).toBeTruthy();
  });

  it("shows the dashed empty card when no diaper is logged at all", async () => {
    server.state = empty;
    await renderTab();
    await screen.findByText("Ingen bleier logget ennå.");
    expect(screen.getByText("Hvert bleieskift du logger havner her.")).toBeTruthy();
    expect(document.querySelector('[data-slot="empty-diapers"]')!.className).toContain("border-dashed");
    expect(lastCard()).toBeNull();
  });

  it("shows an error banner with Prøv igjen when the overview fails, and the primary still works", async () => {
    server.overview = () => apiError(500, "internal_error");
    await renderTab();
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke hentet siste bleie");
    expect(screen.getByRole("link", { name: "Nytt bleieskift" }).getAttribute("href")).toBe("/bleier/ny");
    server.overview = () => json(200, week);
    fireEvent.click(within(banner).getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(lastCard()).not.toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// ------------------------------------------------------------------------- /bleier/ny

async function renderForm(query: Record<string, string> = {}) {
  nav.pathname = "/bleier/ny";
  const page = await NewDiaperPage({ searchParams: Promise.resolve(query) });
  render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
  await screen.findByRole("button", { name: "Lagre bleieskift" });
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const group = (name: string) => screen.queryByRole("radiogroup", { name });
const subline = () => screen.getByRole("heading", { level: 1, name: "Nytt bleieskift" }).nextElementSibling?.textContent;
const helpOf = (el: Element) => {
  const id = el.getAttribute("aria-describedby");
  return id ? document.getElementById(id)?.textContent : undefined;
};

async function save(atTime?: Date) {
  if (atTime) vi.setSystemTime(atTime);
  fireEvent.click(screen.getByRole("button", { name: /Lagre bleieskift|Prøv igjen/ }));
  await act(async () => {});
}

describe("/bleier/ny", () => {
  it("opens with the date and time, Tid at now, the Type chips unselected and no detail chips", async () => {
    await renderForm();
    expect(subline()).toBe("Lørdag 12. desember · 14:30");
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe("/bleier");
    expect(input("Tid").value).toBe("14:30");
    const kinds = within(group("Type")!).getAllByRole("radio") as HTMLInputElement[];
    expect(kinds.map((r) => r.closest("label")!.textContent)).toEqual(["Våt", "Skitten", "Begge"]);
    expect(kinds.every((r) => !r.checked)).toBe(true);
    expect(group("Farge")).toBeNull();
    expect(group("Konsistens")).toBeNull();
    expect(input("Kommentar").maxLength).toBe(500);
  });

  it("shows Farge and Konsistens for Skitten and Begge, not for Våt", async () => {
    await renderForm();
    pick("Skitten");
    expect(within(group("Farge")!).getAllByRole("radio").map((r) => r.closest("label")!.textContent)).toEqual([
      "Gul",
      "Brun",
      "Grønn",
      "Svart",
      "Annen",
    ]);
    expect(within(group("Konsistens")!).getAllByRole("radio").map((r) => r.closest("label")!.textContent)).toEqual([
      "Rennende",
      "Myk",
      "Fast",
    ]);
    pick("Våt");
    expect(group("Farge")).toBeNull();
    pick("Begge");
    expect(group("Farge")).not.toBeNull();
    expect(group("Konsistens")).not.toBeNull();
  });

  it("a missing type is a field error on Type with focus on its first chip, and nothing is sent", async () => {
    await renderForm();
    await save();
    expect(posts()).toHaveLength(0);
    expect(group("Type")!.getAttribute("aria-invalid")).toBe("true");
    expect(helpOf(screen.getByRole("radio", { name: "Våt" }))).toBe("Velg våt, skitten eller begge.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Våt" })));
  });

  it("saves a dirty diaper with colour, consistency and comment, with a client id, then goes back and refetches the overview", async () => {
    await renderForm();
    await waitFor(() => expect(overviewCalls().length + 1).toBeGreaterThan(0));
    client.setQueryData(overviewKey("c1", "2026-12-12"), week);
    pick("Skitten");
    pick("Brun");
    pick("Myk");
    type("Kommentar", " Litt sår ");
    await save(local(12, 14, 30, 20));
    expect(posts()).toHaveLength(1);
    const { id, ...body } = posts()[0].body!;
    expect(id).toMatch(UUID_V4);
    expect(body).toEqual({ changed_at: local(12, 14, 30, 20).toISOString(), kind: "dirty", colour: "brown", consistency: "soft", comment: "Litt sår" });
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/bleier"));
    expect(client.getQueryState(overviewKey("c1", "2026-12-12"))?.isInvalidated).toBe(true);
  });

  it("switching from Skitten with a colour to Våt sends colour and consistency as null", async () => {
    await renderForm();
    pick("Skitten");
    pick("Grønn");
    pick("Rennende");
    pick("Våt");
    type("Tid", "08:15");
    await save();
    expect(posts()[0].body).toMatchObject({ changed_at: at(12, 8, 15), kind: "wet", colour: null, consistency: null, comment: null });
  });

  it("keeps the form on a network failure, resends the same id with Prøv igjen, and drops it on an edit", async () => {
    await renderForm();
    pick("Våt");
    server.post = () => {
      throw new TypeError("Failed to fetch");
    };
    await save(local(12, 14, 30, 20));
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke lagret");
    expect(banner.textContent).toContain("Skjemaet er tatt vare på. Sjekk nettet.");
    // The untouched time is frozen at what was sent.
    expect(input("Tid").value).toBe("14:30");
    server.post = () => apiError(503, "internal_error");
    await save(local(12, 14, 33));
    expect(screen.getByRole("button", { name: "Prøv igjen" })).toBeTruthy();
    const [first, second] = posts();
    expect(second.body).toEqual(first.body);

    // An edit makes a new entry: a new id, and the primary is "Lagre bleieskift" again.
    pick("Begge");
    expect(screen.queryByRole("alert")).toBeNull();
    server.post = ({ body }) => saved(body!);
    await save();
    const third = posts()[2];
    expect(third.body!.id).toMatch(UUID_V4);
    expect(third.body!.id).not.toBe(first.body!.id);
    expect(third.body!.kind).toBe("both");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/bleier"));
  });

  it("puts a server in_future on Tid and moves focus there", async () => {
    await renderForm();
    pick("Våt");
    server.post = () => apiError(422, "in_future", { changed_at: "Is in the future" });
    await save();
    expect(helpOf(input("Tid"))).toBe("Tidspunktet kan ikke være frem i tid.");
    await waitFor(() => expect(document.activeElement).toBe(input("Tid")));
    expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull();
  });

  it("puts a server 422 on the comment", async () => {
    await renderForm();
    pick("Våt");
    type("Kommentar", "Hei");
    server.post = () => apiError(422, "validation_error", { comment: "String should have at most 500 characters" });
    await save();
    expect(helpOf(input("Kommentar"))).toBe("Kommentaren kan være høyst 500 tegn.");
    await waitFor(() => expect(document.activeElement).toBe(input("Kommentar")));
  });

  it("logs on a past ?dato= day: the date in the subline, Tid empty and required, back to fra", async () => {
    await renderForm({ dato: "2026-12-10", fra: "/oversikt/2026-12-10" });
    expect(subline()).toBe("Torsdag 10. desember");
    expect(input("Tid").value).toBe("");
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe("/oversikt/2026-12-10");
    pick("Våt");
    await save();
    expect(posts()).toHaveLength(0);
    expect(helpOf(input("Tid"))).toBe("Skriv inn et klokkeslett, for eksempel 08:30.");
    type("Tid", "06:45");
    await save();
    expect(posts()[0].body!.changed_at).toBe(at(10, 6, 45));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt/2026-12-10"));
  });

  it("ignores a ?dato= that is today, in the future or not a date, and a foreign fra", async () => {
    await renderForm({ dato: "2026-12-14", fra: "https://example.com" });
    expect(subline()).toBe("Lørdag 12. desember · 14:30");
    expect(input("Tid").value).toBe("14:30");
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe("/bleier");
  });
});

// ------------------------------------------------------------------------- the board and the day view

describe("Oversikt with diapers", () => {
  it("shows diaper tiles in the band in time order and a Bleie add tile", async () => {
    nav.pathname = "/oversikt";
    render(
      <QueryClientProvider client={client}>
        <OverviewPage />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(document.querySelectorAll('[data-slot="day-tile"]').length).toBe(6));
    const tiles = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="day-tile"]'));
    expect(tiles.map((t) => t.dataset.role)).toEqual(["diaper", "diaper", "sleep", "diaper", "bottle", "diaper"]);
    expect(tiles[1].className).toContain("bg-diaper-fill");
    expect(tiles[1].textContent).toBe("09:00 Bleie skitten");
    expect(tiles[1].querySelector('[data-pictogram="diaper"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: "Legg til bleie" }).getAttribute("href")).toBe("/bleier/ny?fra=/oversikt");
    // Friday's row: two droplets and the meal in the meal lane, and the totals.
    const fri = document.querySelector<HTMLElement>('[data-slot="week-row"][data-day="2026-12-11"]')!;
    expect(fri.textContent).toContain("1 t 00 søvn · 1 mål · 2 bleier");
    const marks = Array.from(fri.querySelectorAll<HTMLElement>('[data-slot="week-mark"]'));
    expect(marks.map((m) => m.dataset.role)).toEqual(["diaper", "diaper", "bottle"]);
    expect(marks[0].className).toContain("rounded-[50%_0_50%_50%]");
    // The 13 px rule: each later mark's centre is pushed at least 13 px after the one before.
    expect(marks[1].style.left).toContain("13px");
    expect(marks[2].style.left).toContain("26px");
  });
});

describe("day view with diapers", () => {
  async function renderDay(dato: string) {
    nav.pathname = `/oversikt/${dato}`;
    const element = await DayPage({ params: Promise.resolve({ dato }) });
    render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
    await waitFor(() => expect(document.querySelectorAll('[data-slot="entry-row"]').length).toBeGreaterThan(0));
  }
  const row = (id: string) => document.querySelector<HTMLElement>(`[data-entry-id="${id}"]`);
  const title = () => screen.getByRole("heading", { level: 1 });

  it("lists diapers in time order with their details and counts them in the subline", async () => {
    await renderDay("2026-12-12");
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="entry-row"]'));
    expect(rows.map((r) => r.dataset.entryId)).toEqual(["d1", "d2", "s1", "d3", "m1", "d4"]);
    expect(row("d2")!.textContent).toContain("09:00Bleie · skittenbrun · myk · Litt sår");
    expect(row("d2")!.querySelector("div")!.className).toContain("bg-diaper-fill");
    expect(title().nextElementSibling?.textContent).toBe("Søvn 45 min · 1 måltid · 4 bleier");
  });

  it("deletes a diaper through the diaper endpoint after the confirmation, and moves the last diaper back", async () => {
    await renderDay("2026-12-12");
    server.overview = () => new Promise<Response>(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Slett bleie kl. 12:15" }));
    const confirm = screen.getByRole("group", { name: "Slette bleie kl. 12:15?" });
    expect(confirm.textContent).toContain("Kan ikke angres.");
    fireEvent.click(within(confirm).getByRole("button", { name: "Slett" }));
    await waitFor(() => expect(calls.find((c) => c.method === "DELETE")?.url).toBe("/api/children/c1/diapers/d4"));
    await waitFor(() => expect(row("d4")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(title()));
    expect(title().nextElementSibling?.textContent).toBe("Søvn 45 min · 1 måltid · 3 bleier");
    expect(client.getQueryData<Overview>(overviewKey("c1", "2026-12-12"))?.last_diaper_changed_at).toBe(at(12, 11, 40));
  });

  it("keeps the row with a banner when the delete fails on the network", async () => {
    await renderDay("2026-12-12");
    server.del = () => {
      throw new TypeError("Failed to fetch");
    };
    fireEvent.click(screen.getByRole("button", { name: "Slett bleie kl. 07:10" }));
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke slettet bleien");
    expect(banner.textContent).toContain("Bleien er ikke slettet. Sjekk nettet og prøv igjen.");
    expect(row("d1")).not.toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Slett bleie kl. 07:10" })));
  });

  it("offers Bleie as the third button on an empty day, logging on that day and coming back", async () => {
    nav.pathname = "/oversikt/2026-12-08";
    const element = await DayPage({ params: Promise.resolve({ dato: "2026-12-08" }) });
    render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
    await screen.findByText("Ingen hendelser denne dagen.");
    expect(screen.getByText("Du kan legge inn søvn, måltider og bleier i ettertid.")).toBeTruthy();
    const card = document.querySelector<HTMLElement>('[data-slot="empty-day"]')!;
    const links = within(card).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Søvn", "Måltid", "Bleie"]);
    expect(links[2].getAttribute("href")).toBe("/bleier/ny?dato=2026-12-08&fra=/oversikt/2026-12-08");
    expect(links[2].querySelector('[data-pictogram="diaper"]')).not.toBeNull();
  });
});
