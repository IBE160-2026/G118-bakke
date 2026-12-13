// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn(), pathname: "/logg-inn" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, back: vi.fn() }),
  usePathname: () => nav.pathname,
}));

import AppLayout from "@/app/(app)/layout";
import ProfilePage from "@/app/(app)/profil/page";
import LoginPage from "@/app/(auth)/logg-inn/page";
import { ApiError } from "@/lib/api/client";
import { LoginForm, signInFailure } from "@/modules/identity/components/LoginForm";
import { SessionGuard } from "@/modules/identity/components/SessionGuard";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const me = { id: "u1", email: "ola@eksempel.no", is_demo: false };
const wrong = { error: { code: "invalid_credentials", message: "Invalid email or password" } };
const noSession = { error: { code: "unauthorized", message: "Not signed in" } };
const child = { id: "c1", name: "Emma", birth_date: "2026-03-12", nickname: null, comment: null, created_at: "2026-12-13T10:00:00Z" };

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  nav.replace.mockReset();
  nav.pathname = "/logg-inn";
  window.history.replaceState(null, "", "/logg-inn");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("signInFailure", () => {
  it("wrong credentials is the screen 18 banner and marks the fields", () => {
    expect(signInFailure(new ApiError(401, "invalid_credentials", "x"))).toEqual({
      title: "Feil e-post eller passord",
      lines: ["Prøv igjen, eller bruk demo-kontoen."],
      wrongCredentials: true,
    });
  });
  it("other failures use the bokmål registry text", () => {
    expect(signInFailure(new ApiError(429, "rate_limited", "x")).title).toMatch(/For mange forsøk/);
    expect(signInFailure(new Error("boom")).title).toMatch(/Fikk ikke kontakt/);
  });
});

describe("LoginForm", () => {
  it("shows the designed copy, and Logg inn waits for both fields", () => {
    wrap(<LoginForm />);
    expect(screen.getByRole("heading", { name: "Barneloggen" })).toBeTruthy();
    expect(screen.getByText("Fiktive data. Ingen konto eller nøkkel trengs.")).toBeTruthy();
    const submit = screen.getByRole("button", { name: "Logg inn" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("E-post"), { target: { value: "ola@eksempel.no" } });
    fireEvent.change(screen.getByLabelText("Passord"), { target: { value: "hemmelig1" } });
    expect(submit.disabled).toBe(false);
  });

  it("links quietly to /registrer with Opprett konto", () => {
    wrap(<LoginForm />);
    const link = screen.getByRole("link", { name: "Opprett konto" });
    expect(link.getAttribute("href")).toBe("/registrer");
    expect(screen.getByText("Ny her?")).toBeTruthy();
  });

  it("signs in with the typed credentials and goes to Oversikt", async () => {
    fetchMock.mockResolvedValueOnce(json(200, me));
    wrap(<LoginForm />);
    fireEvent.change(screen.getByLabelText("E-post"), { target: { value: " Ola@Eksempel.no " } });
    fireEvent.change(screen.getByLabelText("Passord"), { target: { value: "hemmelig1" } });
    fireEvent.click(screen.getByRole("button", { name: "Logg inn" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/auth/login");
    // The e-mail input trims; case is left to the backend to normalize.
    expect(JSON.parse(init.body)).toEqual({ email: "Ola@Eksempel.no", password: "hemmelig1" });
  });

  it("wrong credentials show the banner and put the password field in error", async () => {
    fetchMock.mockResolvedValueOnce(json(401, wrong));
    wrap(<LoginForm />);
    fireEvent.change(screen.getByLabelText("E-post"), { target: { value: "ola@eksempel.no" } });
    fireEvent.change(screen.getByLabelText("Passord"), { target: { value: "feil-passord" } });
    fireEvent.click(screen.getByRole("button", { name: "Logg inn" }));
    expect(await screen.findByText("Feil e-post eller passord")).toBeTruthy();
    expect(screen.getByText("Prøv igjen, eller bruk demo-kontoen.")).toBeTruthy();
    expect(screen.getByLabelText("Passord").getAttribute("aria-invalid")).toBe("true");
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("wrong credentials put focus on Passord, described by its error; Enter in it reads it again", async () => {
    fetchMock.mockImplementation(async () => json(401, wrong));
    wrap(<LoginForm />);
    fireEvent.change(screen.getByLabelText("E-post"), { target: { value: "ola@eksempel.no" } });
    const password = screen.getByLabelText("Passord");
    fireEvent.change(password, { target: { value: "feil-passord" } });
    fireEvent.click(screen.getByRole("button", { name: "Logg inn" }));
    await waitFor(() => expect(document.activeElement).toBe(password));
    expect(document.getElementById(password.getAttribute("aria-describedby")!)?.textContent).toBe("Sjekk e-post og passord.");
    // A second try from inside the field (Enter): already focused, so focus is given again.
    const blur = vi.spyOn(password, "blur");
    fireEvent.submit(password.closest("form")!);
    await waitFor(() => expect(blur).toHaveBeenCalled());
    expect(document.activeElement).toBe(password);
  });

  it("a failed demo start marks no field and leaves focus alone", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    wrap(<LoginForm />);
    const before = document.activeElement;
    fireEvent.click(screen.getByRole("button", { name: "Prøv demo" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(document.activeElement).toBe(before);
  });

  it("Prøv demo starts the demo session with no input", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ...me, email: "demo@barneloggen.local", is_demo: true }));
    wrap(<LoginForm />);
    fireEvent.click(screen.getByRole("button", { name: "Prøv demo" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/auth/demo");
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
  });
});

describe("SessionGuard", () => {
  it("renders the signed-in screen once me answers", async () => {
    nav.pathname = "/oversikt";
    fetchMock.mockResolvedValueOnce(json(200, me));
    wrap(<SessionGuard><p>innlogget</p></SessionGuard>);
    expect(await screen.findByText("innlogget")).toBeTruthy();
  });

  it("without a session it renders nothing and goes to /logg-inn", async () => {
    fetchMock.mockResolvedValueOnce(json(401, noSession));
    wrap(<SessionGuard><p>innlogget</p></SessionGuard>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/logg-inn"));
    expect(screen.queryByText("innlogget")).toBeNull();
  });

  it("a server failure offers Prøv igjen instead of a blank page", async () => {
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 502 })).mockResolvedValueOnce(json(200, me));
    wrap(<SessionGuard><p>innlogget</p></SessionGuard>);
    fireEvent.click(await screen.findByRole("button", { name: "Prøv igjen" }));
    expect(await screen.findByText("innlogget")).toBeTruthy();
  });
});

describe("LoginPage", () => {
  it("a signed-in visitor goes straight to Oversikt and never sees the form", async () => {
    fetchMock.mockResolvedValueOnce(json(200, me));
    wrap(<LoginPage />);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(screen.queryByRole("button", { name: "Logg inn" })).toBeNull();
  });

  it("without a session it shows the form", async () => {
    fetchMock.mockResolvedValueOnce(json(401, noSession));
    wrap(<LoginPage />);
    expect(await screen.findByRole("button", { name: "Prøv demo" })).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("(app) layout", () => {
  it("guards every signed-in screen: no session renders nothing and goes to /logg-inn", async () => {
    nav.pathname = "/oversikt";
    window.history.replaceState(null, "", "/oversikt");
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, pathname: "/oversikt", assign });
    fetchMock.mockResolvedValueOnce(json(401, noSession));
    wrap(<AppLayout><p>skjerm</p></AppLayout>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/logg-inn"));
    expect(screen.queryByText("skjerm")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("with a session and a child it renders the screen inside the shell with the tab bar", async () => {
    nav.pathname = "/oversikt";
    fetchMock.mockResolvedValueOnce(json(200, me)).mockResolvedValueOnce(json(200, [child]));
    wrap(<AppLayout><p>skjerm</p></AppLayout>);
    expect(await screen.findByText("skjerm")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Hovedmeny" })).toBeTruthy();
  });

  it("keeps the screen when a background refetch of me fails", async () => {
    nav.pathname = "/oversikt";
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    fetchMock.mockResolvedValueOnce(json(200, me)).mockResolvedValueOnce(new Response("down", { status: 502 }));
    render(<QueryClientProvider client={client}><SessionGuard><p>skjerm</p></SessionGuard></QueryClientProvider>);
    expect(await screen.findByText("skjerm")).toBeTruthy();
    await client.refetchQueries();
    expect(screen.getByText("skjerm")).toBeTruthy();
  });
});

describe("Logg ut", () => {
  it("posts logout and leaves for /logg-inn only after it succeeded", async () => {
    nav.pathname = "/profil";
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, pathname: "/profil", assign });
    fetchMock.mockImplementation(async (url: string) =>
      url === "/api/auth/logout" ? new Response(null, { status: 204 }) : url === "/api/children" ? json(200, [child]) : json(200, me),
    );
    wrap(<ProfilePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Logg ut" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/logg-inn"));
    const logout = fetchMock.mock.calls.find(([url]) => url === "/api/auth/logout");
    expect(logout?.[1].method).toBe("POST");
  });

  it("a failed logout keeps the user on Profil with an error", async () => {
    nav.pathname = "/profil";
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, pathname: "/profil", assign });
    fetchMock.mockImplementation(async (url: string) => {
      if (url === "/api/auth/logout") throw new TypeError("offline");
      return url === "/api/children" ? json(200, [child]) : json(200, me);
    });
    wrap(<ProfilePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Logg ut" }));
    expect(await screen.findByText(/Fikk ikke kontakt/)).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
  });
});
