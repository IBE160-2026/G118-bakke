// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/oversikt" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({ back: vi.fn() }) }));

import { AppShell, AuthShell, FormBlock, FullWidth } from "@/components/ui/layout";
import { activeTab, hidesTabBar, TABS } from "@/components/ui/tab-bar";

afterEach(cleanup);

const classes = (el: Element) => el.getAttribute("class")?.split(/\s+/) ?? [];

describe("tab bar", () => {
  it.each([
    ["/oversikt", "/oversikt"],
    ["/oversikt/2026-12-11", "/oversikt"],
    ["/sovn/ny", "/sovn"],
    ["/mat/ny", "/mat"],
    ["/bleier", "/bleier"],
    ["/bleier/ny", "/bleier"],
    ["/bleierx", null],
    ["/profil", "/profil"],
    ["/matkatalog", null],
    ["/barn/ny", null],
  ])("%s belongs to %s", (path, tab) => {
    expect(activeTab(path)).toBe(tab);
  });

  it("has five tabs in the order Oversikt, Søvn, Mat, Bleie, Profil (Story 7.3)", () => {
    expect(TABS.map((t) => [t.label, t.href, t.icon])).toEqual([
      ["Oversikt", "/oversikt", "overview"],
      ["Søvn", "/sovn", "moon"],
      ["Mat", "/mat", "spoon"],
      ["Bleie", "/bleier", "diaper"],
      ["Profil", "/profil", "profile"],
    ]);
  });

  it("shows five items with the active one marked, inside a 640 px row", () => {
    nav.pathname = "/sovn/ny";
    render(<AppShell>innhold</AppShell>);
    const bar = screen.getByRole("navigation", { name: "Hovedmeny" });
    expect(classes(bar)).toEqual(
      expect.arrayContaining(["fixed", "inset-x-0", "bottom-0", "bg-(color:--tab-bar-background-color)", "border-t", "border-line"]),
    );
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Oversikt", "Søvn", "Mat", "Bleie", "Profil"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/oversikt", "/sovn", "/mat", "/bleier", "/profil"]);
    const active = screen.getByRole("link", { current: "page" });
    expect(active.textContent).toBe("Søvn");
    expect(classes(active)).toEqual(expect.arrayContaining(["text-(color:--tab-item-active-text-color)", "font-semibold"]));
    expect(classes(active.querySelector("span")!)).toEqual(
      expect.arrayContaining(["bg-(color:--tab-item-active-background-color)", "w-(--tab-item-active-width)", "h-(--tab-item-active-height)"]),
    );
    expect(classes(screen.getByRole("link", { name: "Mat" }))).toContain("text-(color:--tab-bar-text-color)");
    expect(classes(bar.querySelector("ul")!)).toEqual(expect.arrayContaining(["max-w-160", "mx-auto", "h-(--tab-bar-height)", "grid-cols-5"]));
    // The column leaves room for the fixed bar.
    expect(screen.getByRole("main").className).toContain("--tab-bar-height");
  });

  it("is hidden on /barn/ny and in (auth), with no bottom padding for it", () => {
    expect(hidesTabBar("/barn/ny")).toBe(true);
    expect(hidesTabBar("/barn")).toBe(false);
    nav.pathname = "/barn/ny";
    render(<AppShell>innhold</AppShell>);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByRole("main").className).not.toContain("--tab-bar-height");
    cleanup();
    nav.pathname = "/logg-inn";
    render(<AuthShell>innhold</AuthShell>);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

describe("wide column", () => {
  it("centres the column at 640 px, form content at 480 px, and offers a full-width slot", () => {
    nav.pathname = "/oversikt";
    render(
      <AppShell>
        <FullWidth className="band">band</FullWidth>
        <FormBlock>skjema</FormBlock>
      </AppShell>,
    );
    expect(classes(screen.getByRole("main"))).toEqual(expect.arrayContaining(["mx-auto", "w-full", "max-w-160", "min-w-0"]));
    expect(classes(screen.getByText("skjema"))).toEqual(
      expect.arrayContaining(["mx-auto", "w-full", "px-gutter", "max-w-[calc(480px+2*var(--spacing-gutter))]"]),
    );
    // The hooks the Playwright screen check measures (Story 6.1).
    expect(screen.getByRole("main").dataset.slot).toBe("column");
    expect(screen.getByText("skjema").dataset.slot).toBe("form-block");
    expect(classes(screen.getByText("band"))).toEqual(expect.arrayContaining(["w-full", "band"]));
  });
});

// Source rules that review would otherwise have to catch by eye.
// Vitest runs from frontend/ (import.meta.url is not a file: URL under jsdom).
const SRC = join(process.cwd(), "src");
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(tsx?|css)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}
const files = sources(SRC).map((path) => ({ path: path.replaceAll("\\", "/"), text: readFileSync(path, "utf8") }));

describe("design rules in source", () => {
  it("does not use lucide-react in our own components", () => {
    // AD-23: lucide-react is allowed only inside shadcn internals; none use it today.
    expect(files.filter((f) => f.text.includes("lucide-react")).map((f) => f.path)).toEqual([]);
  });

  it("keeps role colours inside the role map (Roles Only Rule)", () => {
    // Any utility prefix or variable reference to a role token, outside the role map and
    // the token declarations.
    const roleToken = /(?:sleep|breast|bottle|solids|diaper)-(?:fill|ink)\b/;
    const allowed = ["components/ui/roles.ts", "app/globals.css"];
    const offenders = files.filter((f) => !allowed.some((a) => f.path.endsWith(a)) && roleToken.test(f.text));
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it("has no shadows, rings, uppercase or dark variants", () => {
    const banned = /(?<![\w-])(?:shadow|ring|inset-ring|drop-shadow|uppercase|tracking-widest)(?![\w])|(?<![\w-])(?:shadow|ring|inset-ring|inset-shadow|drop-shadow|text-shadow)-[\w[(]|\bdark:/;
    const offenders = files.filter((f) => /\.tsx?$/.test(f.path) && banned.test(f.text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")));
    expect(offenders.map((f) => f.path)).toEqual([]);
  });
});
