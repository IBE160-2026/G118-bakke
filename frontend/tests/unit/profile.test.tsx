// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn(), pathname: "/profil" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, back: vi.fn() }),
  usePathname: () => nav.pathname,
}));

import AppLayout from "@/app/(app)/layout";
import OverviewPage from "@/app/(app)/oversikt/page";
import ProfilePage from "@/app/(app)/profil/page";
import { changedFields, draftOf } from "@/modules/children/components/ProfileForm";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const realMe = { id: "u1", email: "ola@eksempel.no", is_demo: false };
const demoMe = { id: "u2", email: "demo@barneloggen.local", is_demo: true };
type ChildBody = { id: string; name: string; birth_date: string; nickname: string | null; comment: string | null; created_at: string };
const emma: ChildBody = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: "Liker bad", created_at: "2026-12-01T10:00:00Z" };

// A tiny fake server: me, the children list, and PATCH on the one child.
let server: {
  me: typeof realMe;
  child: ChildBody;
  list: () => Response | Promise<Response>;
  patch: (body: Record<string, unknown>) => Response | Promise<Response>;
};
let fetchMock: ReturnType<typeof vi.fn>;
let client: QueryClient;

async function fakeServer(url: string, init?: RequestInit): Promise<Response> {
  if (url === "/api/auth/me") return json(200, server.me);
  if (url === "/api/children") return server.list();
  if (url === `/api/children/${emma.id}` && init?.method === "PATCH") return server.patch(JSON.parse(init.body as string));
  return json(404, { error: { code: "not_found", message: "Not found" } });
}

const patches = () =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([url, init]) => ({ url, body: JSON.parse(init.body as string) }));

beforeEach(() => {
  // Only Date is faked: "today" is Saturday 12 December 2026 on the device.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 12, 12, 0));
  server = {
    me: realMe,
    child: { ...emma },
    list: () => json(200, [server.child]),
    patch: (body) => {
      server.child = { ...server.child, ...body } as ChildBody;
      return json(200, server.child);
    },
  };
  fetchMock = vi.fn(fakeServer);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { ...window.location, pathname: "/profil", assign: vi.fn() });
  nav.replace.mockReset();
  nav.pathname = "/profil";
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderProfile = () =>
  render(
    <QueryClientProvider client={client}>
      <AppLayout>
        <ProfilePage />
      </AppLayout>
    </QueryClientProvider>,
  );
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: /Lagre endringer|Prøv igjen/ }));
const card = () => document.querySelector('[data-slot="child-card"]')!;
const loaded = () => screen.findByLabelText("Navn");

describe("changedFields", () => {
  it("is empty for an untouched form", () => {
    expect(changedFields(emma, draftOf(emma))).toEqual({});
  });

  it("sends only what differs, trimmed, blank optionals as null", () => {
    const draft = { ...draftOf(emma), name: " Nora ", nickname: " Mini ", comment: "  " };
    expect(changedFields(emma, draft)).toEqual({ name: "Nora", nickname: "Mini", comment: null });
  });

  it("compares the birth date as a date, not as text", () => {
    expect(changedFields(emma, { ...draftOf(emma), birthText: "12/3/2026" })).toEqual({});
    expect(changedFields(emma, { ...draftOf(emma), birthText: "11.03.2026" })).toEqual({ birth_date: "2026-03-11" });
  });
});

describe("Profil (screen 09)", () => {
  it("shows the card and the pre-filled fields for a real account", async () => {
    renderProfile();
    await loaded();
    expect(screen.getByRole("heading", { name: "Profil" })).toBeTruthy();
    expect(card().textContent).toBe("EEmma9 måneder");
    expect(field("Navn").value).toBe("Emma");
    expect(field("Fødselsdato").value).toBe("12.03.2026");
    expect(field("Kallenavn (valgfritt)").value).toBe("");
    expect(field("Kallenavn (valgfritt)").placeholder).toBe("Legg til kallenavn");
    expect(field("Kommentar (valgfritt)").value).toBe("Liker bad");
    expect(screen.getByRole("button", { name: "Lagre endringer" })).toBeTruthy();
    expect(document.querySelector('[data-slot="demo-badge"]')).toBeNull();
    expect(screen.queryByText("Du er logget inn i demo-kontoen.")).toBeNull();
    expect(screen.getByText("Logget inn som ola@eksempel.no")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Logg ut" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Hovedmeny" })).toBeTruthy();
  });

  it("the demo account shows the Demo badge and the fictional-data note", async () => {
    server.me = demoMe;
    renderProfile();
    await loaded();
    expect(document.querySelector('[data-slot="demo-badge"]')?.textContent).toBe("Demo");
    expect(screen.getByText("Du er logget inn i demo-kontoen.")).toBeTruthy();
    expect(screen.getByText("Alle data her er fiktive.")).toBeTruthy();
    expect(screen.queryByText(/Logget inn som/)).toBeNull();
  });

  it("saves only the changed field, updates the card and confirms", async () => {
    renderProfile();
    await loaded();
    type("Navn", " Nora ");
    type("Kallenavn (valgfritt)", "Mini");
    save();
    expect(await screen.findByText("Endringene er lagret.")).toBeTruthy();
    expect(patches()).toEqual([{ url: "/api/children/c1", body: { name: "Nora", nickname: "Mini" } }]);
    expect(card().textContent).toBe("NNora9 måneder");
    expect(field("Navn").value).toBe("Nora");
    expect(client.getQueryData<ChildBody[]>(["children"])?.[0].name).toBe("Nora");
  });

  it("the saved child reaches the card from the save itself, not from a refetch", async () => {
    renderProfile();
    await loaded();
    // After the PATCH the list request never answers, so only the save response can update the card.
    const patch = server.patch;
    server.patch = (body) => {
      server.list = () => new Promise<Response>(() => {});
      return patch(body);
    };
    type("Navn", "Nora");
    save();
    await screen.findByText("Endringene er lagret.");
    expect(card().textContent).toBe("NNora9 måneder");
    expect(client.getQueryData<ChildBody[]>(["children"])?.[0].name).toBe("Nora");
  });

  it("keeps what the parent types while the save is running", async () => {
    let answer: (r: Response) => void = () => {};
    const patch = server.patch;
    renderProfile();
    await loaded();
    type("Navn", " Nora ");
    server.patch = (body) =>
      new Promise<Response>((resolve) => {
        answer = () => resolve(patch(body) as Response);
      });
    save();
    await waitFor(() => expect(patches()).toHaveLength(1));
    type("Kommentar (valgfritt)", "Skrevet under lagring");
    await act(async () => answer(new Response()));
    await screen.findByText("Endringene er lagret.");
    // The sent field is re-seeded from the server (trimmed); the one typed meanwhile is kept.
    expect(field("Navn").value).toBe("Nora");
    expect(field("Kommentar (valgfritt)").value).toBe("Skrevet under lagring");
    expect(patches().map((p) => p.body)).toEqual([{ name: "Nora" }]);
  });

  it("after a save, Oversikt's header shows the new name without a reload", async () => {
    renderProfile();
    await loaded();
    type("Navn", "Nora");
    save();
    await screen.findByText("Endringene er lagret.");
    cleanup();
    nav.pathname = "/oversikt";
    render(<QueryClientProvider client={client}><AppLayout><OverviewPage /></AppLayout></QueryClientProvider>);
    expect(await screen.findByRole("heading", { name: "Nora" })).toBeTruthy();
  });

  it("clearing an optional field sends null", async () => {
    renderProfile();
    await loaded();
    type("Kommentar (valgfritt)", "   ");
    save();
    await screen.findByText("Endringene er lagret.");
    expect(patches().map((p) => p.body)).toEqual([{ comment: null }]);
    expect(field("Kommentar (valgfritt)").value).toBe("");
  });

  it("a tap with nothing changed sends nothing", async () => {
    renderProfile();
    await loaded();
    save();
    expect(await screen.findByText("Ingen endringer å lagre.")).toBeTruthy();
    expect(patches()).toEqual([]);
  });

  it.each([
    ["Navn", "  ", "Skriv inn navnet til barnet."],
    ["Fødselsdato", "13.12.2026", "Datoen kan ikke være frem i tid."],
    ["Fødselsdato", "", "Skriv inn fødselsdatoen."],
    ["Fødselsdato", "31.02.2026", "Skriv datoen som dd.mm.åååå."],
  ])("%s %j shows %s under the field and sends nothing", async (label, value, message) => {
    renderProfile();
    await loaded();
    type(label, value);
    save();
    expect(screen.getByText(message)).toBeTruthy();
    expect(field(label).getAttribute("aria-invalid")).toBe("true");
    // Focus moves to the field, so a screen reader reads its error (aria-describedby).
    expect(document.activeElement).toBe(field(label));
    expect(document.getElementById(field(label).getAttribute("aria-describedby")!)?.textContent).toBe(message);
    expect(patches()).toEqual([]);
    // Then the rule follows the keystrokes.
    type(label, label === "Navn" ? "Nora" : "12.03.2026");
    expect(screen.queryByText(message)).toBeNull();
  });

  it("a server 422 on the birth date shows under the field", async () => {
    server.patch = () => json(422, { error: { code: "validation_error", message: "x", fields: { birth_date: "future" } } });
    renderProfile();
    await loaded();
    type("Fødselsdato", "12.12.2026");
    save();
    expect(await screen.findByText("Datoen kan ikke være frem i tid.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(field("Fødselsdato")));
    // Editing the rejected field clears the server's message.
    type("Fødselsdato", "11.12.2026");
    expect(screen.queryByText("Datoen kan ikke være frem i tid.")).toBeNull();
    expect(field("Fødselsdato").getAttribute("aria-invalid")).not.toBe("true");
  });

  it("a failed save keeps the edits, says so, and Prøv igjen saves them", async () => {
    server.patch = () => {
      throw new TypeError("offline");
    };
    renderProfile();
    await loaded();
    type("Navn", "Nora");
    save();
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Fikk ikke lagret – sjekk nettet");
    expect(banner.textContent).toContain("Endringene dine er tatt vare på.");
    expect(field("Navn").value).toBe("Nora");
    expect(card().textContent).toBe("EEmma9 måneder");

    server.patch = (body) => {
      server.child = { ...server.child, ...body } as ChildBody;
      return json(200, server.child);
    };
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    expect(await screen.findByText("Endringene er lagret.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Lagre endringer" })).toBeTruthy();
    expect(card().textContent).toBe("NNora9 måneder");
  });

  it("a server error (5xx) reads as the same banner", async () => {
    server.patch = () => json(500, { error: { code: "internal_error", message: "x" } });
    renderProfile();
    await loaded();
    type("Navn", "Nora");
    save();
    expect((await screen.findByRole("alert")).textContent).toContain("Fikk ikke lagret – sjekk nettet");
  });

  it("a background refetch never overwrites what the parent is typing", async () => {
    renderProfile();
    await loaded();
    type("Kommentar (valgfritt)", "Liker bad og bok");
    // Another device renames the child; the refetch reaches the card, not the fields.
    server.child = { ...server.child, name: "Emmy" };
    await act(() => client.refetchQueries({ queryKey: ["children"] }));
    await waitFor(() => expect(card().textContent).toBe("EEmmy9 måneder"));
    expect(field("Navn").value).toBe("Emma");
    expect(field("Kommentar (valgfritt)").value).toBe("Liker bad og bok");
    // The save sends only the parent's own change, so the other edit is not reverted.
    save();
    await screen.findByText("Endringene er lagret.");
    expect(patches().map((p) => p.body)).toEqual([{ comment: "Liker bad og bok" }]);
  });

  it("Logg ut posts logout and leaves for /logg-inn", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, pathname: "/profil", assign });
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      url === "/api/auth/logout" ? new Response(null, { status: 204 }) : fakeServer(url, init),
    );
    renderProfile();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Logg ut" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/logg-inn"));
  });
});
