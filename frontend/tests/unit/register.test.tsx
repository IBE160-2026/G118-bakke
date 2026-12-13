// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, back: vi.fn() }),
  usePathname: () => "/registrer",
}));

import RegisterPage from "@/app/(auth)/registrer/page";
import { ApiError } from "@/lib/api/client";
import {
  MESSAGES,
  RegisterForm,
  registerFailureTitle,
  serverFieldErrors,
  validateRegistration,
} from "@/modules/identity/components/RegisterForm";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const me = { id: "u2", email: "ny@eksempel.no", is_demo: false };
const noSession = { error: { code: "unauthorized", message: "Not signed in" } };
const taken = { error: { code: "conflict", message: "taken", fields: { email: "Already registered" } } };

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) };
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  nav.replace.mockReset();
  window.history.replaceState(null, "", "/registrer");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fill(email: string, password: string, repeat: string) {
  fireEvent.change(screen.getByLabelText("E-post"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Passord"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Gjenta passord"), { target: { value: repeat } });
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: /Opprett konto|Prøv igjen/ }));
const helpOf = (label: string) => {
  const input = screen.getByLabelText(label);
  return input.getAttribute("aria-invalid") === "true" ? document.getElementById(`${input.id}-help`)?.textContent : null;
};

describe("validateRegistration", () => {
  it("passes a valid form", () => {
    expect(validateRegistration(" ny@eksempel.no ", "hemmelig1", "hemmelig1")).toEqual({});
  });
  it("names each broken rule", () => {
    expect(validateRegistration("", "kort", "kort")).toEqual({ email: MESSAGES.emailMissing, password: MESSAGES.passwordShort });
    expect(validateRegistration("ola", "hemmelig1", "hemmelig2")).toEqual({
      email: MESSAGES.emailInvalid,
      repeat: MESSAGES.passwordMismatch,
    });
    expect(validateRegistration("a b@c.no", "x".repeat(73), "x".repeat(73)).password).toBe(MESSAGES.passwordLong);
    // 37 × "æ" is 37 characters but 74 bytes.
    expect(validateRegistration("ny@eksempel.no", "æ".repeat(37), "æ".repeat(37)).password).toBe(MESSAGES.passwordLong);
    // Characters are code points, as the server counts them: four emoji are four characters.
    expect(validateRegistration("ny@eksempel.no", "😀😀😀😀", "😀😀😀😀").password).toBe(MESSAGES.passwordShort);
  });
});

describe("server answers", () => {
  it("a taken email belongs under E-post; a 422 on a field too", () => {
    expect(serverFieldErrors(new ApiError(409, "conflict", "x", { email: "taken" }))).toEqual({ email: MESSAGES.emailTaken });
    expect(serverFieldErrors(new ApiError(422, "validation_error", "x", { password: "short" }))).toEqual({
      password: MESSAGES.passwordRejected,
    });
    expect(serverFieldErrors(new ApiError(429, "rate_limited", "x"))).toBeNull();
    expect(serverFieldErrors(new Error("boom"))).toBeNull();
  });
  it("other failures are a banner", () => {
    expect(registerFailureTitle(new Error("offline"))).toBe(MESSAGES.saveFailed);
    expect(registerFailureTitle(new ApiError(500, "internal_error", "x"))).toBe(MESSAGES.saveFailed);
    expect(registerFailureTitle(new ApiError(429, "rate_limited", "x"))).toMatch(/For mange forsøk/);
  });
});

describe("RegisterForm", () => {
  it("shows the three fields, the button and the way back to Logg inn", () => {
    wrap(<RegisterForm />);
    expect(screen.getByRole("heading", { name: "Opprett konto" })).toBeTruthy();
    expect(screen.getByLabelText("E-post").getAttribute("autocomplete")).toBe("username");
    expect(screen.getByLabelText("Passord").getAttribute("autocomplete")).toBe("new-password");
    expect(screen.getByLabelText("Gjenta passord").getAttribute("type")).toBe("password");
    expect((screen.getByRole("button", { name: "Opprett konto" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText("Har du konto?")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Logg inn" }).getAttribute("href")).toBe("/logg-inn");
  });

  it("a short password shows a field error without a request", () => {
    wrap(<RegisterForm />);
    fill("ny@eksempel.no", "kort", "kort");
    submit();
    expect(helpOf("Passord")).toBe(MESSAGES.passwordShort);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("mismatched passwords show the error under Gjenta passord, and it follows the typing", () => {
    wrap(<RegisterForm />);
    fill("ny@eksempel.no", "hemmelig1", "hemmelig2");
    submit();
    expect(helpOf("Gjenta passord")).toBe(MESSAGES.passwordMismatch);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Gjenta passord"), { target: { value: "hemmelig1" } });
    expect(helpOf("Gjenta passord")).toBeNull();
  });

  it("creates the account with the trimmed email and lands on /barn/ny signed in", async () => {
    fetchMock.mockResolvedValueOnce(json(201, me));
    const { client } = wrap(<RegisterForm />);
    fill("  Ny@Eksempel.no ", "hemmelig1", "hemmelig1");
    submit();
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/barn/ny"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/auth/register");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ email: "Ny@Eksempel.no", password: "hemmelig1" });
    expect(client.getQueryData(["auth", "me"])).toEqual(me);
  });

  it("a taken email shows under E-post and clears when E-post is edited", async () => {
    fetchMock.mockResolvedValueOnce(json(409, taken));
    wrap(<RegisterForm />);
    fill("ola@eksempel.no", "hemmelig1", "hemmelig1");
    submit();
    await waitFor(() => expect(helpOf("E-post")).toBe(MESSAGES.emailTaken));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Opprett konto" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("E-post"), { target: { value: "ola2@eksempel.no" } });
    expect(helpOf("E-post")).toBeNull();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("a server 422 on a field shows under that field and clears when it is edited", async () => {
    fetchMock.mockResolvedValueOnce(
      json(422, { error: { code: "validation_error", message: "x", fields: { email: "A valid email address is required" } } }),
    );
    wrap(<RegisterForm />);
    fill("ola@eksempel", "hemmelig1", "hemmelig1");
    submit();
    await waitFor(() => expect(helpOf("E-post")).toBe(MESSAGES.emailInvalid));
    expect(screen.queryByRole("alert")).toBeNull();
    // Editing another field leaves it; editing E-post clears it.
    fireEvent.change(screen.getByLabelText("Gjenta passord"), { target: { value: "hemmelig1" } });
    expect(helpOf("E-post")).toBe(MESSAGES.emailInvalid);
    fireEvent.change(screen.getByLabelText("E-post"), { target: { value: "ola@eksempel.no" } });
    expect(helpOf("E-post")).toBeNull();
  });

  it("a failed request keeps the input, shows a banner and offers Prøv igjen", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(json(201, me));
    wrap(<RegisterForm />);
    fill("ny@eksempel.no", "hemmelig1", "hemmelig1");
    submit();
    expect(await screen.findByText(MESSAGES.saveFailed)).toBeTruthy();
    expect((screen.getByLabelText("E-post") as HTMLInputElement).value).toBe("ny@eksempel.no");
    fireEvent.click(screen.getByRole("button", { name: "Prøv igjen" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/barn/ny"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("too many attempts are a banner with the registry text", async () => {
    fetchMock.mockResolvedValueOnce(json(429, { error: { code: "rate_limited", message: "Too many requests" } }));
    wrap(<RegisterForm />);
    fill("ny@eksempel.no", "hemmelig1", "hemmelig1");
    submit();
    expect(await screen.findByText(/For mange forsøk/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Prøv igjen" })).toBeTruthy();
  });
});

describe("RegisterForm focus on field errors", () => {
  it("an empty form puts focus on E-post, marked invalid with its error as description", () => {
    wrap(<RegisterForm />);
    submit();
    const email = screen.getByLabelText("E-post");
    expect(document.activeElement).toBe(email);
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(helpOf("E-post")).toBe(MESSAGES.emailMissing);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("the errors follow the typing without moving focus", () => {
    wrap(<RegisterForm />);
    submit();
    const password = screen.getByLabelText("Passord");
    password.focus();
    fireEvent.change(password, { target: { value: "hemmelig1" } });
    fireEvent.change(screen.getByLabelText("Gjenta passord"), { target: { value: "x" } });
    password.focus();
    fireEvent.change(password, { target: { value: "hemmelig12" } });
    expect(document.activeElement).toBe(password);
    expect(helpOf("E-post")).toBe(MESSAGES.emailMissing);
  });

  it("mismatched passwords put focus on Gjenta passord", () => {
    wrap(<RegisterForm />);
    fill("ny@eksempel.no", "hemmelig1", "hemmelig2");
    submit();
    expect(document.activeElement).toBe(screen.getByLabelText("Gjenta passord"));
  });

  it("a taken email from the server puts focus on E-post", async () => {
    fetchMock.mockResolvedValueOnce(json(409, taken));
    wrap(<RegisterForm />);
    fill("ola@eksempel.no", "hemmelig1", "hemmelig1");
    submit();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("E-post")));
    expect(helpOf("E-post")).toBe(MESSAGES.emailTaken);
  });

  it("a failed request leaves focus alone and the banner is an alert", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    wrap(<RegisterForm />);
    fill("ny@eksempel.no", "hemmelig1", "hemmelig1");
    const before = document.activeElement;
    submit();
    expect((await screen.findByRole("alert")).textContent).toContain(MESSAGES.saveFailed);
    expect(document.activeElement).toBe(before);
  });

  it("a banner-only failure does not move focus to a field the parent broke while it was sent", async () => {
    let fail: (error: Error) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
    wrap(<RegisterForm />);
    fill("ny@eksempel.no", "hemmelig1", "hemmelig1");
    submit();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    // While the request runs the rules follow the typing: clearing E-post marks it.
    fireEvent.change(screen.getByLabelText("E-post"), { target: { value: "" } });
    const password = screen.getByLabelText("Passord");
    password.focus();
    await act(async () => fail(new TypeError("offline")));
    expect(await screen.findByText(MESSAGES.saveFailed)).toBeTruthy();
    expect(helpOf("E-post")).toBe(MESSAGES.emailMissing);
    expect(document.activeElement).toBe(password);
  });
});

describe("RegisterPage", () => {
  it("a signed-in visitor goes to the app and never sees the form", async () => {
    fetchMock.mockResolvedValueOnce(json(200, me));
    wrap(<RegisterPage />);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/oversikt"));
    expect(screen.queryByRole("button", { name: "Opprett konto" })).toBeNull();
  });

  it("without a session it shows the form", async () => {
    fetchMock.mockResolvedValueOnce(json(401, noSession));
    wrap(<RegisterPage />);
    expect(await screen.findByRole("button", { name: "Opprett konto" })).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});
