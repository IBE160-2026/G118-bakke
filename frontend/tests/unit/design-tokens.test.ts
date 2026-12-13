import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

// Token-drift guard (AD-22, AD-23): root DESIGN.md frontmatter is the single token source,
// and globals.css must declare every token exactly once with the same value.
// Runs on the host; the Docker build context (frontend/) does not contain DESIGN.md.
const designMd = readFileSync(new URL("../../../DESIGN.md", import.meta.url), "utf8");
const globalsCss = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");

type Frontmatter = {
  colors: Record<string, string>;
  typography: Record<string, Record<string, string | number>>;
  rounded: Record<string, string>;
  spacing: Record<string, string>;
  components: Record<string, Record<string, string>>;
};

function frontmatter(md: string): Frontmatter {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) throw new Error("DESIGN.md has no frontmatter");
  return parse(match[1]) as Frontmatter;
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const REF_NAMESPACE: Record<string, string> = { colors: "color", typography: "text", rounded: "radius" };

function resolveRef(value: string): string {
  const ref = value.match(/^\{(\w+)\.([\w-]+)\}$/);
  if (!ref) return value;
  const ns = REF_NAMESPACE[ref[1]];
  if (!ns) throw new Error(`unknown token reference ${value}`);
  return `var(--${ns}-${ref[2]})`;
}

/** The CSS custom properties DESIGN.md requires, by the naming rules in globals.css. */
function expectedTokens(fm: Frontmatter): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(fm.colors)) out.set(`--color-${k}`, v);
  for (const [k, t] of Object.entries(fm.typography)) {
    out.set(`--text-${k}`, String(t.fontSize));
    out.set(`--text-${k}--font-weight`, String(t.fontWeight));
    if (t.letterSpacing !== undefined) out.set(`--text-${k}--letter-spacing`, String(t.letterSpacing));
    if (t.lineHeight !== undefined) out.set(`--text-${k}--line-height`, String(t.lineHeight));
  }
  for (const [k, v] of Object.entries(fm.rounded)) out.set(`--radius-${k}`, v);
  for (const [k, v] of Object.entries(fm.spacing)) out.set(`--spacing-${k}`, v);
  for (const [c, props] of Object.entries(fm.components)) {
    for (const [p, v] of Object.entries(props)) out.set(`--${c}-${kebab(p)}`, resolveRef(String(v)));
  }
  return out;
}

/** All custom-property declarations in a stylesheet, comments stripped. */
function declarations(css: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of body.matchAll(/(--[\w-]+(?:-\*)?)\s*:\s*([^;{}]+);/g)) {
    const list = out.get(m[1]) ?? [];
    list.push(m[2].trim());
    out.set(m[1], list);
  }
  return out;
}

const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();

/** Problems found, one line per token; empty when globals.css matches DESIGN.md. */
function drift(css: string, expected: Map<string, string>): string[] {
  const decl = declarations(css);
  const problems: string[] = [];
  for (const [name, value] of expected) {
    const found = decl.get(name) ?? [];
    if (found.length === 0) problems.push(`${name} missing (DESIGN.md: ${value})`);
    else if (found.length > 1) problems.push(`${name} declared ${found.length} times`);
    else if (norm(found[0]) !== norm(value)) problems.push(`${name} is ${found[0]}, DESIGN.md says ${value}`);
  }
  return problems;
}

/** Declarations in the `@theme static` token block that DESIGN.md does not define. */
function stale(css: string, expected: Map<string, string>): string[] {
  const block = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/@theme static\s*\{([^}]*)\}/);
  if (!block) return ["no @theme static block"];
  const allowed = new Set(["--font-sans"]);
  return [...declarations(block[1]).keys()]
    .filter((name) => !name.endsWith("-*") && !allowed.has(name) && !expected.has(name))
    .map((name) => `${name} is not in DESIGN.md`);
}

const fm = frontmatter(designMd);
const expected = expectedTokens(fm);

describe("DESIGN.md token drift", () => {
  it("covers every frontmatter group", () => {
    expect(Object.keys(fm.colors).length).toBeGreaterThanOrEqual(20);
    expect(expected.get("--color-navy")).toBe("#1f2a6b");
    expect(expected.get("--button-primary-height")).toBe("56px");
    expect(expected.get("--button-primary-background-color")).toBe("var(--color-navy)");
    expect(expected.get("--text-body-sm--line-height")).toBe("19px");
  });

  it("globals.css declares every token once with the DESIGN.md value", () => {
    expect(drift(globalsCss, expected)).toEqual([]);
  });

  it("fails when a token differs, is missing or is declared twice", () => {
    const changed = globalsCss.replace("--color-navy: #1f2a6b;", "--color-navy: #1f2a6c;");
    expect(drift(changed, expected)).toEqual(["--color-navy is #1f2a6c, DESIGN.md says #1f2a6b"]);

    const missing = globalsCss.replace(/\s*--radius-card: 18px;/, "");
    expect(drift(missing, expected)).toEqual(["--radius-card missing (DESIGN.md: 18px)"]);

    const twice = `${globalsCss}\n:root { --spacing-gutter: 16px; }`;
    expect(drift(twice, expected)).toEqual(["--spacing-gutter declared 2 times"]);
  });

  it("has no token that DESIGN.md does not define", () => {
    expect(stale(globalsCss, expected)).toEqual([]);
    const withStray = globalsCss.replace("--color-navy: #1f2a6b;", "--color-navy: #1f2a6b;\n  --color-error-edge: #e08f8f;");
    expect(stale(withStray, expected)).toEqual(["--color-error-edge is not in DESIGN.md"]);
  });

  it("loads Lexend with the DESIGN.md family as the fallback", () => {
    const families = new Set(Object.values(fm.typography).map((t) => String(t.fontFamily)));
    expect(families).toEqual(new Set(["Lexend, sans-serif"]));
    const fontSans = declarations(globalsCss).get("--font-sans") ?? [];
    expect(fontSans).toHaveLength(1);
    expect(fontSans[0]).toBe('"Lexend Variable", Lexend, sans-serif');
    const layout = readFileSync(new URL("../../src/app/layout.tsx", import.meta.url), "utf8");
    expect(layout).toContain('import "@fontsource-variable/lexend";');
  });

  it("sets tabular numerals on body, clears shadows and has no dark mode", () => {
    const css = globalsCss.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/body\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
    for (const ns of ["--shadow-*", "--inset-shadow-*", "--drop-shadow-*", "--text-shadow-*"]) {
      expect(declarations(css).get(ns)).toEqual(["initial"]);
    }
    expect(css).not.toMatch(/\.dark\b|prefers-color-scheme|@custom-variant dark/);
  });
});
