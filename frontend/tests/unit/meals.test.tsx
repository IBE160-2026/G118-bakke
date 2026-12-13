// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/mat/ny", useRouter: () => ({ replace: nav.replace, back: vi.fn() }) }));

import MatPage from "@/app/(app)/mat/page";
import NewMealPage from "@/app/(app)/mat/ny/page";
import { MEAL_NEW_PATH, MEALS_PATH, safeReturnPath } from "@/lib/routes";
import { emptyMealForm, newFoodRow, parseAmount, shownTime, toCreatePayload, type MealFormState } from "@/modules/meals/form";
import { parseDato } from "@/modules/meals/components/NewMealScreen";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string, fields?: Record<string, string>) =>
  json(status, { error: { code, message: code, ...(fields ? { fields } : {}) } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Call = { url: string; method: string; body?: Record<string, unknown> };
type Handler = (call: Call) => Response | Promise<Response>;

let post: Handler;
let calls: Call[];
let client: QueryClient;

const local = (d: number, h: number, m: number, s = 0) => new Date(2026, 11, d, h, m, s);
const posts = () => calls.filter((c) => c.method === "POST");
const never = () => new Promise<Response>(() => {});
const saved = (body: Record<string, unknown>) =>
  json(201, {
    id: body.id,
    meal_type: body.meal_type,
    started_at: body.started_at,
    ended_at: null,
    duration_minutes: body.duration_minutes ?? null,
    side: body.side ?? null,
    amount_ml: body.amount_ml ?? null,
    bottle_subtype: body.bottle_subtype ?? null,
    items: [],
  });

function setNow(date: Date) {
  vi.setSystemTime(date);
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

/** `/mat/ny` opens on the sentence step (Story 4.4); these tests use the manual form. */
async function renderNewMeal(query: Record<string, string> = {}) {
  const page = await NewMealPage({ searchParams: Promise.resolve(query) });
  render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Fyll ut selv i stedet" }));
  await screen.findByRole("button", { name: "Skriv en setning i stedet" });
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const saveButton = () => screen.getByRole("button", { name: "Lagre måltid" }) as HTMLButtonElement;
const subline = () => screen.getByRole("heading", { name: "Nytt måltid" }).nextElementSibling?.textContent;
const helpOf = (el: HTMLElement) => {
  const id = el.getAttribute("aria-describedby");
  return id ? document.getElementById(id)?.textContent : undefined;
};

async function save(at?: Date) {
  if (at) vi.setSystemTime(at);
  fireEvent.click(saveButton());
  await act(async () => {});
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(12, 14, 30));
  nav.replace.mockReset();
  calls = [];
  post = ({ body }) => saved(body!);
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
      if (url === "/api/children/c1/meals" && call.method === "POST") return post(call);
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

describe("Mat tab", () => {
  it("has the header with today's date and 'Nytt måltid' as the only primary", async () => {
    render(
      <QueryClientProvider client={client}>
        <MatPage />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("heading", { name: "Mat" }).nextElementSibling?.textContent).toBe("Lørdag 12. desember");
    const link = screen.getByRole("link", { name: "Nytt måltid" });
    expect(link.getAttribute("href")).toBe(MEAL_NEW_PATH);
    expect(MEAL_NEW_PATH).toBe("/mat/ny");
    expect(link.getAttribute("data-variant")).toBe("primary");
    expect(link.querySelector('[data-pictogram="plus"]')).toBeTruthy();
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  });
});

describe("/mat/ny header and type picker", () => {
  it("without ?type= checks no tile, shows no fields and explains the disabled primary", async () => {
    await renderNewMeal();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(screen.queryByLabelText("Tid")).toBeNull();
    expect(screen.queryByLabelText("Startet kl.")).toBeNull();
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Velg hva slags måltid først.")).toBeTruthy();
    expect(subline()).toBe("Lørdag 12. desember · 14:30");
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe(MEALS_PATH);
    // One navy primary on the screen.
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  });

  it("ignores an unknown ?type=", async () => {
    await renderNewMeal({ type: "snacks" });
    expect(screen.getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(saveButton().disabled).toBe(true);
  });

  it("pre-selects ?type= with the role edge and check disc, and switches by tile", async () => {
    await renderNewMeal({ type: "bottle" });
    const bottle = screen.getByRole("radio", { name: "Flaske" }) as HTMLInputElement;
    expect(bottle.checked).toBe(true);
    const tile = bottle.closest("label")!;
    expect(tile.className).toContain("border-[2.5px]");
    expect(tile.className).toContain("border-bottle-ink");
    expect(tile.className).toContain("h-[84px]");
    expect(tile.querySelector('[data-testid="type-check"]')).toBeTruthy();
    expect(screen.getAllByTestId("type-check")).toHaveLength(1);
    expect(input("Mengde").placeholder).toBe("ml");
    expect(saveButton().disabled).toBe(false);

    pick("Fast føde");
    expect(input("Matvare 1").placeholder).toBe("Hva spiste Emma?");
    expect(screen.queryByLabelText("Mengde")).toBeNull();
    pick("Amming");
    expect(input("Startet kl.")).toBeTruthy();
    expect(input("Varighet").placeholder).toBe("min");
    expect(screen.getAllByRole("radio", { checked: false }).map((r) => (r as HTMLInputElement).value)).toEqual(
      expect.arrayContaining(["left", "right", "both"]),
    );
  });
});

describe("Amming", () => {
  it("by duration: an untouched start is the tap minus the duration, side sent when picked", async () => {
    await renderNewMeal({ type: "breastfeeding" });
    // Empty until there is a duration to count back from (screen 11).
    expect(input("Startet kl.").value).toBe("");
    type("Varighet", "15");
    expect(input("Startet kl.").value).toBe("14:15");
    pick("Venstre");
    await save(local(12, 14, 30, 20));

    const [call] = posts();
    expect(call.url).toBe("/api/children/c1/meals");
    expect(Object.keys(call.body!).sort()).toEqual(["duration_minutes", "id", "meal_type", "side", "started_at"]);
    expect(call.body).toMatchObject({
      meal_type: "breastfeeding",
      started_at: local(12, 14, 15, 20).toISOString(),
      duration_minutes: 15,
      side: "left",
    });
    expect(call.body!.id).toMatch(UUID_V4);
    expect(call.body).not.toHaveProperty("ended_at");
  });

  it("focusing the empty start does not pin it at now", async () => {
    await renderNewMeal({ type: "breastfeeding" });
    fireEvent.focus(input("Startet kl."));
    expect(input("Startet kl.").value).toBe("");
    type("Varighet", "15");
    const tap = local(12, 14, 30, 20);
    await save(tap);
    expect(posts()[0].body!.started_at).toBe(local(12, 14, 15, 20).toISOString());
  });

  it("puts in_future on duration_minutes under Varighet, without a banner", async () => {
    await renderNewMeal({ type: "breastfeeding" });
    type("Startet kl.", "14:25");
    type("Varighet", "30");
    post = () => apiError(422, "in_future", { duration_minutes: "Is in the future" });
    await save();
    expect(posts()).toHaveLength(1);
    expect(helpOf(input("Varighet"))).toBe("Ammingen kan ikke slutte frem i tid.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("with a typed start: today at that time, and no side unless picked", async () => {
    await renderNewMeal({ type: "breastfeeding" });
    type("Startet kl.", "11:30");
    type("Varighet", "12");
    await save();
    expect(posts()[0].body).toMatchObject({ started_at: local(12, 11, 30).toISOString(), duration_minutes: 12 });
    expect(posts()[0].body).not.toHaveProperty("side");
  });

  it("without a duration does not send and says so on Varighet", async () => {
    await renderNewMeal({ type: "breastfeeding" });
    type("Startet kl.", "11:30");
    await save();
    expect(posts()).toHaveLength(0);
    expect(input("Varighet").getAttribute("aria-invalid")).toBe("true");
    expect(helpOf(input("Varighet"))).toBe("Skriv varigheten i hele minutter, fra 1 til 600.");
  });

  it.each(["0", "601", "1,5", "abc"])("rejects the duration %j", async (value) => {
    await renderNewMeal({ type: "breastfeeding" });
    type("Varighet", value);
    await save();
    expect(posts()).toHaveLength(0);
    expect(input("Varighet").getAttribute("aria-invalid")).toBe("true");
  });
});

describe("Flaske", () => {
  it("sends the tap instant, the amount and the content", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "180");
    pick("Morsmelkerstatning");
    const tap = local(12, 14, 30, 20);
    await save(tap);
    const [call] = posts();
    expect(Object.keys(call.body!).sort()).toEqual(["amount_ml", "bottle_subtype", "id", "meal_type", "started_at"]);
    expect(call.body).toMatchObject({ meal_type: "bottle", started_at: tap.toISOString(), amount_ml: 180, bottle_subtype: "formula" });
  });

  it("without amount and content does not send and marks both", async () => {
    await renderNewMeal({ type: "bottle" });
    await save();
    expect(posts()).toHaveLength(0);
    expect(helpOf(input("Mengde"))).toBe("Skriv mengden i hele ml, fra 1 til 2000.");
    expect(screen.getByText("Velg hva som var i flasken.")).toBeTruthy();
    // Focus goes to the first invalid field, so its error is read.
    expect(document.activeElement).toBe(input("Mengde"));
  });

  it("without content marks the Innhold chips and puts focus on the first, described by the error", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "120");
    await save();
    expect(posts()).toHaveLength(0);
    expect(screen.getByRole("radiogroup", { name: "Innhold" }).getAttribute("aria-invalid")).toBe("true");
    const first = screen.getByRole("radio", { name: "Morsmelk" });
    expect(document.activeElement).toBe(first);
    expect(helpOf(first)).toBe("Velg hva som var i flasken.");
    expect(helpOf(screen.getByRole("radio", { name: "Morsmelkerstatning" }))).toBe("Velg hva som var i flasken.");
    // Picking one clears the mark.
    pick("Morsmelkerstatning");
    expect(screen.getByRole("radiogroup", { name: "Innhold" }).getAttribute("aria-invalid")).toBeNull();
    expect(screen.getByRole("radio", { name: "Morsmelk" }).getAttribute("aria-describedby")).toBeNull();
  });

  it("follows the clock until the time is tapped into", async () => {
    await renderNewMeal({ type: "bottle" });
    setNow(local(12, 14, 32));
    expect(input("Tid").value).toBe("14:32");
    fireEvent.focus(input("Tid"));
    setNow(local(12, 14, 35));
    expect(input("Tid").value).toBe("14:32");
  });
});

describe("Fast føde", () => {
  it("drops blank rows and parses the amount chips", async () => {
    await renderNewMeal({ type: "solids" });
    expect(input("Tid").closest("[data-state]")!.className).toContain("w-[130px]");
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    type("Matvare 1", "Avokado");
    type("Mengde, matvare 1", "½");
    type("Matvare 3", "  Brokkoli ");
    type("Mengde, matvare 3", "2 SS");
    await save();
    expect(posts()[0].body).toMatchObject({
      meal_type: "solids",
      items: [{ name: "Avokado", amount: 0.5 }, { name: "Brokkoli", amount: 2, unit: "ss" }],
    });
    expect(posts()[0].body!.items).toEqual([{ name: "Avokado", amount: 0.5 }, { name: "Brokkoli", amount: 2, unit: "ss" }]);
  });

  it.each(["2 kg", "0"])("rejects the amount %j on that row", async (amount) => {
    await renderNewMeal({ type: "solids" });
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    type("Matvare 1", "Banan");
    type("Matvare 2", "Eple");
    type("Mengde, matvare 2", amount);
    await save();
    expect(posts()).toHaveLength(0);
    expect(input("Mengde, matvare 2").getAttribute("aria-invalid")).toBe("true");
    expect(input("Mengde, matvare 1").getAttribute("aria-invalid")).toBeNull();
    expect(helpOf(input("Mengde, matvare 2"))).toBe("Skriv mengden som 2, 1,5, ½ eller 2 ss.");
    expect(document.activeElement).toBe(input("Mengde, matvare 2"));
  });

  it("needs at least one named food, said on the first name", async () => {
    await renderNewMeal({ type: "solids" });
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    await save();
    expect(posts()).toHaveLength(0);
    expect(helpOf(input("Matvare 1"))).toBe("Skriv inn minst én matvare.");
    expect(document.activeElement).toBe(input("Matvare 1"));
  });

  it("removes a row with x, clears the last one, and hides 'Legg til matvare' at 20 rows", async () => {
    await renderNewMeal({ type: "solids" });
    type("Matvare 1", "Banan");
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    type("Matvare 2", "Eple");
    fireEvent.click(screen.getByRole("button", { name: "Fjern matvare 1" }));
    expect(screen.getAllByTestId("food-row")).toHaveLength(1);
    expect(input("Matvare 1").value).toBe("Eple");
    fireEvent.click(screen.getByRole("button", { name: "Fjern matvare 1" }));
    expect(screen.getAllByTestId("food-row")).toHaveLength(1);
    expect(input("Matvare 1").value).toBe("");

    for (let i = 1; i < 20; i++) fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    expect(screen.getAllByTestId("food-row")).toHaveLength(20);
    expect(screen.queryByRole("button", { name: "Legg til matvare" })).toBeNull();
    // Every remove control is a 44 px target.
    expect(screen.getByRole("button", { name: "Fjern matvare 20" }).className).toContain("size-11");
    // So is every amount chip (Story 6.1: the 360 px run measured 64×36).
    expect(input("Mengde, matvare 20").className).toContain("h-11");
    expect(input("Mengde, matvare 20").className).not.toContain("h-9");
  });
});

describe("?dato=", () => {
  it("shows the date, leaves the time empty and resolves a typed time on that day", async () => {
    await renderNewMeal({ type: "bottle", dato: "2026-12-10" });
    expect(subline()).toBe("Torsdag 10. desember");
    expect(input("Tid").value).toBe("");
    type("Mengde", "120");
    pick("Morsmelk");
    await save();
    expect(posts()).toHaveLength(0);
    expect(helpOf(input("Tid"))).toBe("Skriv inn et klokkeslett, for eksempel 08:30.");

    type("Tid", "08:00");
    await save();
    expect(posts()[0].body).toMatchObject({ started_at: local(10, 8, 0).toISOString(), bottle_subtype: "expressed_breast_milk" });
  });

  it("ignores today or an invalid date", async () => {
    expect(parseDato("2026-12-12", local(12, 14, 30))).toBeNull();
    expect(parseDato("2026-02-30", local(12, 14, 30))).toBeNull();
    expect(parseDato("10.12.2026", local(12, 14, 30))).toBeNull();
    expect(parseDato("2026-12-13", local(12, 14, 30))).toBeNull();
    expect(parseDato("2027-01-01", local(12, 14, 30))).toBeNull();
    expect(parseDato("2026-12-10", local(12, 14, 30))).toBe("2026-12-10");
    await renderNewMeal({ type: "bottle", dato: "2026-12-12" });
    expect(subline()).toBe("Lørdag 12. desember · 14:30");
    expect(input("Tid").value).toBe("14:30");
  });
});

describe("saving", () => {
  it("on success refreshes overview and meals and returns to ?fra=, as the back button does", async () => {
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await renderNewMeal({ type: "bottle", fra: "/oversikt/2026-12-11" });
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe("/oversikt/2026-12-11");
    type("Mengde", "90");
    pick("Morsmelk");
    await save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt/2026-12-11"));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["overview", "c1"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["meals", "c1"] });
  });

  it("returns to /mat by default, and also after a 200 replay", async () => {
    post = ({ body }) => saved(body!).json().then((b) => json(200, b));
    await renderNewMeal({ type: "bottle", fra: "https://example.com" });
    type("Mengde", "90");
    pick("Morsmelk");
    await save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/mat"));
  });

  it("locks the picker and the fields while the save is in flight", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "90");
    pick("Morsmelk");
    post = never;
    await save();
    expect(input("Mengde").disabled).toBe(true);
    expect(input("Tid").disabled).toBe(true);
    expect((screen.getByRole("radio", { name: "Morsmelkerstatning" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("radio", { name: "Fast føde" }) as HTMLInputElement).disabled).toBe(true);
  });

  it("sends nothing more after a successful save while it navigates", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "90");
    pick("Morsmelk");
    await save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledTimes(1));
    expect(saveButton().disabled).toBe(true);
    fireEvent.click(saveButton());
    await act(async () => {});
    expect(posts()).toHaveLength(1);
    expect(input("Mengde").disabled).toBe(true);
  });

  it("sends once for a double tap", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "90");
    pick("Morsmelk");
    post = never;
    fireEvent.click(saveButton());
    fireEvent.click(saveButton());
    await act(async () => {});
    fireEvent.click(saveButton());
    await act(async () => {});
    expect(posts()).toHaveLength(1);
    expect(saveButton().disabled).toBe(true);
  });

  it("keeps the form on a network failure and retries the identical body", async () => {
    await renderNewMeal({ type: "breastfeeding" });
    type("Varighet", "15");
    post = () => {
      throw new TypeError("Failed to fetch");
    };
    await save(local(12, 14, 30, 20));
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke lagret");
    expect(banner.textContent).toContain("Skjemaet er tatt vare på. Sjekk nettet.");
    // The untouched start is frozen at what was sent.
    setNow(local(12, 14, 33));
    expect(input("Startet kl.").value).toBe("14:15");

    post = () => apiError(503, "internal_error");
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Prøv igjen" })).toBeTruthy();
    // The same failure again is a new alert (remounted), so it is announced again.
    expect(screen.getByRole("alert")).not.toBe(banner);
    expect(screen.getByRole("alert").textContent).toContain("Fikk ikke lagret");

    post = ({ body }) => saved(body!);
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/mat"));
    const [first, second, third] = posts();
    expect(second.body).toEqual(first.body);
    expect(third.body).toEqual(first.body);
  });

  it("drops the id and the retry on any edit after a failure", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "90");
    pick("Morsmelk");
    post = () => {
      throw new TypeError("Failed to fetch");
    };
    await save();
    await screen.findByRole("button", { name: "Prøv igjen" });
    type("Mengde", "100");
    expect(screen.queryByRole("alert")).toBeNull();
    post = ({ body }) => saved(body!);
    await save();
    const [first, second] = posts();
    expect(second.body!.id).toMatch(UUID_V4);
    expect(second.body!.id).not.toBe(first.body!.id);
    expect(second.body!.amount_ml).toBe(100);
  });

  it("puts a server 422 on the right food row, through blank rows", async () => {
    await renderNewMeal({ type: "solids" });
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    type("Matvare 1", "Banan");
    type("Matvare 3", "Eple");
    type("Mengde, matvare 3", "2 stk");
    post = () => apiError(422, "validation_error", { "items[1].amount": "Input should be less than or equal to 10000" });
    await save();
    expect(posts()).toHaveLength(1);
    expect(helpOf(input("Mengde, matvare 3"))).toBe("Skriv mengden som 2, 1,5, ½ eller 2 ss.");
    expect(input("Mengde, matvare 1").getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.activeElement).toBe(input("Mengde, matvare 3"));
  });

  it("a server 422 on the whole list marks Matvarer and puts focus on its first row", async () => {
    await renderNewMeal({ type: "solids" });
    fireEvent.click(screen.getByRole("button", { name: "Legg til matvare" }));
    type("Matvare 1", "Banan");
    type("Matvare 2", "Eple");
    post = () => apiError(422, "validation_error", { items: "List should have at most 20 items" });
    await save();
    const list = screen.getByRole("group", { name: "Matvarer" });
    expect(list.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(input("Matvare 1"));
    // The focused first row reads the list's error; the other rows do not.
    expect(helpOf(input("Matvare 1"))).toBe("Skriv inn fra 1 til 20 matvarer.");
    expect(input("Matvare 2").getAttribute("aria-describedby")).toBeNull();
  });

  it("puts in_future on the time field and drops the id", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "90");
    pick("Morsmelk");
    post = () => apiError(422, "in_future", { started_at: "Is in the future" });
    await save();
    expect(helpOf(input("Tid"))).toBe("Tidspunktet kan ikke være frem i tid.");
    expect(document.activeElement).toBe(input("Tid"));
    expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull();
    post = ({ body }) => saved(body!);
    await save();
    const [first, second] = posts();
    expect(second.body!.id).not.toBe(first.body!.id);
  });

  it("shows unmapped fields and other errors in a banner", async () => {
    await renderNewMeal({ type: "bottle" });
    type("Mengde", "90");
    pick("Morsmelk");
    post = () => apiError(422, "validation_error", { meal_type: "Input tag 'x' not found" });
    await save();
    expect((await screen.findByRole("alert")).textContent).toBe("Noe i skjemaet må rettes.");

    post = () => apiError(409, "conflict");
    await save();
    expect((await screen.findByRole("alert")).textContent).toBe("Dette kolliderer med noe som allerede er lagret.");
    expect(screen.getByRole("button", { name: "Lagre måltid" })).toBeTruthy();
    const ids = posts().map((c) => c.body!.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("form helpers", () => {
  it.each([
    ["", { amount: null, unit: null }],
    ["2", { amount: 2, unit: null }],
    ["1,5", { amount: 1.5, unit: null }],
    ["1.5 dl", { amount: 1.5, unit: "dl" }],
    ["½", { amount: 0.5, unit: null }],
    ["1½", { amount: 1.5, unit: null }],
    ["½ ts", { amount: 0.5, unit: "ts" }],
    ["2ss", { amount: 2, unit: "ss" }],
    ["100 G", { amount: 100, unit: "g" }],
    ["3 stk", { amount: 3, unit: "stk" }],
    ["10000 ml", { amount: 10000, unit: "ml" }],
  ])("parseAmount(%j)", (text, parsed) => {
    expect(parseAmount(text)).toEqual(parsed);
  });

  it.each(["0", "2 kg", "10001", "-1", "abc", "1,5,5", "ss", "1/2", "0,0"])("parseAmount(%j) is not an amount", (text) => {
    expect(parseAmount(text)).toBeNull();
  });

  it("safeReturnPath accepts only the app's own screens", () => {
    expect(safeReturnPath("/oversikt")).toBe("/oversikt");
    expect(safeReturnPath("/mat")).toBe("/mat");
    expect(safeReturnPath("/sovn")).toBe("/sovn");
    expect(safeReturnPath("/oversikt/2026-12-11")).toBe("/oversikt/2026-12-11");
    for (const bad of [null, "", "/oversikt/2026-02-30", "/profil", "//evil.example", "https://evil.example", "/mat/ny"]) {
      expect(safeReturnPath(bad)).toBe("/mat");
    }
  });

  it("toCreatePayload returns the body or errors keyed by field path", () => {
    const now = local(12, 14, 30, 20);
    const state: MealFormState = { ...emptyMealForm("breastfeeding"), duration: "15", side: "both" };
    expect(shownTime(state, now, null)).toBe("14:15");
    expect(shownTime(state, now, "2026-12-10")).toBe("");
    const ok = toCreatePayload(state, { now, dato: null });
    expect(ok).toEqual({
      ok: true,
      body: { meal_type: "breastfeeding", started_at: local(12, 14, 15, 20).toISOString(), duration_minutes: 15, side: "both" },
      rowKeys: [],
    });
    // A typed time after now is yesterday's (resolveDraftTime).
    const late = toCreatePayload({ ...state, time: "15:00" }, { now, dato: null });
    expect(late.ok && late.body.started_at).toBe(local(11, 15, 0).toISOString());

    expect(toCreatePayload({ ...emptyMealForm("bottle"), amountMl: "2001", bottleSubtype: "formula" }, { now, dato: null })).toEqual({
      ok: false,
      errors: { amount_ml: "Skriv mengden i hele ml, fra 1 til 2000." },
    });
    expect(toCreatePayload({ ...emptyMealForm("bottle"), time: "25:00" }, { now, dato: null })).toMatchObject({
      ok: false,
      errors: { started_at: expect.any(String), amount_ml: expect.any(String), bottle_subtype: expect.any(String) },
    });
    const longName = toCreatePayload(
      { ...emptyMealForm("solids"), items: [newFoodRow(""), newFoodRow("x".repeat(81))] },
      { now, dato: null },
    );
    expect(longName).toEqual({ ok: false, errors: { "items[1].name": "Skriv navnet på matvaren, høyst 80 tegn." } });
    const amountOnly = toCreatePayload({ ...emptyMealForm("solids"), items: [newFoodRow("", "2")] }, { now, dato: null });
    expect(amountOnly).toMatchObject({ ok: false, errors: { "items[0].name": expect.any(String) } });
    expect(toCreatePayload(emptyMealForm(null), { now, dato: null }).ok).toBe(false);
  });
});
