// @vitest-environment jsdom
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/mat", useRouter: () => ({ replace: vi.fn(), back: vi.fn() }) }));

import MatPage from "@/app/(app)/mat/page";
import { MEAL_NEW_PATH } from "@/lib/routes";
import { foodCountLabel, isNew, lastMealType, timesLabel } from "@/modules/meals/components/MealsScreen";
import { foodsKey } from "@/modules/meals/hooks";
import { invalidateAfterWrite } from "@/modules/overview/hooks";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string) => json(status, { error: { code, message: code } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };

type Handler = () => Response | Promise<Response>;

let server: { overview: Handler; foods: Handler };
let calls: string[];
let client: QueryClient;

const local = (d: number, h: number, m: number, month = 11, year = 2026) => new Date(year, month, d, h, m);
const at = (d: number, h: number, m: number, month = 11, year = 2026) => local(d, h, m, month, year).toISOString();
const meal = (id: string, meal_type: string, started_at: string) => ({
  id,
  meal_type,
  started_at,
  ended_at: null,
  duration_minutes: null,
  side: null,
  amount_ml: meal_type === "bottle" ? 120 : null,
  bottle_subtype: meal_type === "bottle" ? "formula" : null,
  items: [],
});
const overview = (last: string | null, meals: unknown[] = []) => ({
  open_sleep: null,
  last_sleep_ended_at: null,
  last_meal_started_at: last,
  sleeps: [],
  meals,
});
const food = (id: string, name: string, first_logged_at: string, times_logged = 1) => ({ id, name, first_logged_at, times_logged });
const foodCalls = () => calls.filter((url) => url.endsWith("/foods"));

async function renderMat() {
  render(
    <QueryClientProvider client={client}>
      <MatPage />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Mat" });
}

const card = () => document.querySelector('[data-slot="last-meal"]') as HTMLElement | null;
const rows = () => Array.from(document.querySelectorAll('[data-slot="food-row"]')) as HTMLElement[];
const primaryLink = () => screen.getByRole("link", { name: "Nytt måltid" });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(13, 12, 0));
  calls = [];
  server = { overview: () => json(200, overview(null)), foods: () => json(200, []) };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      if (url === "/api/children") return json(200, [emma]);
      if (url.startsWith("/api/children/c1/overview")) return server.overview();
      if (url === "/api/children/c1/foods") return server.foods();
      return apiError(404, "not_found");
    }),
  );
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  cleanup();
  client.clear();
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Mat tab header", () => {
  it("has the date and 'Nytt måltid' as the only primary", async () => {
    await renderMat();
    expect(screen.getByRole("heading", { name: "Mat" }).nextElementSibling?.textContent).toBe("Søndag 13. desember");
    expect(primaryLink().getAttribute("href")).toBe(MEAL_NEW_PATH);
    expect(primaryLink().getAttribute("data-variant")).toBe("primary");
    await screen.findByText("Matkatalogen er tom.");
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  });
});

describe("last meal card", () => {
  it("shows today's last meal with its type, role square and time since", async () => {
    const last = at(13, 9, 55);
    server.overview = () => json(200, overview(last, [meal("m0", "bottle", at(13, 7, 0)), meal("m1", "solids", last)]));
    await renderMat();
    await waitFor(() => expect(card()).toBeTruthy());
    expect(card()!.textContent).toContain("Siste måltid kl. 09:55");
    expect(card()!.textContent).toContain("Fast føde · 2 t 5 min siden");
    const square = card()!.querySelector("[aria-hidden]")!;
    expect(square.className).toContain("bg-solids-fill");
    expect(square.querySelector('[data-pictogram="spoon"]')).toBeTruthy();
  });

  it("takes the last overview meal with that start when two start together", async () => {
    const last = at(13, 11, 30);
    const meals = [meal("a", "solids", last), meal("b", "breastfeeding", last)];
    expect(lastMealType(meals as never, last)).toBe("breastfeeding");
    server.overview = () => json(200, overview(last, meals));
    await renderMat();
    await waitFor(() => expect(card()?.textContent).toContain("Amming · 30 min siden"));
    expect(card()!.querySelector('[data-pictogram="breast"]')).toBeTruthy();
  });

  it("names the day when the last meal was not today", async () => {
    const last = at(11, 18, 0);
    server.overview = () => json(200, overview(last, [meal("m1", "bottle", last)]));
    await renderMat();
    await waitFor(() => expect(card()).toBeTruthy());
    expect(card()!.textContent).toContain("Siste måltid 11. des kl. 18:00");
    // 42 hours, but two local calendar days.
    expect(card()!.textContent).toContain("Flaske · 2 dager siden");
  });

  it("outside the window has no type and a Quiet Lilac clock square", async () => {
    server.overview = () => json(200, overview(at(1, 8, 0)));
    await renderMat();
    await waitFor(() => expect(card()).toBeTruthy());
    expect(card()!.textContent).toContain("Siste måltid 1. des kl. 08:00");
    expect(card()!.textContent).toContain("12 dager siden");
    expect(card()!.textContent).not.toContain("·");
    const square = card()!.querySelector("[aria-hidden]")!;
    expect(square.className).toContain("bg-quiet-lilac");
    expect(square.querySelector('[data-pictogram="clock"]')).toBeTruthy();
  });

  it("is absent when the child has no meal at all", async () => {
    await renderMat();
    await screen.findByText("Matkatalogen er tom.");
    expect(card()).toBeNull();
  });
});

describe("Food Catalog", () => {
  it("lists foods newest first with first date, count and the 'Ny' badge", async () => {
    server.foods = () =>
      json(200, [
        food("f1", "Søtpotet", at(11, 9, 0), 1),
        food("f2", "Banan", at(5, 8, 0), 3),
        food("f3", "Eple", at(20, 8, 0, 10, 2025), 12),
      ]);
    await renderMat();
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(screen.getByRole("heading", { name: "Matkatalog" }).nextElementSibling?.textContent).toBe(
      "3 matvarer · nyeste først",
    );
    const [first, second, third] = rows();
    expect(within(first).getByText("Søtpotet")).toBeTruthy();
    expect(within(first).getByText("Første gang 11. des")).toBeTruthy();
    expect(within(first).getByText("1 gang")).toBeTruthy();
    expect(within(first).getByText("Ny").className).toContain("bg-solids-fill");
    expect(within(second).getByText("Første gang 5. des")).toBeTruthy();
    expect(within(second).getByText("3 ganger")).toBeTruthy();
    expect(within(second).queryByText("Ny")).toBeNull();
    expect(within(third).getByText("Første gang 20. nov 2025")).toBeTruthy();
    expect(within(third).getByText("12 ganger")).toBeTruthy();
    expect(screen.queryByText("Matkatalogen er tom.")).toBeNull();
  });

  it("says '1 matvare' for one food", async () => {
    server.foods = () => json(200, [food("f1", "Banan", at(13, 8, 0))]);
    await renderMat();
    await screen.findByText("1 matvare · nyeste først");
    expect(foodCountLabel(1)).toBe("1 matvare · nyeste først");
    expect(timesLabel(1)).toBe("1 gang");
    expect(timesLabel(2)).toBe("2 ganger");
  });

  it("'Ny' is first logged inside the seven-day window: 2 days ago yes, 8 days ago no", () => {
    const week = { from: local(7, 0, 0).toISOString(), to: local(14, 0, 0).toISOString() };
    expect(isNew(food("a", "A", at(11, 12, 0)) as never, week)).toBe(true);
    expect(isNew(food("b", "B", at(5, 12, 0)) as never, week)).toBe(false);
    expect(isNew(food("c", "C", week.from) as never, week)).toBe(true);
    expect(isNew(food("d", "D", week.to) as never, week)).toBe(false);
  });

  it("with only bottles shows the last meal card and the empty card", async () => {
    const last = at(13, 10, 0);
    server.overview = () => json(200, overview(last, [meal("m1", "bottle", last)]));
    await renderMat();
    const empty = (await screen.findByText("Matkatalogen er tom.")).closest('[data-slot="empty-catalog"]')!;
    expect(empty.className).toContain("border-dashed");
    expect(empty.className).toContain("border-control-edge");
    expect(empty.className).toContain("rounded-card-lg");
    expect(empty.querySelector('[data-pictogram="spoon"]')).toBeTruthy();
    expect(
      screen.getByText("Hver ny matvare du logger under fast føde havner her, med datoen den ble smakt første gang."),
    ).toBeTruthy();
    expect(screen.queryByText(/nyeste først/)).toBeNull();
    await waitFor(() => expect(card()?.textContent).toContain("Flaske · 2 t siden"));
  });

  it("waits for the active child and uses the ['meals', child, 'foods'] key", async () => {
    await renderMat();
    await screen.findByText("Matkatalogen er tom.");
    expect(foodCalls()).toEqual(["/api/children/c1/foods"]);
    expect(calls.indexOf("/api/children")).toBeLessThan(calls.indexOf("/api/children/c1/foods"));
    expect(client.getQueryData(foodsKey("c1"))).toEqual([]);
    expect(foodsKey("c1")).toEqual(["meals", "c1", "foods"]);
  });

  it("refetches the catalog when the window regains focus", async () => {
    await renderMat();
    await screen.findByText("Matkatalogen er tom.");
    expect(foodCalls()).toHaveLength(1);
    server.foods = () => json(200, [food("f1", "Banan", at(13, 11, 0))]);
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(foodCalls()).toHaveLength(2));
    await waitFor(() => expect(rows()).toHaveLength(1));
  });

  it("is refetched after a meal write", async () => {
    await renderMat();
    await screen.findByText("Matkatalogen er tom.");
    server.foods = () => json(200, [food("f1", "Banan", at(13, 11, 0))]);
    await act(async () => {
      await invalidateAfterWrite(client, "meals", "c1");
    });
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(foodCalls()).toHaveLength(2);
  });
});

describe("read failures", () => {
  it.each([
    ["a network failure", () => Promise.reject(new TypeError("Failed to fetch")), "Fikk ikke kontakt. Sjekk nettet og prøv igjen."],
    ["a 500", () => apiError(500, "internal_error"), "Noe gikk galt hos oss. Prøv igjen om litt."],
  ])("foods: %s shows the catalog banner, 'Prøv igjen' refetches, 'Nytt måltid' still links", async (_, fail, line) => {
    server.foods = fail as Handler;
    const last = at(13, 10, 0);
    server.overview = () => json(200, overview(last, [meal("m1", "bottle", last)]));
    await renderMat();
    const banner = (await screen.findByText("Fikk ikke hentet matkatalogen")).closest('[role="alert"]') as HTMLElement;
    expect(within(banner).getByText(line)).toBeTruthy();
    expect(primaryLink().getAttribute("href")).toBe(MEAL_NEW_PATH);
    await waitFor(() => expect(card()).toBeTruthy());
    expect(screen.queryByText("Matkatalogen er tom.")).toBeNull();

    server.foods = () => json(200, [food("f1", "Banan", at(13, 8, 0))]);
    fireEvent.click(within(banner).getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.queryByText("Fikk ikke hentet matkatalogen")).toBeNull();
    expect(foodCalls()).toHaveLength(2);
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  });

  it("a 401 from either read shows no banner", async () => {
    vi.stubGlobal("location", { ...window.location, pathname: "/mat", assign: vi.fn() });
    server.foods = () => apiError(401, "unauthorized");
    server.overview = () => apiError(401, "unauthorized");
    await renderMat();
    await waitFor(() => expect(foodCalls()).toHaveLength(1));
    await waitFor(() => expect(client.getQueryState(foodsKey("c1"))?.status).toBe("error"));
    await waitFor(() => expect(calls.some((url) => url.includes("/overview"))).toBe(true));
    await act(async () => {});
    expect(screen.queryByText("Fikk ikke hentet matkatalogen")).toBeNull();
    expect(screen.queryByText("Fikk ikke hentet siste måltid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(primaryLink().getAttribute("href")).toBe(MEAL_NEW_PATH);
  });

  it("a failed refetch shows each banner and keeps the cached last meal and catalog", async () => {
    const last = at(13, 10, 0);
    server.overview = () => json(200, overview(last, [meal("m1", "bottle", last)]));
    server.foods = () => json(200, [food("f1", "Banan", at(13, 8, 0))]);
    await renderMat();
    await waitFor(() => expect(rows()).toHaveLength(1));
    await waitFor(() => expect(card()).toBeTruthy());

    server.foods = () => apiError(500, "internal_error");
    server.overview = () => apiError(500, "internal_error");
    await act(async () => {
      await invalidateAfterWrite(client, "meals", "c1");
    });
    await screen.findByText("Fikk ikke hentet matkatalogen");
    await screen.findByText("Fikk ikke hentet siste måltid");
    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).getByText("Banan")).toBeTruthy();
    expect(card()?.textContent).toContain("Flaske · 2 t siden");
    expect(screen.getByText("1 matvare · nyeste først")).toBeTruthy();
  });

  it("overview: shows the last-meal banner in the card's place while the catalog still shows", async () => {
    server.overview = () => apiError(500, "internal_error");
    server.foods = () => json(200, [food("f1", "Banan", at(13, 8, 0))]);
    await renderMat();
    const banner = (await screen.findByText("Fikk ikke hentet siste måltid")).closest('[role="alert"]') as HTMLElement;
    expect(within(banner).getByText("Noe gikk galt hos oss. Prøv igjen om litt.")).toBeTruthy();
    expect(card()).toBeNull();
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(primaryLink().getAttribute("href")).toBe(MEAL_NEW_PATH);

    const last = at(13, 11, 0);
    server.overview = () => json(200, overview(last, [meal("m1", "solids", last)]));
    fireEvent.click(within(banner).getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(card()?.textContent).toContain("Fast føde · 1 t siden"));
    expect(screen.queryByText("Fikk ikke hentet siste måltid")).toBeNull();
  });
});
