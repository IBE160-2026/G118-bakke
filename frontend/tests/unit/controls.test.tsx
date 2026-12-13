// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { Avatar, initialOf } from "@/components/ui/avatar";
import { Banner } from "@/components/ui/banner";
import { BackButton, DangerButton, PrimaryButton, SecondaryButton, TextLink } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { DeleteConfirm, DeleteControl } from "@/components/ui/delete-control";
import { Field } from "@/components/ui/field";
import { ScreenHeader } from "@/components/ui/screen-header";

afterEach(cleanup);

const classes = (el: Element) => el.getAttribute("class")?.split(/\s+/) ?? [];

describe("buttons", () => {
  it("primary is a full-width 56 px navy pill with a 17/600 label", () => {
    render(<PrimaryButton icon="check">Lagre endringer</PrimaryButton>);
    const button = screen.getByRole("button", { name: "Lagre endringer" });
    expect(classes(button)).toEqual(
      expect.arrayContaining([
        "h-(--button-primary-height)",
        "w-full",
        "bg-(color:--button-primary-background-color)",
        "rounded-(--button-primary-rounded)",
        "text-title-lg",
        "text-(color:--button-primary-text-color)",
      ]),
    );
    expect(button.querySelector('[data-pictogram="check"]')).not.toBeNull();
  });

  it("disabled primary shows the helper line and links it", () => {
    render(
      <PrimaryButton disabled helper="Lagres når tidene ikke overlapper.">
        Lagre søvn
      </PrimaryButton>,
    );
    const button = screen.getByRole("button", { name: "Lagre søvn" });
    expect(button).toHaveProperty("disabled", true);
    expect(classes(button)).toContain("disabled:opacity-45");
    const helper = screen.getByText("Lagres når tidene ikke overlapper.");
    expect(button.getAttribute("aria-describedby")).toBe(helper.id);
  });

  it("toggling disabled keeps the same button element and merges the caller's description", () => {
    const { rerender } = render(<PrimaryButton aria-describedby="x" helper="Hvorfor">Lagre</PrimaryButton>);
    const before = screen.getByRole("button");
    expect(before.getAttribute("aria-describedby")).toBe("x");
    rerender(<PrimaryButton aria-describedby="x" helper="Hvorfor" disabled>Lagre</PrimaryButton>);
    const after = screen.getByRole("button");
    expect(after).toBe(before);
    expect(after.getAttribute("aria-describedby")).toBe(`x ${screen.getByText("Hvorfor").id}`);
  });

  it("no helper while enabled", () => {
    render(<PrimaryButton helper="Hvorfor">Lagre</PrimaryButton>);
    expect(screen.queryByText("Hvorfor")).toBeNull();
    expect(screen.getByRole("button").getAttribute("aria-describedby")).toBeNull();
  });

  it("secondary sizes are 52, 48 and 44 px with a 1.5 px Control Edge", () => {
    render(
      <>
        <SecondaryButton>Prøv demo</SecondaryButton>
        <SecondaryButton size="compact">Skriv en setning</SecondaryButton>
        <SecondaryButton size="small">Søvn</SecondaryButton>
      </>,
    );
    const [regular, compact, small] = screen.getAllByRole("button");
    expect(classes(regular)).toEqual(
      expect.arrayContaining(["h-(--button-secondary-height)", "border-[1.5px]", "border-control-edge", "bg-(color:--button-secondary-background-color)"]),
    );
    expect(classes(compact)).toContain("h-12");
    expect(classes(small)).toContain("h-11");
  });

  it("danger is 44 px Warning Red; text link is navy and underlined", () => {
    render(
      <>
        <DangerButton>Slett</DangerButton>
        <TextLink>Logg ut</TextLink>
      </>,
    );
    expect(classes(screen.getByRole("button", { name: "Slett" }))).toEqual(
      expect.arrayContaining(["h-(--button-danger-height)", "bg-(color:--button-danger-background-color)"]),
    );
    expect(classes(screen.getByRole("button", { name: "Logg ut" }))).toEqual(
      expect.arrayContaining(["text-navy", "underline", "h-11"]),
    );
  });

  it("back is a 44 px white circle linking to its target", () => {
    render(<BackButton href="/oversikt" label="Tilbake til oversikt" />);
    const link = screen.getByRole("link", { name: "Tilbake til oversikt" });
    expect(link.getAttribute("href")).toBe("/oversikt");
    expect(classes(link)).toEqual(
      expect.arrayContaining(["size-(--button-back-size)", "bg-(color:--button-back-background-color)", "rounded-(--button-back-rounded)"]),
    );
  });

  it("every button meets the 44 px minimum", () => {
    render(
      <>
        <PrimaryButton>A</PrimaryButton>
        <SecondaryButton size="small">B</SecondaryButton>
        <DangerButton>C</DangerButton>
        <TextLink>D</TextLink>
      </>,
    );
    for (const b of screen.getAllByRole("button")) expect(classes(b)).toEqual(expect.arrayContaining(["min-h-11", "min-w-11"]));
  });
});

describe("delete control", () => {
  it("on a role row: white at 55% with role-ink trash; on a card: Quiet Lilac with Dusk Violet", () => {
    render(
      <>
        <DeleteControl variant="on-role" role="bottle" aria-label="Slett flaske kl. 15:30" />
        <DeleteControl variant="on-surface" aria-label="Slett søvn kl. 09:30" />
      </>,
    );
    const onRole = screen.getByRole("button", { name: "Slett flaske kl. 15:30" });
    expect(classes(onRole)).toEqual(expect.arrayContaining(["bg-surface/55", "text-bottle-ink", "size-(--button-delete-on-role-size)"]));
    const onSurface = screen.getByRole("button", { name: "Slett søvn kl. 09:30" });
    expect(classes(onSurface)).toEqual(expect.arrayContaining(["bg-quiet-lilac", "text-ink-sub"]));
    expect(onRole.querySelector('[data-pictogram="trash"]')?.getAttribute("width")).toBe("22");
  });

  it("inline confirm offers Avbryt and Slett", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<DeleteConfirm title="Slette flaske kl. 15:30?" onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByRole("group", { name: "Slette flaske kl. 15:30?" })).toBeTruthy();
    expect(screen.getByText("Kan ikke angres.")).toBeTruthy();
    const cancel = screen.getByRole("button", { name: "Avbryt" });
    expect(document.activeElement).toBe(cancel);
    fireEvent.click(cancel);
    fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).toHaveBeenCalledOnce();
    fireEvent.keyDown(cancel, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("while pending both buttons are disabled and Escape does nothing", () => {
    const onCancel = vi.fn();
    render(<DeleteConfirm title="Slette søvn kl. 09:30?" onCancel={onCancel} onConfirm={vi.fn()} pending />);
    const group = screen.getByRole("group");
    expect(group.getAttribute("aria-busy")).toBe("true");
    for (const b of screen.getAllByRole("button")) expect(b).toHaveProperty("disabled", true);
    fireEvent.keyDown(group, { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe("choice chips", () => {
  function Quality() {
    const [value, setValue] = useState<"calm" | "restless" | "not_rated" | null>(null);
    return (
      <ChoiceChips
        label="Hvordan var søvnen?"
        role="sleep"
        value={value}
        onChange={setValue}
        options={[
          { value: "calm", label: "Rolig" },
          { value: "restless", label: "Urolig" },
          { value: "not_rated", label: "Ikke vurdert" },
        ]}
      />
    );
  }

  it("is one native radio group; selecting gives the role fill, role-ink edge and a check", () => {
    render(<Quality />);
    const group = screen.getByRole("radiogroup", { name: "Hvordan var søvnen?" });
    // Without hideLabel the question stays visible.
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.classList.contains("sr-only")).toBe(false);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    // One shared name: the browser moves the selection with the arrow keys.
    expect(new Set(radios.map((r) => r.getAttribute("name"))).size).toBe(1);
    expect(group.querySelector('[data-pictogram="check"]')).toBeNull();

    fireEvent.click(screen.getByLabelText("Urolig"));
    expect(screen.getByLabelText("Urolig")).toHaveProperty("checked", true);
    const chip = screen.getByLabelText("Urolig").closest("label")!;
    expect(classes(chip)).toEqual(expect.arrayContaining(["bg-sleep-fill", "text-sleep-ink", "border-sleep-ink", "border-2", "font-semibold"]));
    expect(chip.querySelector('[data-pictogram="check"]')).not.toBeNull();
    const other = screen.getByLabelText("Rolig").closest("label")!;
    expect(classes(other)).toEqual(expect.arrayContaining(["bg-(color:--chip-choice-background-color)", "border-control-edge", "border-[1.5px]"]));
  });

  it("chips are 44 px, may shrink and show a focus ring on keyboard focus", () => {
    render(<Quality />);
    for (const radio of screen.getAllByRole("radio")) {
      const chip = radio.closest("label")!;
      expect(classes(chip)).toEqual(
        expect.arrayContaining(["h-(--chip-choice-height)", "min-w-0", "basis-0", "has-[:focus-visible]:outline-2", "has-[:focus-visible]:outline-offset-2"]),
      );
    }
  });
});

describe("field", () => {
  it("default: label above a 52 px field with a 14 px radius and Control Edge", () => {
    render(<Field label="Navn" placeholder="For eksempel Emma" note="Vises bare i appen." />);
    const input = screen.getByLabelText("Navn");
    expect(classes(input)).toEqual(expect.arrayContaining(["h-(--field-height)", "rounded-(--field-rounded)", "border-[1.5px]", "border-control-edge", "px-4", "focus:outline-navy", "focus:outline-2"]));
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.getByText("Vises bare i appen.").id).toBe(input.getAttribute("aria-describedby"));
  });

  it("error: Warning Red edge, Error Wine help and aria-invalid", () => {
    render(<Field label="Navn" error="Skriv inn navnet til barnet." note="ignored" />);
    const input = screen.getByLabelText("Navn");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    // The red edge stays while the user types in the field.
    expect(classes(input)).toEqual(expect.arrayContaining(["outline-danger", "outline-2", "focus:outline-danger"]));
    const help = screen.getByText("Skriv inn navnet til barnet.");
    expect(classes(help)).toEqual(expect.arrayContaining(["text-error-ink", "font-medium", "text-caption"]));
    expect(screen.queryByText("ignored")).toBeNull();
  });

  it("missing: dashed role-ink edge and a role-ink note; the value stays empty", () => {
    render(<Field label="Startet kl." missing={{ role: "breastfeeding", note: "Starttid står ikke i setningen. Fyll inn." }} />);
    const input = screen.getByLabelText("Startet kl.") as HTMLInputElement;
    expect(input.value).toBe("");
    expect(classes(input)).toEqual(expect.arrayContaining(["outline-dashed", "outline-breast-ink", "focus:outline-breast-ink"]));
    expect(classes(screen.getByText("Starttid står ikke i setningen. Fyll inn."))).toContain("text-breast-ink");
  });
});

describe("field and chip wiring", () => {
  it("merges the caller's aria-describedby with the help text", () => {
    render(<Field label="Navn" aria-describedby="extra" error="Skriv inn navnet til barnet." />);
    const input = screen.getByLabelText("Navn");
    expect(input.getAttribute("aria-describedby")).toBe(`extra ${screen.getByText("Skriv inn navnet til barnet.").id}`);
  });

  it("chip error: Error Wine help below the chips, the group invalid and every chip described by it", () => {
    render(
      <ChoiceChips
        label="Innhold"
        role="bottle"
        value={null}
        onChange={() => {}}
        error="Velg hva som var i flasken."
        options={[{ value: "a", label: "Morsmelk" }, { value: "b", label: "Morsmelkerstatning" }]}
      />,
    );
    const group = screen.getByRole("radiogroup", { name: "Innhold" });
    expect(group.getAttribute("aria-invalid")).toBe("true");
    const help = screen.getByText("Velg hva som var i flasken.");
    expect(classes(help)).toEqual(expect.arrayContaining(["text-error-ink", "font-medium", "text-caption"]));
    // Below the chip row, inside the group.
    expect(help.parentElement).toBe(group);
    for (const radio of screen.getAllByRole("radio")) expect(radio.getAttribute("aria-describedby")).toBe(help.id);
  });

  it("disabled chips cannot be chosen", () => {
    const onChange = vi.fn();
    render(
      <ChoiceChips
        label="Side"
        role="breastfeeding"
        value={null}
        onChange={onChange}
        disabled
        options={[{ value: "left", label: "Venstre" }, { value: "right", label: "Høyre" }]}
      />,
    );
    for (const radio of screen.getAllByRole("radio")) expect(radio).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByLabelText("Venstre"));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("banner", () => {
  it("error banner: Error Blush, Rose Edge, Wine, alert pictogram, title and lines", () => {
    render(<Banner kind="error" title="Feil e-post eller passord" lines={["Prøv igjen, eller bruk demo-kontoen."]} />);
    const banner = screen.getByRole("alert");
    expect(classes(banner)).toEqual(
      expect.arrayContaining([
        "bg-(color:--banner-error-background-color)",
        "border-error-line",
        "text-(color:--banner-error-text-color)",
        "rounded-(--banner-error-rounded)",
        "border-[1.5px]",
      ]),
    );
    expect(banner.querySelector('[data-pictogram="alert"]')).not.toBeNull();
    expect(screen.getByText("Prøv igjen, eller bruk demo-kontoen.")).toBeTruthy();
    expect(banner.getAttribute("data-compact")).toBeNull();
  });

  it("repeated lines all render", () => {
    render(<Banner kind="error" title="Feil" lines={["Prøv igjen.", "Prøv igjen."]} />);
    expect(screen.getAllByText("Prøv igjen.")).toHaveLength(2);
  });

  it("info banner uses Quiet Lilac, Control Edge and navy; no lines = compact", () => {
    render(<Banner kind="info" title="Fikk ikke laget utkast nå" />);
    const banner = screen.getByRole("status");
    expect(classes(banner)).toEqual(
      expect.arrayContaining(["bg-(color:--banner-info-background-color)", "border-control-edge", "text-(color:--banner-info-text-color)"]),
    );
    expect(banner.getAttribute("data-compact")).toBe("true");
    expect(banner.querySelector('[data-pictogram="info"]')).not.toBeNull();
  });
});

describe("avatar and header", () => {
  it.each([
    ["  emma", "E"],
    ["Åse", "Å"],
    ["E\u0301mma", "\u00c9"],
    ["A\u030ase", "\u00c5"],
    ["", "?"],
    ["   ", "?"],
    [null, "?"],
  ])("initialOf(%j) is %s", (name, initial) => {
    expect(initialOf(name)).toBe(initial);
  });

  it("avatar is navy on Quiet Lilac, 44 px in headers and 64 px in the card; empty is a dashed slot", () => {
    const { container } = render(
      <>
        <Avatar name="Emma" />
        <Avatar name="Emma" size="card" />
        <Avatar name="" />
      </>,
    );
    const [header, card, empty] = container.querySelectorAll('[data-slot="avatar"]');
    expect(header.getAttribute("aria-hidden")).toBe("true");
    expect(header.textContent).toBe("E");
    expect(classes(header)).toEqual(
      expect.arrayContaining(["bg-(color:--avatar-background-color)", "text-(color:--avatar-text-color)", "size-(--avatar-size)"]),
    );
    expect(classes(card)).toEqual(expect.arrayContaining(["size-16", "rounded-card"]));
    expect(empty.textContent).toBe("?");
    expect(classes(empty)).toContain("border-dashed");
  });

  it("header renders the title, subline, back circle and right slot", () => {
    render(<ScreenHeader title="Legg inn søvn" subline="Lørdag 12. desember" back="/sovn" right={<Avatar name="Emma" />} />);
    expect(screen.getByRole("heading", { level: 1, name: "Legg inn søvn" })).toBeTruthy();
    expect(screen.getByText("Lørdag 12. desember")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Tilbake" }).getAttribute("href")).toBe("/sovn");
  });
});
