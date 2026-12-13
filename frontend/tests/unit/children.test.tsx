// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn(), pathname: "/barn/ny" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, back: vi.fn() }),
  usePathname: () => nav.pathname,
}));

import AppLayout from "@/app/(app)/layout";
import NewChildPage from "@/app/(app)/barn/ny/page";
import OverviewPage from "@/app/(app)/oversikt/page";
import { ApiError } from "@/lib/api/client";
import { ActiveChildGuard, childRedirect } from "@/modules/children/components/ActiveChildGuard";
import {
  isRetryable,
  samePayload,
  saveFailureTitle,
  serverFieldErrors,
  validateChild,
} from "@/modules/children/components/NewChildForm";
import { useActiveChild } from "@/modules/children/hooks";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const me = { id: "u1", email: "ola@eksempel.no", is_demo: false };
const emma = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-01T10:00:00Z" };
const nora = { ...emma, id: "c2", name: "Nora", created_at: "2026-12-02T10:00:00Z" };

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

let fetchMock: ReturnType<typeof vi.fn>;
let assign: ReturnType<typeof vi.fn>;
beforeEach(() => {
  // Only Date is faked: "today" is Saturday 12 December 2026 on the device.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 12, 12, 0));
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, pathname: "/barn/ny", assign });
  nav.replace.mockReset();
  nav.pathname = "/barn/ny";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: /Lagre og start|Prøv igjen/ }));
const card = () => document.querySelector('[data-slot="child-card"]')!;

describe("childRedirect", () => {
  it.each([
    ["/oversikt", false, "/barn/ny"],
    ["/profil", false, "/barn/ny"],
    ["/barn/ny", false, null],
    ["/barn/ny", true, "/oversikt"],
    ["/oversikt", true, null],
  ])("%s with child=%s -> %s", (path, hasChild, target) => {
    expect(childRedirect(path, hasChild)).toBe(target);
  });
});

describe("useActiveChild", () => {
  function Probe() {
    const { child } = useActiveChild();
    return <p>{child === undefined ? "laster" : child === null ? "ingen" : child.name}</p>;
  }

  it("is the first (earliest-created) child the server lists", async () => {
    fetchMock.mockResolvedValueOnce(json(200, [emma, nora]));
    wrap(<Probe />);
    expect(await screen.findByText("Emma")).toBeTruthy();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/children");
  });

  it("is null when the account has no child", async () => {
    fetchMock.mockResolvedValueOnce(json(200, []));
    wrap(<Probe />);
    expect(await screen.findByText("ingen")).toBeTruthy();
  });
});

describe("(app) layout with children", () => {
  it("an account with no child is sent from Oversikt to /barn/ny and sees nothing meanwhile", async () => {
    nav.pathname = "/oversikt";
    fetchMock.mockResolvedValueOnce(json(200, me)).mockResolvedValueOnce(json(200, []));
    wrap(<AppLayout><p>skjerm</p></AppLayout>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/barn/ny"));
    expect(screen.queryByText("skjerm")).toBeNull();
  });

  it("/barn/ny renders without the tab bar for an account with no child", async () => {
    fetchMock.mockResolvedValueOnce(json(200, me)).mockResolvedValueOnce(json(200, []));
    wrap(<AppLayout><NewChildPage /></AppLayout>);
    expect(await screen.findByRole("heading", { name: "Hvem skal du logge for?" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Hovedmeny" })).toBeNull();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("/barn/ny with a child already goes to Oversikt", async () => {
    fetchMock.mockResolvedValueOnce(json(200, me)).mockResolvedValueOnce(json(200, [emma]));
    wrap(<AppLayout><NewChildPage /></AppLayout>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(screen.queryByRole("heading", { name: "Hvem skal du logge for?" })).toBeNull();
  });

  it("keeps the screen when a background refetch of children fails", async () => {
    nav.pathname = "/oversikt";
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    fetchMock.mockResolvedValueOnce(json(200, [emma])).mockResolvedValueOnce(new Response("down", { status: 502 }));
    render(<QueryClientProvider client={client}><ActiveChildGuard><p>skjerm</p></ActiveChildGuard></QueryClientProvider>);
    expect(await screen.findByText("skjerm")).toBeTruthy();
    await client.refetchQueries();
    expect(screen.getByText("skjerm")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull();
  });

  it("after saving, the shell knows the new child: Oversikt, never back to /barn/ny", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    fetchMock
      .mockResolvedValueOnce(json(200, me))
      .mockResolvedValueOnce(json(200, []))
      .mockResolvedValueOnce(json(201, emma))
      .mockResolvedValue(json(200, [emma]));
    render(<QueryClientProvider client={client}><AppLayout><NewChildPage /></AppLayout></QueryClientProvider>);
    await screen.findByRole("heading", { name: "Hvem skal du logge for?" });
    type("Navn", "Emma");
    type("Fødselsdato", "12.03.2026");
    save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(client.getQueryData(["children"])).toEqual([emma]);
    // The guard now sees the child on any page, so it never sends the user back.
    nav.pathname = "/oversikt";
    cleanup();
    render(<QueryClientProvider client={client}><AppLayout><OverviewPage /></AppLayout></QueryClientProvider>);
    expect(await screen.findByRole("heading", { name: "Emma" })).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalledWith("/barn/ny");
  });

  it("a failed children load offers Prøv igjen instead of a blank page", async () => {
    nav.pathname = "/oversikt";
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 502 })).mockResolvedValueOnce(json(200, [emma]));
    wrap(<ActiveChildGuard><p>skjerm</p></ActiveChildGuard>);
    fireEvent.click(await screen.findByRole("button", { name: "Prøv igjen" }));
    expect(await screen.findByText("skjerm")).toBeTruthy();
  });
});

describe("Oversikt header", () => {
  it("shows the active child's name and avatar initial with today's date", async () => {
    nav.pathname = "/oversikt";
    fetchMock.mockResolvedValueOnce(json(200, [emma]));
    wrap(<OverviewPage />);
    expect(await screen.findByRole("heading", { name: "Emma" })).toBeTruthy();
    expect(screen.getByText("Lørdag 12. desember")).toBeTruthy();
    expect(document.querySelector('[data-slot="avatar"]')?.textContent).toBe("E");
  });
});

describe("validateChild", () => {
  it.each([
    ["", "12.03.2026", { name: "Skriv inn navnet til barnet." }],
    ["  ", "12.03.2026", { name: "Skriv inn navnet til barnet." }],
    ["Emma", "", { birth: "Skriv inn fødselsdatoen." }],
    ["Emma", "31.02.2026", { birth: "Skriv datoen som dd.mm.åååå." }],
    ["Emma", "13.12.2026", { birth: "Datoen kan ikke være frem i tid." }],
    ["Emma", "12.12.2026", {}],
  ])("name %j, date %j", (name, date, errors) => {
    expect(validateChild(name, date, "2026-12-12")).toEqual(errors);
  });
});

describe("server answers", () => {
  it("maps a 422 to the field messages", () => {
    const err = new ApiError(422, "validation_error", "x", { name: "Name is required", birth_date: "future" });
    expect(serverFieldErrors(err)).toEqual({ name: "Skriv inn navnet til barnet.", birth: "Datoen kan ikke være frem i tid." });
    expect(serverFieldErrors(new ApiError(422, "validation_error", "x", { comment: "too long" }))).toBeNull();
    expect(serverFieldErrors(new ApiError(0, "network_error", "x"))).toBeNull();
  });

  it("network and server failures read as the screen 25 banner; others use the registry", () => {
    expect(saveFailureTitle(new ApiError(0, "network_error", "x"))).toBe("Fikk ikke lagret – sjekk nettet");
    expect(saveFailureTitle(new ApiError(500, "internal_error", "x"))).toBe("Fikk ikke lagret – sjekk nettet");
    expect(saveFailureTitle(new ApiError(429, "rate_limited", "x"))).toMatch(/For mange forsøk/);
  });
});

describe("Legg til barnet (screens 22–25)", () => {
  it("arrives empty: designed copy, the dashed preview and an enabled Lagre og start", () => {
    wrap(<NewChildPage />);
    expect(screen.getByText("Navn og fødselsdato er nok for å starte.")).toBeTruthy();
    expect(screen.getByText("Vises bare i appen. KI-en får aldri navnet.")).toBeTruthy();
    expect(screen.getByLabelText("Fødselsdato").getAttribute("placeholder")).toBe("dd.mm.åååå");
    expect(screen.getByLabelText("Kallenavn (valgfritt)")).toBeTruthy();
    expect(screen.getByLabelText("Kommentar (valgfritt)")).toBeTruthy();
    expect(card().textContent).toBe("?BarnetAlder vises her");
    expect((screen.getByRole("button", { name: "Lagre og start" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText("Feil konto?")).toBeTruthy();
  });

  it("the preview follows the typing (screen 23)", () => {
    wrap(<NewChildPage />);
    type("Navn", "emma");
    expect(card().textContent).toBe("EemmaAlder vises her");
    type("Fødselsdato", "12.03.2026");
    expect(card().textContent).toBe("Eemma9 måneder");
    // A future date has no age yet.
    type("Fødselsdato", "12.03.2027");
    expect(card().textContent).toBe("Eemma" + "Alder vises her");
  });

  it("tapping with an empty name and a future date shows both errors and sends nothing (screen 24)", () => {
    wrap(<NewChildPage />);
    type("Fødselsdato", "12.03.2027");
    save();
    expect(screen.getByText("Skriv inn navnet til barnet.")).toBeTruthy();
    expect(screen.getByText("Datoen kan ikke være frem i tid.")).toBeTruthy();
    expect(screen.getByLabelText("Navn").getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByText("Vises bare i appen. KI-en får aldri navnet.")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    // Once shown, the errors follow the input.
    type("Navn", "Emma");
    expect(screen.queryByText("Skriv inn navnet til barnet.")).toBeNull();
  });

  it("an unreadable date asks for dd.mm.åååå", () => {
    wrap(<NewChildPage />);
    type("Navn", "Emma");
    type("Fødselsdato", "31.02.2026");
    save();
    expect(screen.getByText("Skriv datoen som dd.mm.åååå.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("saves trimmed values with an ISO date and goes to Oversikt", async () => {
    fetchMock.mockResolvedValueOnce(json(201, emma)).mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    type("Navn", "  Emma ");
    type("Fødselsdato", "12.3.2026");
    type("Kallenavn (valgfritt)", "   ");
    type("Kommentar (valgfritt)", " Liker bad ");
    save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/children");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      name: "Emma",
      birth_date: "2026-03-12",
      nickname: null,
      comment: "Liker bad",
      id: expect.stringMatching(UUID),
    });
  });

  it("a failed save keeps the input, shows the banner and offers Prøv igjen (screen 25)", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(json(201, emma)).mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    type("Navn", "Emma");
    type("Fødselsdato", "12.03.2026");
    save();
    expect(await screen.findByText("Fikk ikke lagret – sjekk nettet")).toBeTruthy();
    expect((screen.getByLabelText("Navn") as HTMLInputElement).value).toBe("Emma");
    expect((screen.getByLabelText("Fødselsdato") as HTMLInputElement).value).toBe("12.03.2026");
    expect(screen.queryByRole("button", { name: "Lagre og start" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).name).toBe("Emma");
  });

  it("a server 500 is the same save-failed banner", async () => {
    fetchMock.mockResolvedValueOnce(json(500, { error: { code: "internal_error", message: "boom" } }));
    wrap(<NewChildPage />);
    type("Navn", "Emma");
    type("Fødselsdato", "12.03.2026");
    save();
    expect(await screen.findByText("Fikk ikke lagret – sjekk nettet")).toBeTruthy();
  });

  it("a server 422 shows under the field, not as a banner", async () => {
    fetchMock.mockResolvedValueOnce(
      json(422, { error: { code: "validation_error", message: "x", fields: { birth_date: "Birth date is in the future" } } }),
    );
    wrap(<NewChildPage />);
    type("Navn", "Emma");
    type("Fødselsdato", "12.12.2026");
    save();
    expect(await screen.findByText("Datoen kan ikke være frem i tid.")).toBeTruthy();
    expect(screen.queryByText("Fikk ikke lagret – sjekk nettet")).toBeNull();
    type("Fødselsdato", "11.12.2026");
    expect(screen.queryByText("Datoen kan ikke være frem i tid.")).toBeNull();
  });

  it("Logg ut next to Feil konto? signs out and goes to /logg-inn", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    wrap(<NewChildPage />);
    fireEvent.click(screen.getByRole("button", { name: "Logg ut" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/logg-inn"));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/auth/logout");
  });
});

describe("retry-safe save (AD-26)", () => {
  type Sent = { id: string; name: string; birth_date: string; nickname: string | null; comment: string | null };
  const posts = (): Sent[] =>
    fetchMock.mock.calls
      .filter(([url, init]) => url === "/api/children" && init?.method === "POST")
      .map(([, init]) => JSON.parse(init.body));
  const offline = () => Promise.reject(new TypeError("offline"));
  const fillEmma = () => {
    type("Navn", "Emma");
    type("Fødselsdato", "12.03.2026");
  };
  const retryButton = () => screen.findByRole("button", { name: "Prøv igjen" });

  it.each([
    ["a lost reply", offline],
    ["a server 500", async () => json(500, { error: { code: "internal_error", message: "boom" } })],
    ["a 502 from the proxy", async () => new Response("bad gateway", { status: 502 })],
  ])("a retry after %s resends the same id and lands on Oversikt", async (_, firstAnswer) => {
    fetchMock.mockImplementationOnce(firstAnswer).mockResolvedValueOnce(json(200, emma)).mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    fillEmma();
    save();
    fireEvent.click(await retryButton());
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(posts()).toHaveLength(2);
    expect(posts()[0].id).toMatch(UUID);
    expect(posts()[1]).toEqual(posts()[0]);
  });

  it("a failed retry keeps the body: the third attempt still sends the same id", async () => {
    let failAgain: (e: Error) => void = () => {};
    fetchMock
      .mockImplementationOnce(offline)
      .mockImplementationOnce(() => new Promise((_, reject) => (failAgain = reject)))
      .mockResolvedValueOnce(json(200, emma))
      .mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    fillEmma();
    save();
    fireEvent.click(await retryButton());
    // The resend is on its way (the old "Prøv igjen" is gone) before it fails too.
    await waitFor(() => expect((screen.getByRole("button", { name: "Lagre og start" }) as HTMLButtonElement).disabled).toBe(true));
    failAgain(new TypeError("offline"));
    fireEvent.click(await retryButton());
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(posts()).toHaveLength(3);
    expect(posts()[0].id).toMatch(UUID);
    expect(posts()[1]).toEqual(posts()[0]);
    expect(posts()[2]).toEqual(posts()[0]);
  });

  it.each([
    ["Navn", "Nora", { name: "Nora" }],
    ["Fødselsdato", "11.03.2026", { birth_date: "2026-03-11" }],
    ["Kallenavn (valgfritt)", "Mini", { nickname: "Mini" }],
    ["Kommentar (valgfritt)", "Liker bad", { comment: "Liker bad" }],
  ])("editing %s after a failure saves with a new id", async (label, value, changed) => {
    fetchMock.mockImplementationOnce(offline).mockResolvedValueOnce(json(201, emma)).mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    fillEmma();
    save();
    await retryButton();
    type(label, value);
    save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(posts()[1].id).toMatch(UUID);
    expect(posts()[1].id).not.toBe(posts()[0].id);
    expect(posts()[1]).toMatchObject(changed);
  });

  it("an edit typed back to the same trimmed value is still the same retry", async () => {
    fetchMock.mockImplementationOnce(offline).mockResolvedValueOnce(json(200, emma)).mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    fillEmma();
    save();
    await retryButton();
    type("Navn", "Emm");
    type("Navn", " Emma ");
    type("Kallenavn (valgfritt)", "   ");
    save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(posts()[1]).toEqual(posts()[0]);
  });

  it("an edit made while the save is on its way gets a new id", async () => {
    let fail: (e: Error) => void = () => {};
    fetchMock
      .mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
      .mockResolvedValueOnce(json(201, { ...emma, name: "Nora" }))
      .mockResolvedValue(json(200, [{ ...emma, name: "Nora" }]));
    wrap(<NewChildPage />);
    fillEmma();
    save();
    await waitFor(() => expect(posts()).toHaveLength(1));
    type("Navn", "Nora");
    fail(new TypeError("offline"));
    fireEvent.click(await retryButton());
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(posts()[0].name).toBe("Emma");
    expect(posts()[1].name).toBe("Nora");
    expect(posts()[1].id).not.toBe(posts()[0].id);
  });

  it("a save that is not retryable drops the id: the next save is a new child", async () => {
    fetchMock
      .mockResolvedValueOnce(json(409, { error: { code: "conflict", message: "Id is already used" } }))
      .mockResolvedValueOnce(json(201, emma))
      .mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    fillEmma();
    save();
    expect(await screen.findByText("Dette kolliderer med noe som allerede er lagret.")).toBeTruthy();
    save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(posts()).toHaveLength(2);
    expect(posts()[1].id).not.toBe(posts()[0].id);
    expect({ ...posts()[1], id: "" }).toEqual({ ...posts()[0], id: "" });
  });

  it("sends one request for a double tap", async () => {
    let answer: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (answer = resolve))).mockResolvedValue(json(200, [emma]));
    wrap(<NewChildPage />);
    fillEmma();
    const form = screen.getByRole("button", { name: "Lagre og start" }).closest("form")!;
    // Both taps land before React renders the pending state.
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await waitFor(() => expect((screen.getByRole("button", { name: "Lagre og start" }) as HTMLButtonElement).disabled).toBe(true));
    expect(posts()).toHaveLength(1);
    answer(json(201, emma));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledTimes(1));
    expect(posts()).toHaveLength(1);
  });

  it("a retry answered with a child the cache holds replaces it instead of listing it twice", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    client.setQueryData(["children"], [emma, nora]);
    const renamed = { ...emma, nickname: "Mini" };
    fetchMock.mockResolvedValueOnce(json(200, renamed)).mockResolvedValue(json(200, [renamed, nora]));
    render(<QueryClientProvider client={client}><NewChildPage /></QueryClientProvider>);
    fillEmma();
    save();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(client.getQueryData(["children"])).toEqual([renamed, nora]);
  });
});

describe("retry rules", () => {
  it.each([
    [new TypeError("offline"), true],
    [new ApiError(0, "network_error", "x"), true],
    [new ApiError(500, "internal_error", "x"), true],
    [new ApiError(503, "internal_error", "x"), true],
    [new ApiError(409, "conflict", "x"), false],
    [new ApiError(422, "validation_error", "x"), false],
    [new ApiError(429, "rate_limited", "x"), false],
  ])("%s is retryable: %s", (error, expected) => {
    expect(isRetryable(error)).toBe(expected);
  });

  it("compares the trimmed payload, not the id; a missing optional equals null", () => {
    const sent = { id: "a", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null };
    expect(samePayload(sent, { ...sent, id: "b" })).toBe(true);
    expect(samePayload(sent, { name: "Emma", birth_date: "2026-03-12" })).toBe(true);
    expect(samePayload(sent, { ...sent, comment: "Liker bad" })).toBe(false);
    expect(samePayload(sent, { ...sent, birth_date: "2026-03-11" })).toBe(false);
  });
});
