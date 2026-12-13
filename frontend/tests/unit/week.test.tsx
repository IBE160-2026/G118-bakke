// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/oversikt", useRouter: () => ({ replace: vi.fn(), back: vi.fn() }) }));

import OverviewPage from "@/app/(app)/oversikt/page";
import { axisOffset, formatHoursMinutes, formatWeekRowDay, sevenDayWindow } from "@/lib/time";
import type { Meal, Overview, Sleep } from "@/modules/overview/api";
import { bandCss, dayHref, markCentresPx, markTerms, termsCss, weekIsEmpty, weekRows } from "@/modules/overview/week";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string) => json(status, { error: { code, message: code } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const empty: Overview = { open_sleep: null, last_sleep_ended_at: null, last_meal_started_at: null, last_diaper_changed_at: null, diapers: [], sleeps: [], meals: [] };

const local = (d: number, h: number, m: number, month = 11) => new Date(2026, month, d, h, m);
const at = (d: number, h: number, m: number) => local(d, h, m).toISOString();
const sleep = (id: string, start: string, end: string | null, minutes: number | null = null): Sleep => ({
  id,
  started_at: start,
  ended_at: end,
  quality: "calm",
  duration_minutes: minutes,
});
const meal = (id: string, start: string, meal_type: Meal["meal_type"]): Meal => ({
  id,
  started_at: start,
  ended_at: null,
  duration_minutes: meal_type === "breastfeeding" ? 12 : null,
  side: null,
  amount_ml: meal_type === "bottle" ? 150 : null,
  bottle_subtype: null,
  items: [],
  meal_type,
});

const NOW = local(12, 14, 30); // Saturday 12 December (the generator's demo day)
const DAYS = sevenDayWindow("2026-12-12").days;
const AXIS = 310; // generator axis at 390 px: x 30 -> 340
const WIDE_AXIS = 560; // a 640 px column: 640 - 32 - 14 - 34

/** Fri 11: a nap, three meals within ten minutes and the 22:40 -> 03:15 night; Thu 10 one bottle; Sun 6 empty. */
const week: Overview = {
  open_sleep: null,
  last_sleep_ended_at: at(12, 3, 15),
  last_meal_started_at: at(11, 17, 40), last_diaper_changed_at: null, diapers: [],
  sleeps: [
    sleep("fri-nap", at(11, 9, 10), at(11, 10, 5), 55),
    sleep("fri-night", at(11, 22, 40), at(12, 3, 15), 275),
    sleep("thu-early", at(10, 4, 0), at(10, 5, 30), 90),
    sleep("wed-long", at(9, 19, 30), at(10, 6, 10), 640),
    sleep("tue-short", at(8, 13, 0), at(8, 13, 10), 10),
    sleep("sat-nap", at(12, 9, 30), at(12, 10, 15), 45),
  ],
  meals: [
    meal("fri-b", at(11, 17, 40), "solids"),
    meal("fri-a", at(11, 17, 35), "bottle"),
    meal("fri-c", at(11, 17, 45), "breastfeeding"),
    meal("thu-early-bottle", at(10, 4, 30), "bottle"),
    meal("mon", at(7, 8, 20), "solids"),
    meal("sat", at(12, 8, 0), "solids"),
  ],
};

// ------------------------------------------------------------------------- lib/time.ts

describe("axisOffset", () => {
  it.each<[string, string, Date, number]>([
    ["06:00 is the left edge", "2026-12-11", local(11, 6, 0), 0],
    ["18:00 is the middle", "2026-12-11", local(11, 18, 0), 0.5],
    ["a night sleep starting 22:40", "2026-12-11", local(11, 22, 40), 1000 / 1440],
    ["… waking 03:15 the next day, on the same row", "2026-12-11", local(12, 3, 15), 1275 / 1440],
    ["before 06:00 clamps to the left of its own day", "2026-12-11", local(11, 4, 30), 0],
    ["past the next 06:00 clamps to the right", "2026-12-11", local(12, 6, 10), 1],
    ["the next 06:00 is the right edge", "2026-12-11", local(12, 6, 0), 1],
  ])("%s", (_name, day, t, expected) => {
    expect(axisOffset(day, t)).toBeCloseTo(expected, 10);
    expect(axisOffset(day, t.toISOString())).toBeCloseTo(expected, 10);
  });

  it("returns 0 for an unreadable instant", () => {
    expect(axisOffset("2026-12-11", "not a time")).toBe(0);
  });

  // Europe/Oslo: summer time starts 29 March 2026 at 02:00 and ends 25 October 2026 at 03:00.
  it("divides by 23 hours on the 06→06 day that loses an hour (28 -> 29 March)", () => {
    const day = "2026-03-28";
    expect(axisOffset(day, local(28, 18, 0, 2))).toBeCloseTo(12 / 23, 10);
    // 22:40 -> 03:15 is 3 h 35 min of real sleep across the jump.
    const start = axisOffset(day, local(28, 22, 40, 2));
    const end = axisOffset(day, local(29, 3, 15, 2));
    expect(start).toBeCloseTo((16 + 40 / 60) / 23, 10);
    expect(end).toBeCloseTo((20 + 15 / 60) / 23, 10);
    expect((end - start) * 23 * 60).toBeCloseTo(215, 6);
    expect(axisOffset(day, local(29, 6, 0, 2))).toBe(1);
  });

  it("divides by 25 hours on the 06→06 day that gains an hour (24 -> 25 October)", () => {
    const day = "2026-10-24";
    expect(axisOffset(day, local(24, 18, 30, 9))).toBeCloseTo(12.5 / 25, 10);
    // 22:40 -> 03:15 is 5 h 35 min of real sleep across the repeated hour.
    const start = axisOffset(day, local(24, 22, 40, 9));
    const end = axisOffset(day, local(25, 3, 15, 9));
    expect((end - start) * 25 * 60).toBeCloseTo(335, 6);
    expect(axisOffset(day, local(25, 6, 0, 9))).toBe(1);
  });

  it("keeps the DST dates themselves at 24 hours and clamps their early hours", () => {
    expect(axisOffset("2026-03-29", local(29, 18, 0, 2))).toBeCloseTo(0.5, 10);
    expect(axisOffset("2026-03-29", local(29, 3, 30, 2))).toBe(0);
    expect(axisOffset("2026-10-25", local(25, 18, 0, 9))).toBeCloseTo(0.5, 10);
    expect(axisOffset("2026-10-25", new Date("2026-10-25T01:30:00Z"))).toBe(0); // 02:30 the second time
  });
});

describe("week row text", () => {
  it.each([
    ["2026-12-11", "Fre 11."],
    ["2026-12-06", "Søn 6."],
    ["2026-12-07", "Man 7."],
    ["2026-03-29", "Søn 29."],
  ])("labels %s as %s", (day, label) => {
    expect(formatWeekRowDay(day)).toBe(label);
  });

  it.each([
    [0, "0 t 00"],
    [55, "0 t 55"],
    [710, "11 t 50"],
    [600, "10 t 00"],
  ])("writes %i minutes as %s", (minutes, text) => {
    expect(formatHoursMinutes(minutes)).toBe(text);
  });
});

// ------------------------------------------------------------------------- modules/overview/week.ts

describe("weekRows", () => {
  const rows = weekRows(week, DAYS, NOW);
  const row = (day: string) => rows.find((r) => r.day === day)!;

  it("has one row for each of the 6 days before today, newest first", () => {
    expect(rows.map((r) => r.label)).toEqual(["Fre 11.", "Tor 10.", "Ons 9.", "Tir 8.", "Man 7.", "Søn 6."]);
    expect(rows.map((r) => r.day)).toEqual(DAYS.slice(0, 6).reverse());
    expect(dayHref("2026-12-11")).toBe("/oversikt/2026-12-11");
  });

  it("sums the server's durations and counts meals; an empty day has zero totals", () => {
    expect(row("2026-12-11").totals).toBe("5 t 30 søvn · 3 mål · 0 bleier");
    expect(row("2026-12-10").totals).toBe("1 t 30 søvn · 1 mål · 0 bleier");
    expect(row("2026-12-06").totals).toBe("0 t 00 søvn · 0 mål · 0 bleier");
    expect(row("2026-12-06").bands).toEqual([]);
    expect(row("2026-12-06").marks).toEqual([]);
  });

  it("draws the 22:40 -> 03:15 night whole under the day it started, and nothing of today", () => {
    const night = row("2026-12-11").bands.find((b) => b.id === "fri-night")!;
    expect(night.left).toBeCloseTo(1000 / 1440, 10);
    expect(night.right).toBeCloseTo(1275 / 1440, 10);
    expect(rows.flatMap((r) => r.bands.map((b) => b.id))).not.toContain("sat-nap");
    expect(rows.flatMap((r) => r.marks.map((m) => m.id))).not.toContain("sat");
  });

  it("clamps an entry before 06:00 to the left and a sleep past the next 06:00 to the right", () => {
    expect(row("2026-12-10").bands[0]).toMatchObject({ id: "thu-early", left: 0, right: 0 });
    expect(row("2026-12-10").marks[0]).toMatchObject({ id: "thu-early-bottle", at: 0 });
    expect(row("2026-12-09").bands[0].right).toBe(1);
  });

  it("breaks a tie in start time by id, whatever order the server sends", () => {
    const tie = {
      ...empty,
      meals: [meal("b", at(11, 12, 0), "solids"), meal("a", at(11, 12, 0), "bottle")],
      sleeps: [sleep("y", at(11, 13, 0), at(11, 14, 0), 60), sleep("x", at(11, 13, 0), at(11, 13, 30), 30)],
    };
    const fri = weekRows(tie, DAYS, NOW).find((r) => r.day === "2026-12-11")!;
    expect(fri.marks.map((m) => m.id)).toEqual(["a", "b"]);
    expect(fri.bands.map((b) => b.id)).toEqual(["x", "y"]);
  });

  it("orders marks by start with their roles", () => {
    expect(row("2026-12-11").marks.map((m) => [m.id, m.role])).toEqual([
      ["fri-a", "bottle"],
      ["fri-b", "solids"],
      ["fri-c", "breastfeeding"],
    ]);
  });

  it("draws a still-open sleep from an earlier day up to now, live, outside the total", () => {
    const open = { ...week, open_sleep: sleep("open", at(11, 19, 30), null) };
    const fri = weekRows(open, DAYS, NOW).find((r) => r.day === "2026-12-11")!;
    expect(fri.bands.at(-1)).toMatchObject({ id: "open", live: true, right: 1 });
    expect(fri.totals).toBe("5 t 30 søvn · 3 mål · 0 bleier");
    const evening = weekRows(open, DAYS, local(11, 21, 30)).find((r) => r.day === "2026-12-11")!;
    expect(evening.bands.at(-1)!.right).toBeCloseTo(15.5 / 24, 10);
  });

  it("never shows the open sleep twice if it is also in sleeps[]", () => {
    const open = sleep("open", at(11, 19, 30), null);
    const both = { ...empty, open_sleep: open, sleeps: [open, { ...open, ended_at: at(11, 20, 0), duration_minutes: 30 }] };
    const fri = weekRows(both, DAYS, NOW).find((r) => r.day === "2026-12-11")!;
    expect(fri.bands.map((b) => b.id)).toEqual(["open"]);
    expect(fri.totals).toBe("0 t 00 søvn · 0 mål · 0 bleier");
  });

  it("is empty only when none of the 6 days has an entry", () => {
    expect(weekIsEmpty(rows)).toBe(false);
    expect(weekIsEmpty(weekRows(empty, DAYS, NOW))).toBe(true);
    // Entries only today: the week itself has nothing yet.
    expect(weekIsEmpty(weekRows({ ...empty, meals: [meal("sat", at(12, 8, 0), "solids")] }, DAYS, NOW))).toBe(true);
    expect(weekIsEmpty(weekRows({ ...empty, open_sleep: sleep("o", at(11, 19, 30), null) }, DAYS, NOW))).toBe(false);
  });
});

/** The generator's loop: centre = max(own x, previous centre + 13). */
function generatorCentres(fractions: number[], width: number): number[] {
  let last = -99;
  return fractions.map((f) => (last = Math.max(f * width, last + 13)));
}

describe("mark spacing", () => {
  const close = [10 / 24, 10 / 24, (10 + 5 / 60) / 24, (10 + 10 / 60) / 24, 14 / 24, (14 + 2 / 60) / 24, 23.9 / 24];

  it.each([AXIS, WIDE_AXIS, 280])("matches the generator's push rule on a %i px axis", (width) => {
    const centres = markCentresPx(close, width);
    expect(centres).toEqual(generatorCentres(close, width).map((c) => expect.closeTo(c, 9)));
    for (let i = 1; i < centres.length; i++) expect(centres[i] - centres[i - 1]).toBeGreaterThanOrEqual(13 - 1e-9);
  });

  it("leaves marks that are far apart where they are", () => {
    expect(markCentresPx([0.1, 0.5, 0.9], AXIS)).toEqual([31, 155, 279].map((c) => expect.closeTo(c, 9)));
  });

  it("writes the rule as CSS that needs no measuring", () => {
    const terms = markTerms([0.25, 0.25, 0.5]);
    expect(terms[0]).toEqual([[0.25, 0]]);
    expect(terms[1]).toEqual([[0.25, 13]]);
    expect(termsCss(terms[0])).toBe("25%");
    expect(termsCss(terms[2])).toBe("max(calc(25% + 26px), 50%)");
  });
});

describe("bandCss", () => {
  const evaluate = (css: { left: string; width: string }, width: number) => {
    const n = (s: string) => (Number(s.replace("%", "")) / 100) * width;
    const m = /^min\(max\(([\d.]+%), 20px\), ([\d.]+%)\)$/.exec(css.width)!;
    return { left: n(css.left), width: Math.min(Math.max(n(m[1]), 20), n(m[2])) };
  };

  it("is as long as the sleep, scaled with the axis", () => {
    const night = { left: 1000 / 1440, right: 1275 / 1440 };
    expect(evaluate(bandCss(night), AXIS).width).toBeCloseTo((275 / 1440) * AXIS, 3);
    expect(evaluate(bandCss(night), WIDE_AXIS).width).toBeCloseTo((275 / 1440) * WIDE_AXIS, 3);
  });

  it("is at least 20 px for a short nap at any width", () => {
    const nap = { left: 7 / 24, right: (7 + 10 / 60) / 24 };
    expect(evaluate(bandCss(nap), AXIS).width).toBe(20);
    expect(evaluate(bandCss(nap), WIDE_AXIS).width).toBe(20);
  });

  it("never runs past the right edge", () => {
    const late = { left: 1, right: 1 };
    expect(evaluate(bandCss(late), AXIS)).toEqual({ left: AXIS, width: 0 });
    const nearEnd = { left: 0.99, right: 0.995 };
    const placed = evaluate(bandCss(nearEnd), AXIS);
    expect(placed.left + placed.width).toBeCloseTo(AXIS, 6);
  });
});

// ------------------------------------------------------------------------- the board

type Call = { url: string; method: string };
let server: { overview: () => Response | Promise<Response> };
let calls: Call[];
let client: QueryClient;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  window.sessionStorage.clear();
  calls = [];
  server = { overview: () => json(200, week) };
  vi.stubGlobal("location", { ...window.location, pathname: "/oversikt", assign: vi.fn() });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET" });
      if (url === "/api/children") return json(200, [emma]);
      if (url.startsWith("/api/children/c1/overview")) return server.overview();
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

const section = () => document.querySelector<HTMLElement>('[data-slot="week"]');
const weekRowLinks = () => Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-slot="week-row"]'));
const rowOf = (day: string) => document.querySelector<HTMLElement>(`[data-slot="week-row"][data-day="${day}"]`)!;
const cls = (el: Element) => el.getAttribute("class") ?? "";
/** A CSS value as the DOM reads it back (jsdom folds `calc()` inside `max()`). */
const norm = (prop: "left" | "width", value: string) => {
  const probe = document.createElement("span");
  probe.style[prop] = value;
  return probe.style[prop];
};

async function loadedWeek() {
  renderBoard();
  await waitFor(() => expect(section()).not.toBeNull());
}

describe("Siste 7 dager (screen 02)", () => {
  it("follows the add row: heading, the legend on its own line, then six rows newest first", async () => {
    await loadedWeek();
    const heading = within(section()!).getByRole("heading", { level: 2, name: "Siste 7 dager" });
    const addRow = screen.getByRole("heading", { name: "Legg til" });
    expect(addRow.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const legend = section()!.querySelector('[data-slot="week-legend"]')!;
    expect(legend.getAttribute("aria-hidden")).toBe("true");
    expect(heading.nextElementSibling).toBe(legend);
    expect(Array.from(legend.querySelectorAll("li")).map((li) => li.textContent)).toEqual(["søvn", "amming", "flaske", "fast føde", "bleie"]);
    // Each legend mark is centred in a slot as wide as the mark: 18 px for the sleep band, 12 px
    // for the others, so the five items fit on one line at 360 px.
    for (const mark of legend.querySelectorAll('[data-slot="week-mark"]')) {
      const slot = mark.getAttribute("data-role") === "sleep" ? "w-[18px]" : "w-3";
      expect(mark.parentElement!.classList.contains(slot)).toBe(true);
      expect(mark.parentElement!.classList.contains("justify-center")).toBe(true);
    }
    expect(Array.from(legend.querySelectorAll('[data-slot="week-mark"]')).map((m) => m.getAttribute("data-role"))).toEqual([
      "sleep",
      "breastfeeding",
      "bottle",
      "solids",
      "diaper",
    ]);

    expect(weekRowLinks().map((a) => a.textContent)).toEqual([
      "Fre 11. 5 t 30 søvn · 3 mål · 0 bleier",
      "Tor 10. 1 t 30 søvn · 1 mål · 0 bleier",
      "Ons 9. 10 t 40 søvn · 0 mål · 0 bleier",
      "Tir 8. 0 t 10 søvn · 0 mål · 0 bleier",
      "Man 7. 0 t 00 søvn · 1 mål · 0 bleier",
      "Søn 6. 0 t 00 søvn · 0 mål · 0 bleier",
    ]);
    expect(weekRowLinks().map((a) => a.getAttribute("href"))).toEqual([
      "/oversikt/2026-12-11",
      "/oversikt/2026-12-10",
      "/oversikt/2026-12-09",
      "/oversikt/2026-12-08",
      "/oversikt/2026-12-07",
      "/oversikt/2026-12-06",
    ]);
    expect(screen.getByRole("link", { name: "Fre 11. 5 t 30 søvn · 3 mål · 0 bleier" })).toBe(rowOf("2026-12-11"));
  });

  it("draws rows with the generator's geometry: 56 px white row, chevron, track, bands and marks", async () => {
    await loadedWeek();
    const fri = rowOf("2026-12-11");
    expect(cls(fri)).toEqual(expect.stringContaining("h-(--week-row-height)"));
    expect(cls(fri)).toEqual(expect.stringContaining("rounded-(--week-row-rounded)"));
    expect(cls(fri)).toEqual(expect.stringContaining("bg-surface"));
    expect(cls(fri)).toEqual(expect.stringContaining("overflow-hidden"));
    expect(fri.querySelector('[data-pictogram="chevron"]')?.getAttribute("width")).toBe("20");
    expect(within(fri).getByText("Fre 11.").className).toEqual(expect.stringContaining("text-[13px]"));
    expect(within(fri).getByText(/søvn ·/).className).toEqual(expect.stringContaining("text-caption"));

    const axis = fri.querySelector<HTMLElement>('[data-slot="week-axis"]')!;
    expect(axis.getAttribute("aria-hidden")).toBe("true");
    expect(cls(axis)).toEqual(expect.stringContaining("left-[14px]"));
    expect(cls(axis)).toEqual(expect.stringContaining("right-[34px]"));
    const track = axis.querySelector('[data-slot="week-track"]')!;
    for (const c of ["top-[42px]", "h-2", "rounded-[3px]", "bg-quiet-lilac", "inset-x-0"]) expect(track.classList.contains(c)).toBe(true);

    const bands = Array.from(axis.querySelectorAll<HTMLElement>('[data-slot="week-sleep"]'));
    expect(bands).toHaveLength(2);
    for (const band of bands) {
      expect(cls(band)).toEqual(expect.stringContaining("bg-sleep-fill"));
      expect(cls(band)).toEqual(expect.stringContaining("border-sleep-ink"));
      expect(cls(band)).toEqual(expect.stringContaining("border-[1.2px]"));
      expect(cls(band)).toEqual(expect.stringContaining("h-2.5"));
      expect(cls(band)).toEqual(expect.stringContaining("top-[41px]"));
      expect(cls(band)).not.toContain("border-dashed");
    }
    // The night: 22:40 on the 06→06 axis, 275 minutes long.
    const night = bandCss({ left: 1000 / 1440, right: 1275 / 1440 });
    expect(bands[1].style.left).toBe(norm("left", night.left));
    expect(bands[1].style.width).toBe(norm("width", night.width));
    expect(bands[1].style.width).toMatch(/^min\(max\([\d.]+%, 20px\), [\d.]+%\)$/);

    const marks = Array.from(axis.querySelectorAll<HTMLElement>('[data-slot="week-mark"]'));
    expect(marks.map((m) => m.dataset.role)).toEqual(["bottle", "solids", "breastfeeding"]);
    expect(cls(marks[0])).toEqual(expect.stringContaining("h-3.5 w-[7px]"));
    expect(cls(marks[1])).toEqual(expect.stringContaining("size-2.5 rounded-[1.5px]"));
    expect(cls(marks[2])).toEqual(expect.stringContaining("size-2.5 rounded-full"));
    for (const m of marks) {
      expect(cls(m)).toEqual(expect.stringContaining("border-[1.5px]"));
      expect(cls(m)).toEqual(expect.stringContaining("top-[33px]"));
    }
    expect(cls(marks[0])).toEqual(expect.stringContaining("border-bottle-ink"));
    // 17:35, 17:40, 17:45 sit 5 minutes apart: pushed so the centres stay 13 px apart.
    const fractions = [11 + 35 / 60, 11 + 40 / 60, 11 + 45 / 60].map((h) => h / 24);
    expect(marks.map((m) => m.style.left)).toEqual(markTerms(fractions).map((t) => norm("left", termsCss(t))));
    expect(marks[2].style.left).toMatch(/^max\(/);
  });

  it("clamps early entries to the left and a long night to the right", async () => {
    await loadedWeek();
    const thu = rowOf("2026-12-10");
    expect(thu.querySelector<HTMLElement>('[data-slot="week-sleep"]')!.style.left).toBe("0%");
    expect(thu.querySelector<HTMLElement>('[data-slot="week-mark"]')!.style.left).toBe("0%");
    const wed = rowOf("2026-12-09").querySelector<HTMLElement>('[data-slot="week-sleep"]')!;
    expect(wed.style.width).toBe(norm("width", bandCss({ left: 13.5 / 24, right: 1 }).width));
  });

  it("shows an empty day inside a filled week as an empty row with zero totals", async () => {
    await loadedWeek();
    const sun = rowOf("2026-12-06");
    expect(sun.textContent).toBe("Søn 6. 0 t 00 søvn · 0 mål · 0 bleier");
    expect(sun.querySelector('[data-slot="week-track"]')).not.toBeNull();
    expect(sun.querySelectorAll('[data-slot="week-sleep"], [data-slot="week-mark"]')).toHaveLength(0);
  });

  it("draws a sleep still running from an earlier day with the dashed provisional edge", async () => {
    server.overview = () => json(200, { ...week, open_sleep: sleep("open", at(11, 23, 50), null) });
    await loadedWeek();
    const live = rowOf("2026-12-11").querySelector<HTMLElement>('[data-slot="week-sleep"][data-live="true"]')!;
    expect(cls(live)).toEqual(expect.stringContaining("border-dashed"));
    expect(rowOf("2026-12-11").textContent).toBe("Fre 11. 5 t 30 søvn · 3 mål · 0 bleier");
  });

  it("spans the full column, outside the 480 px form block", async () => {
    await loadedWeek();
    const slot = section()!.parentElement!;
    expect(cls(slot)).toEqual(expect.stringContaining("w-full"));
    expect(slot.closest('[class*="max-w-[calc(480px"]')).toBeNull();
    expect(cls(section()!.querySelector("ul:not([data-slot])")!)).toEqual(expect.stringContaining("px-gutter"));
  });
});

describe("empty week (screen 03)", () => {
  it("shows the card instead of rows and legend", async () => {
    server.overview = () => json(200, empty);
    await loadedWeek();
    const card = section()!.querySelector('[data-slot="week-empty"]')!;
    expect(card.textContent).toBe("Uka fylles opp etter hvert som du logger.Hver dag får sin egen rad på en klokkeakse.");
    expect(card.classList.contains("rounded-card-lg")).toBe(true);
    expect(cls(card)).toEqual(expect.stringContaining("min-h-[120px]"));
    expect(section()!.querySelector('[data-slot="week-legend"]')).toBeNull();
    expect(weekRowLinks()).toHaveLength(0);
  });
});

describe("without overview data", () => {
  it("shows no week while loading", async () => {
    server.overview = () => new Promise<Response>(() => {});
    renderBoard();
    await screen.findByRole("heading", { name: "Emma" });
    await waitFor(() => expect(calls.filter((c) => c.url.includes("/overview"))).toHaveLength(1));
    expect(section()).toBeNull();
  });

  it("shows no week when the load fails (the board's banner speaks)", async () => {
    server.overview = () => apiError(500, "internal_error");
    renderBoard();
    await screen.findByRole("alert");
    expect(section()).toBeNull();
  });

  it("keeps the rows when a background refetch fails", async () => {
    await loadedWeek();
    server.overview = () => apiError(500, "internal_error");
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(calls.filter((c) => c.url.includes("/overview"))).toHaveLength(2));
    await act(async () => {});
    expect(weekRowLinks()).toHaveLength(6);
  });
});
