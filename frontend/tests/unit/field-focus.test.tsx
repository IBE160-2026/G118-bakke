// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type FormEvent, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Field errors are announced: after a failed submit focus moves to the first invalid control,
// whose accessible description is its error (retro 2026-12-13 action 4, deferred from 2.5).

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, back: vi.fn() }),
  usePathname: () => "/barn/ny",
}));

import NewChildPage from "@/app/(app)/barn/ny/page";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field, firstInvalidControl, useFocusFirstInvalid } from "@/components/ui/field";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const descriptionOf = (el: Element) =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  nav.replace.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Errors = { a?: string; b?: string; side?: string };

/** Two fields and a chip group; the rules follow every keystroke once tapped, like the app's forms. */
function Probe({ rules, answer }: { rules: (a: string, b: string) => Errors; answer?: unknown }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [checked, setChecked] = useState(false);
  const { ref, focusFirstInvalid } = useFocusFirstInvalid(answer);
  const errors = checked ? rules(a, b) : {};
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecked(true);
    focusFirstInvalid();
  }
  return (
    <form ref={ref} onSubmit={onSubmit} noValidate>
      <ChoiceChips
        label="Side"
        role="breastfeeding"
        value={null}
        onChange={() => {}}
        options={[{ value: "left", label: "Venstre" }, { value: "right", label: "Høyre" }]}
        error={errors.side}
      />
      <Field label="A" value={a} onChange={(e) => setA(e.target.value)} error={errors.a} />
      <Field label="B" value={b} onChange={(e) => setB(e.target.value)} error={errors.b} />
      <button type="submit">Lagre</button>
    </form>
  );
}

const both = (a: string, b: string): Errors => ({ a: a ? undefined : "Fyll inn A.", b: b ? undefined : "Fyll inn B." });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Lagre" }));

describe("useFocusFirstInvalid", () => {
  it("moves focus to the first invalid field once the errors show; its description is the error", () => {
    render(<Probe rules={both} />);
    submit();
    const a = screen.getByLabelText("A");
    expect(document.activeElement).toBe(a);
    expect(a.getAttribute("aria-invalid")).toBe("true");
    expect(descriptionOf(a)).toBe("Fyll inn A.");
  });

  it("never moves focus while the parent types, even as the errors change", () => {
    render(<Probe rules={both} />);
    submit();
    const b = screen.getByLabelText("B");
    b.focus();
    fireEvent.change(b, { target: { value: "x" } });
    fireEvent.change(b, { target: { value: "" } });
    expect(document.activeElement).toBe(b);
  });

  it("a second tap with the same errors moves focus again", () => {
    render(<Probe rules={both} />);
    submit();
    screen.getByLabelText("B").focus();
    submit();
    expect(document.activeElement).toBe(screen.getByLabelText("A"));
  });

  it("leaves focus alone when nothing is invalid", () => {
    render(<Probe rules={() => ({})} />);
    const b = screen.getByLabelText("B");
    b.focus();
    submit();
    expect(document.activeElement).toBe(b);
  });

  it("an invalid chip group gives focus to its first chip, described by the error", () => {
    render(<Probe rules={() => ({ side: "Velg side.", b: "Fyll inn B." })} />);
    submit();
    const group = screen.getByRole("radiogroup", { name: "Side" });
    expect(group.getAttribute("aria-invalid")).toBe("true");
    // A focusable invalid field wins over an earlier invalid group.
    expect(document.activeElement).toBe(screen.getByLabelText("B"));
    for (const radio of screen.getAllByRole("radio")) expect(descriptionOf(radio)).toBe("Velg side.");
  });

  it("an invalid group alone takes focus to its first enabled control", () => {
    render(<Probe rules={() => ({ side: "Velg side." })} />);
    submit();
    expect(document.activeElement).toBe(screen.getByLabelText("Venstre"));
  });

  it("already in the field (Enter): blurs and focuses it again, so the error is read", () => {
    render(<Probe rules={both} />);
    const a = screen.getByLabelText("A");
    a.focus();
    const blur = vi.spyOn(a, "blur");
    fireEvent.submit(a.closest("form")!);
    expect(blur).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(a);
  });

  it("a new answer (a mutation error) moves focus; the same answer on a re-render does not", () => {
    const first = new Error("first");
    const { rerender } = render(<Probe rules={both} />);
    submit();
    const b = screen.getByLabelText("B");
    b.focus();
    rerender(<Probe rules={both} answer={first} />);
    expect(document.activeElement).toBe(screen.getByLabelText("A"));
    b.focus();
    rerender(<Probe rules={both} answer={first} />);
    expect(document.activeElement).toBe(b);
    rerender(<Probe rules={both} answer={null} />);
    expect(document.activeElement).toBe(b);
  });

  it("finds nothing without a root or without invalid controls", () => {
    expect(firstInvalidControl(null)).toBeNull();
    render(<Probe rules={both} />);
    expect(firstInvalidControl(document.body)).toBeNull();
  });
});

describe("Legg til barnet: focus on field errors", () => {
  function wrap(ui: ReactNode) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  }
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const save = () => fireEvent.click(screen.getByRole("button", { name: /Lagre og start|Prøv igjen/ }));

  beforeEach(() => {
    // "Today" is Saturday 12 December 2026 on the device.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 12, 12, 0));
  });

  it("an empty form puts focus on Navn, described by its error", () => {
    wrap(<NewChildPage />);
    save();
    const name = screen.getByLabelText("Navn");
    expect(document.activeElement).toBe(name);
    expect(descriptionOf(name)).toBe("Skriv inn navnet til barnet.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("with only the date wrong, focus goes to Fødselsdato", () => {
    wrap(<NewChildPage />);
    type("Navn", "Emma");
    type("Fødselsdato", "31.02.2026");
    save();
    expect(document.activeElement).toBe(screen.getByLabelText("Fødselsdato"));
  });

  it("a server 422 on the date puts focus on Fødselsdato", async () => {
    fetchMock.mockResolvedValueOnce(
      json(422, { error: { code: "validation_error", message: "x", fields: { birth_date: "Birth date is in the future" } } }),
    );
    wrap(<NewChildPage />);
    type("Navn", "Emma");
    type("Fødselsdato", "12.12.2026");
    save();
    const birth = screen.getByLabelText("Fødselsdato");
    await waitFor(() => expect(document.activeElement).toBe(birth));
    expect(descriptionOf(birth)).toBe("Datoen kan ikke være frem i tid.");
  });
});
