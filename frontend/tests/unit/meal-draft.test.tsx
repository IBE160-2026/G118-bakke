// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/mat/ny", useRouter: () => ({ replace: nav.replace, back: vi.fn() }) }));

import NewMealPage from "@/app/(app)/mat/ny/page";
import type { GuardedDraft } from "@/modules/ai_draft/hooks";
import { draftClientTime, draftNotice } from "@/modules/meals/components/NewMealScreen";
import { clearTouched, draftToForm, formatAmount, rowMark } from "@/modules/meals/draft";
import type { Unit } from "@/modules/meals/api";
import { parseAmount, toCreatePayload } from "@/modules/meals/form";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const apiError = (status: number, code: string) => json(status, { error: { code, message: code } });
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DRAFT_URL = "/api/children/c1/ai/meal-draft";
const MEALS_URL = "/api/children/c1/meals";

type Call = { url: string; method: string; body?: Record<string, unknown> };
type Handler = (call: Call) => Response | Promise<Response>;

let draftAnswer: Handler;
let calls: Call[];
let client: QueryClient;

const local = (d: number, h: number, m: number, s = 0) => new Date(2026, 11, d, h, m, s);
const mealPosts = () => calls.filter((c) => c.url === MEALS_URL && c.method === "POST");
const draftPosts = () => calls.filter((c) => c.url === DRAFT_URL);
const never = () => new Promise<Response>(() => {});

const emptyDraft = {
  meal_type: null,
  time: null,
  duration_minutes: null,
  side: null,
  amount_ml: null,
  bottle_subtype: null,
  items: [],
};
const guarded = (status: GuardedDraft["status"], draft: Partial<GuardedDraft["draft"]> = {}, missing: string[] = []): GuardedDraft => ({
  status,
  draft: { ...emptyDraft, ...draft },
  missing,
  question_ignored: false,
});
// Screens 08, 14, 15.
const SOLIDS = guarded(
  "ok",
  { meal_type: "solids", time: "10:00", items: [{ name: "Banan", amount: 0.5, unit: null }, { name: "Havregrøt", amount: null, unit: null }] },
  ["items[1].amount"],
);
const BREAST = guarded("ok", { meal_type: "breastfeeding", duration_minutes: 15, side: "left" }, ["time"]);
const BOTTLE = guarded("ok", { meal_type: "bottle", time: "15:00", amount_ml: 150, bottle_subtype: "expressed_breast_milk" });

async function renderPage(query: Record<string, string> = {}) {
  const page = await NewMealPage({ searchParams: Promise.resolve(query) });
  render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
  await screen.findByRole("button", { name: "Lag utkast" });
}

const box = () => screen.getByLabelText("Beskriv det med en setning") as HTMLTextAreaElement;
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const write = (text: string) => fireEvent.change(box(), { target: { value: text } });

async function makeDraft(text: string) {
  write(text);
  fireEvent.click(screen.getByRole("button", { name: "Lag utkast" }));
  await act(async () => {});
}

async function save(at?: Date) {
  if (at) vi.setSystemTime(at);
  fireEvent.click(screen.getByRole("button", { name: "Lagre måltid" }));
  await act(async () => {});
}

const isMissing = (el: HTMLElement) => el.closest("[data-state]")?.getAttribute("data-state") === "missing";
const helpOf = (el: HTMLElement) =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(12, 14, 30));
  nav.replace.mockReset();
  calls = [];
  draftAnswer = () => json(200, SOLIDS);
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
      if (url === DRAFT_URL && call.method === "POST") return draftAnswer(call);
      if (url === MEALS_URL && call.method === "POST") return json(201, { ...call.body, items: [] });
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

describe("sentence step (screen 07)", () => {
  it("opens /mat/ny with the hint picker, the sentence box, 'Lag utkast', the note and the manual way", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { name: "Nytt måltid" }).nextElementSibling?.textContent).toBe(
      "Lørdag 12. desember · 14:30",
    );
    const picker = screen.getByRole("radiogroup", { name: "Hva slags måltid?" });
    expect(within(picker).getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(picker.querySelector("label")?.className).toContain("h-[104px]");
    expect(box().tagName).toBe("TEXTAREA");
    expect(box().maxLength).toBe(500);
    expect(helpOf(box())).toBe("Du kan også diktere med tastaturet.");
    const frame = screen.getByTestId("sentence-box");
    expect(frame.className).toContain("has-[textarea:focus]:outline-navy");
    expect(frame.className).toContain("has-[textarea:focus]:outline-2");
    expect(frame.querySelector('[data-pictogram="mic"]')).toBeTruthy();
    const primary = screen.getByRole("button", { name: "Lag utkast" });
    expect(primary.querySelector('[data-pictogram="pen"]')).toBeTruthy();
    expect(screen.getByText("Ingenting lagres før du har sjekket utkastet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fyll ut selv i stedet" })).toBeTruthy();
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
    // No fields of the manual form.
    expect(screen.queryByLabelText("Tid")).toBeNull();
  });

  it("pre-selects ?type= as the hint and sends it with the sentence and the local time", async () => {
    await renderPage({ type: "bottle" });
    expect((screen.getByRole("radio", { name: "Flaske" }) as HTMLInputElement).checked).toBe(true);
    await makeDraft("  Ga 150 ml morsmelk klokka tre  ");
    expect(draftPosts()).toEqual([
      {
        url: DRAFT_URL,
        method: "POST",
        body: { sentence: "Ga 150 ml morsmelk klokka tre", meal_type: "bottle", client_local_time: "14:30" },
      },
    ]);
  });

  it("?steg=skjema with a type opens the manual form for that type (the Oversikt add tiles)", async () => {
    const page = await NewMealPage({ searchParams: Promise.resolve({ type: "bottle", steg: "skjema" }) });
    render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
    await screen.findByRole("button", { name: "Skriv en setning i stedet" });
    expect(screen.queryByRole("button", { name: "Lag utkast" })).toBeNull();
    expect((screen.getByRole("radio", { name: "Flaske" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText("Tid")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Skriv en setning i stedet" })).toBeTruthy();
  });

  it("?steg=skjema without a valid type stays on the sentence step", async () => {
    await renderPage({ steg: "skjema" });
    expect(screen.getByRole("button", { name: "Lag utkast" })).toBeTruthy();
    expect(screen.queryByLabelText("Tid")).toBeNull();
  });

  it("sends no hint when none is picked, and nothing for a blank sentence", async () => {
    await renderPage();
    await makeDraft("   ");
    expect(draftPosts()).toHaveLength(0);
    expect(box().getAttribute("aria-invalid")).toBe("true");
    expect(helpOf(box())).toContain("Skriv en setning først.");
    await makeDraft("Emma spiste banan");
    expect(draftPosts()[0].body).toEqual({ sentence: "Emma spiste banan", client_local_time: "14:30" });
  });

  it("locks the step while the draft is on its way and asks once for a double tap", async () => {
    draftAnswer = never;
    await renderPage();
    write("Emma spiste banan");
    const primary = screen.getByRole("button", { name: "Lag utkast" });
    fireEvent.click(primary);
    fireEvent.click(primary);
    await act(async () => {});
    expect(draftPosts()).toHaveLength(1);
    expect(box().disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Lager utkast …" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByRole("radio").every((r) => (r as HTMLInputElement).disabled)).toBe(true);
  });

  it("'Fyll ut selv i stedet' opens the manual form with the hint, and back keeps the sentence", async () => {
    await renderPage({ type: "solids" });
    write("Emma spiste banan");
    fireEvent.click(screen.getByRole("button", { name: "Fyll ut selv i stedet" }));
    expect((screen.getByRole("radio", { name: "Fast føde" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText("Matvare 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Amming" }));
    const back = screen.getByRole("button", { name: "Skriv en setning i stedet" });
    expect(back.querySelector('[data-pictogram="pen"]')).toBeTruthy();
    fireEvent.click(back);
    expect(box().value).toBe("Emma spiste banan");
    expect((screen.getByRole("radio", { name: "Amming" }) as HTMLInputElement).checked).toBe(true);
  });

  it("ignores a draft that arrives after leaving for the manual form", async () => {
    let answer!: (r: Response) => void;
    draftAnswer = () => new Promise<Response>((resolve) => (answer = resolve));
    await renderPage();
    write("Emma spiste banan");
    fireEvent.click(screen.getByRole("button", { name: "Lag utkast" }));
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Fyll ut selv i stedet" }));
    await act(async () => answer(json(200, SOLIDS)));
    expect(screen.queryByRole("heading", { name: "Sjekk utkastet" })).toBeNull();
    expect(screen.getByRole("button", { name: "Skriv en setning i stedet" })).toBeTruthy();
    // And the sentence step is usable again.
    fireEvent.click(screen.getByRole("button", { name: "Skriv en setning i stedet" }));
    expect(box().disabled).toBe(false);
  });

  it("sends 23:59 as the local time for a past ?dato= day", () => {
    expect(draftClientTime("2026-12-10", local(12, 9, 5))).toBe("23:59");
    expect(draftClientTime(null, local(12, 9, 5))).toBe("09:05");
  });
});

describe("draft step", () => {
  it("solids (screen 08): quotes the sentence, fills the card and marks the missing amount", async () => {
    await renderPage();
    await makeDraft("Emma spiste en halv banan og litt havregrøt klokken 10");
    const heading = screen.getByRole("heading", { name: "Sjekk utkastet" });
    expect(heading.nextElementSibling?.textContent).toBe("Fast føde · ikke lagret ennå");
    expect(screen.getByText("Du skrev")).toBeTruthy();
    expect(screen.getByText("«Emma spiste en halv banan og litt havregrøt klokken 10»")).toBeTruthy();
    const card = screen.getByTestId("draft-card");
    expect(card.className).toContain("border-dashed");
    expect(within(card).getByRole("heading", { name: "Utkast" })).toBeTruthy();
    expect(card.querySelector('[data-pictogram="spoon"]')).toBeTruthy();
    expect(screen.queryByRole("radiogroup", { name: "Hva slags måltid?" })).toBeNull();
    expect(input("Tid").value).toBe("10:00");
    expect(isMissing(input("Tid"))).toBe(false);
    expect(input("Matvare 1").value).toBe("Banan");
    expect(input("Mengde, matvare 1").value).toBe("½");
    expect(input("Matvare 2").value).toBe("Havregrøt");
    const missingAmount = input("Mengde, matvare 2");
    expect(missingAmount.value).toBe("");
    expect(missingAmount.placeholder).toBe("?");
    expect(missingAmount.className).toContain("outline-dashed");
    expect(screen.getByText("Mengden for havregrøt står ikke i setningen.")).toBeTruthy();
    expect(screen.getByText("Fyll inn, eller la den stå tom.")).toBeTruthy();
    // Primary beside "Forkast"; one primary on the screen.
    expect(screen.getByRole("button", { name: "Forkast" })).toBeTruthy();
    expect(document.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
    expect(mealPosts()).toHaveLength(0);

    await save(local(12, 14, 31, 10));
    expect(mealPosts()).toHaveLength(1);
    const body = mealPosts()[0].body!;
    expect(body).toEqual({
      meal_type: "solids",
      started_at: local(12, 10, 0).toISOString(),
      items: [{ name: "Banan", amount: 0.5 }, { name: "Havregrøt" }],
      id: expect.stringMatching(UUID_V4),
    });
    expect(nav.replace).toHaveBeenCalledWith("/mat");
  });

  it("a typed amount clears its mark", async () => {
    await renderPage();
    await makeDraft("Emma spiste en halv banan og litt havregrøt klokken 10");
    fireEvent.change(input("Mengde, matvare 2"), { target: { value: "2 ss" } });
    expect(input("Mengde, matvare 2").className).not.toContain("outline-dashed");
    expect(screen.queryByText("Mengden for havregrøt står ikke i setningen.")).toBeNull();
    await save();
    expect(mealPosts()[0].body!.items).toEqual([{ name: "Banan", amount: 0.5 }, { name: "Havregrøt", amount: 2, unit: "ss" }]);
  });

  it("breastfeeding (screen 14): the start is now − duration, marked until touched", async () => {
    draftAnswer = () => json(200, BREAST);
    await renderPage();
    await makeDraft("Ammet på venstre side i et kvarter");
    expect(screen.getByRole("heading", { name: "Sjekk utkastet" }).nextElementSibling?.textContent).toBe(
      "Amming · ikke lagret ennå",
    );
    const start = input("Startet kl.");
    expect(start.value).toBe("14:15");
    expect(isMissing(start)).toBe(true);
    expect(helpOf(start)).toBe("Starttid står ikke i setningen. Fyll inn.");
    expect(input("Varighet").value).toBe("15");
    expect(isMissing(input("Varighet"))).toBe(false);
    expect((screen.getByRole("radio", { name: "Venstre" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.focus(start);
    expect(isMissing(input("Startet kl."))).toBe(false);
    expect(screen.queryByText("Starttid står ikke i setningen. Fyll inn.")).toBeNull();
    await save(local(12, 14, 40));
    // Touched (focused) at 14:15: the pinned start is what is sent.
    expect(mealPosts()[0].body).toEqual({
      meal_type: "breastfeeding",
      started_at: local(12, 14, 15).toISOString(),
      duration_minutes: 15,
      side: "left",
      id: expect.stringMatching(UUID_V4),
    });
  });

  it("breastfeeding confirmed untouched: the start is the tap minus the duration", async () => {
    draftAnswer = () => json(200, BREAST);
    await renderPage();
    await makeDraft("Ammet på venstre side i et kvarter");
    await save(local(12, 14, 31, 20));
    expect(mealPosts()[0].body!.started_at).toBe(local(12, 14, 16, 20).toISOString());
  });

  it("bottle (screen 15): every field filled, nothing marked", async () => {
    draftAnswer = () => json(200, BOTTLE);
    await renderPage();
    await makeDraft("Ga 150 ml morsmelk klokka tre");
    expect(input("Tid").value).toBe("15:00");
    expect(input("Mengde").value).toBe("150");
    expect((screen.getByRole("radio", { name: "Morsmelk" }) as HTMLInputElement).checked).toBe(true);
    expect(document.querySelectorAll('[data-state="missing"]')).toHaveLength(0);
    expect(document.querySelectorAll("[data-missing-note]")).toHaveLength(0);
    // 15:00 has not come yet today at 14:30: resolveDraftTime picks yesterday's.
    await save();
    expect(mealPosts()[0].body).toEqual({
      meal_type: "bottle",
      started_at: local(11, 15, 0).toISOString(),
      amount_ml: 150,
      bottle_subtype: "expressed_breast_milk",
      id: expect.stringMatching(UUID_V4),
    });
  });

  it("marks a missing bottle amount, content and time with their notes", async () => {
    draftAnswer = () => json(200, guarded("ok", { meal_type: "bottle" }, ["time", "amount_ml", "bottle_subtype"]));
    await renderPage();
    await makeDraft("Ga flaske");
    expect(isMissing(input("Tid"))).toBe(true);
    expect(input("Tid").value).toBe("14:30");
    expect(isMissing(input("Mengde"))).toBe(true);
    expect(helpOf(input("Mengde"))).toBe("Mengden står ikke i setningen. Fyll inn.");
    expect(helpOf(input("Tid"))).toBe("Tiden står ikke i setningen. Fyll inn.");
    expect(screen.getByText("Innholdet står ikke i setningen. Velg.")).toBeTruthy();
    await save();
    // A confirm stopped by field errors: the errors replace those marks, the untouched time keeps its own.
    expect(mealPosts()).toHaveLength(0);
    expect(input("Mengde").getAttribute("aria-invalid")).toBe("true");
    expect(isMissing(input("Mengde"))).toBe(false);
    expect(screen.queryByText("Innholdet står ikke i setningen. Velg.")).toBeNull();
    expect(screen.getByText("Velg hva som var i flasken.")).toBeTruthy();
    expect(isMissing(input("Tid"))).toBe(true);
  });

  it("marks a missing duration and side; focus on the empty start and typing clear their marks", async () => {
    draftAnswer = () => json(200, guarded("ok", { meal_type: "breastfeeding" }, ["time", "duration_minutes", "side"]));
    await renderPage();
    await makeDraft("Ammet");
    const start = input("Startet kl.");
    expect(start.value).toBe("");
    expect(isMissing(start)).toBe(true);
    expect(isMissing(input("Varighet"))).toBe(true);
    expect(helpOf(input("Varighet"))).toBe("Varigheten står ikke i setningen. Fyll inn.");
    expect(screen.getByText("Siden står ikke i setningen. Velg, eller la den stå tom.")).toBeTruthy();
    fireEvent.focus(start);
    expect(isMissing(input("Startet kl."))).toBe(false);
    fireEvent.change(input("Varighet"), { target: { value: "10" } });
    expect(isMissing(input("Varighet"))).toBe(false);
    fireEvent.click(screen.getByRole("radio", { name: "Begge" }));
    expect(screen.queryByText("Siden står ikke i setningen. Velg, eller la den stå tom.")).toBeNull();
  });

  it("marks the first food row when no food was found", async () => {
    draftAnswer = () => json(200, guarded("ok", { meal_type: "solids", time: "08:00" }, ["items"]));
    await renderPage();
    await makeDraft("Spiste frokost klokka 8");
    const name = input("Matvare 1");
    expect(name.value).toBe("");
    expect(name.closest('[data-testid="food-row"]')?.className).toContain("outline-dashed");
    expect(helpOf(name)).toBe("Matvaren står ikke i setningen. Fyll inn.");
    fireEvent.change(name, { target: { value: "Grøt" } });
    expect(screen.queryByText("Matvaren står ikke i setningen. Fyll inn.")).toBeNull();
  });

  it("names every food without an amount, and links the note to the chips", async () => {
    draftAnswer = () =>
      json(
        200,
        guarded("ok", { meal_type: "solids", items: [{ name: "Banan", amount: null, unit: null }, { name: "Pære", amount: null, unit: null }] }, [
          "time",
          "items[0].amount",
          "items[1].amount",
        ]),
      );
    await renderPage();
    await makeDraft("Spiste banan og pære");
    expect(helpOf(input("Mengde, matvare 1"))).toContain("Mengden for banan og pære står ikke i setningen.");
    // A marked row without a name makes the note general.
    fireEvent.change(input("Matvare 2"), { target: { value: "" } });
    expect(screen.getByText("Mengden står ikke i setningen.")).toBeTruthy();
  });

  it("with ?dato= sends 23:59, shows the day and saves on it", async () => {
    await renderPage({ dato: "2026-12-10" });
    expect(screen.getByRole("heading", { name: "Nytt måltid" }).nextElementSibling?.textContent).toBe("Torsdag 10. desember");
    await makeDraft("Emma spiste en halv banan og litt havregrøt klokken 10");
    expect(draftPosts()[0].body!.client_local_time).toBe("23:59");
    await save();
    expect(mealPosts()[0].body!.started_at).toBe(local(10, 10, 0).toISOString());
  });

  it("with ?dato= a missing start is empty and required, and focus clears its mark", async () => {
    draftAnswer = () => json(200, BREAST);
    await renderPage({ dato: "2026-12-10" });
    await makeDraft("Ammet på venstre side i et kvarter");
    const start = input("Startet kl.");
    expect(start.value).toBe("");
    expect(start.required).toBe(true);
    expect(isMissing(start)).toBe(true);
    fireEvent.focus(start);
    expect(isMissing(input("Startet kl."))).toBe(false);
    await save();
    expect(mealPosts()).toHaveLength(0);
    expect(input("Startet kl.").getAttribute("aria-invalid")).toBe("true");
  });

  it("ignores back while the save is on its way", async () => {
    const fetchMock = vi.mocked(fetch);
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if (url === MEALS_URL) {
        calls.push({ url: String(url), method: "POST", body: JSON.parse(String(init?.body)) });
        return never();
      }
      return original(url, init);
    });
    await renderPage();
    await makeDraft("Emma spiste banan");
    await save();
    fireEvent.click(screen.getByRole("button", { name: "Tilbake" }));
    expect(screen.getByRole("heading", { name: "Sjekk utkastet" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Forkast" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("after 'Forkast' nothing can be saved while it navigates", async () => {
    await renderPage();
    await makeDraft("Emma spiste banan");
    fireEvent.click(screen.getByRole("button", { name: "Forkast" }));
    expect((screen.getByRole("button", { name: "Lagre måltid" }) as HTMLButtonElement).disabled).toBe(true);
    await save();
    expect(mealPosts()).toHaveLength(0);
  });

  it("keeps edits through re-renders, clock ticks and window focus", async () => {
    await renderPage();
    await makeDraft("Emma spiste en halv banan og litt havregrøt klokken 10");
    fireEvent.change(input("Matvare 1"), { target: { value: "Eple" } });
    fireEvent.change(input("Tid"), { target: { value: "09:45" } });
    vi.setSystemTime(local(12, 14, 45));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await act(async () => {});
    expect(input("Matvare 1").value).toBe("Eple");
    expect(input("Tid").value).toBe("09:45");
    expect(draftPosts()).toHaveLength(1);
  });

  it("'Forkast' returns to where the parent came from, without saving", async () => {
    await renderPage({ fra: "/oversikt" });
    await makeDraft("Emma spiste banan");
    fireEvent.click(screen.getByRole("button", { name: "Forkast" }));
    expect(nav.replace).toHaveBeenCalledWith("/oversikt");
    expect(mealPosts()).toHaveLength(0);
  });

  it("back returns to the sentence step with the sentence kept, without saving", async () => {
    await renderPage();
    await makeDraft("Emma spiste banan");
    fireEvent.click(screen.getByRole("button", { name: "Tilbake" }));
    expect(screen.getByRole("heading", { name: "Nytt måltid" })).toBeTruthy();
    expect(box().value).toBe("Emma spiste banan");
    expect(nav.replace).not.toHaveBeenCalled();
    expect(mealPosts()).toHaveLength(0);
    // A new draft starts from the answer again, not from old edits.
    await makeDraft("Emma spiste banan");
    expect(input("Matvare 1").value).toBe("Banan");
  });

  it("a failed save keeps the draft and retries the same id", async () => {
    let fail = true;
    const fetchMock = vi.mocked(fetch);
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if (url === MEALS_URL && fail) {
        calls.push({ url: String(url), method: "POST", body: JSON.parse(String(init?.body)) });
        throw new TypeError("offline");
      }
      return original(url, init);
    });
    await renderPage();
    await makeDraft("Emma spiste banan");
    await save();
    expect(screen.getByText("Fikk ikke lagret")).toBeTruthy();
    expect(screen.getByText("Utkastet er tatt vare på. Sjekk nettet.")).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await act(async () => {});
    expect(mealPosts()).toHaveLength(2);
    expect(mealPosts()[1].body).toEqual(mealPosts()[0].body);
    expect(nav.replace).toHaveBeenCalledWith("/mat");
  });
});

describe("no draft", () => {
  it.each([
    ["fallback", () => json(200, guarded("fallback")), "Fikk ikke laget utkast nå"],
    ["empty", () => json(200, guarded("empty")), "Fikk ikke laget utkast nå"],
    ["declined", () => json(200, guarded("declined")), "Barneloggen beskriver bare det du logger, og gir ikke råd."],
    ["network", () => Promise.reject(new TypeError("offline")), "Fikk ikke laget utkast nå"],
    ["5xx", () => apiError(503, "internal_error"), "Fikk ikke laget utkast nå"],
    ["ok without a meal type", () => json(200, guarded("ok")), "Fikk ikke laget utkast nå"],
    ["429", () => apiError(429, "rate_limited"), "For mange forsøk på kort tid. Vent litt og prøv igjen."],
  ] as const)("%s keeps the sentence on the sentence step with a banner and saves nothing", async (_, answer, title) => {
    draftAnswer = answer as Handler;
    await renderPage();
    await makeDraft("Er det normalt at hun spiser lite?");
    expect(screen.getByText(title)).toBeTruthy();
    expect(box().value).toBe("Er det normalt at hun spiser lite?");
    expect(screen.queryByRole("heading", { name: "Sjekk utkastet" })).toBeNull();
    expect(mealPosts()).toHaveLength(0);
  });

  it("an ok answer without a meal type is no draft", () => {
    expect(draftNotice(guarded("ok")).title).toBe("Fikk ikke laget utkast nå");
    expect(draftNotice(null, new Error("x")).kind).toBe("info");
  });
});

describe("draft helpers", () => {
  it("formatAmount writes what parseAmount reads back", () => {
    const cases: [number, Unit | null, string][] = [
      [0.5, null, "½"],
      [1.5, null, "1½"],
      [2, "ss", "2 ss"],
      [1.25, "dl", "1,25 dl"],
      [150, "g", "150 g"],
    ];
    for (const [amount, unit, text] of cases) {
      expect(formatAmount(amount, unit)).toBe(text);
      expect(parseAmount(text)).toEqual({ amount, unit });
    }
    expect(formatAmount(null, null)).toBe("");
  });

  it("draftToForm seeds the state and marks only blank values", () => {
    const { state, marks } = draftToForm(
      { ...SOLIDS.draft, meal_type: "solids", time: null },
      ["time", "items[1].amount", "meal_type"],
    );
    expect(state.type).toBe("solids");
    expect(state.time).toBeNull();
    expect(state.items.map((r) => [r.name, r.amount])).toEqual([
      ["Banan", "½"],
      ["Havregrøt", ""],
    ]);
    expect([...marks]).toEqual(["started_at", rowMark(state.items[1].key, "amount")]);
    const payload = toCreatePayload(state, { now: local(12, 14, 30), dato: null });
    expect(payload.ok && payload.body).toMatchObject({ started_at: local(12, 14, 30).toISOString() });
  });

  it("draftToForm marks the first food row when no food was found", () => {
    const { state, marks } = draftToForm({ ...emptyDraft, meal_type: "solids" }, ["items"]);
    expect(state.items).toHaveLength(1);
    expect([...marks]).toEqual([rowMark(state.items[0].key, "name")]);
  });

  it("clearTouched drops the marks of changed fields and removed rows only", () => {
    const { state, marks } = draftToForm({ ...BREAST.draft, meal_type: "breastfeeding", side: null }, ["time", "side"]);
    expect(clearTouched(marks, state, { ...state })).toBe(marks);
    expect([...clearTouched(marks, state, { ...state, side: "both" })]).toEqual(["started_at"]);
    expect([...clearTouched(marks, state, { ...state, time: "08:00" })]).toEqual(["side"]);
  });
});
