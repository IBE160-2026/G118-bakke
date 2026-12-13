import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";
import { beforeAll, describe, expect, it } from "vitest";

// Compiles globals.css the way `next build` does (PostCSS + Tailwind, scanning src/), so a
// renamed token or a class that generates nothing fails here and not in the browser.
const ROOT = process.cwd();
const GLOBALS = join(ROOT, "src/app/globals.css");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

let css = "";
beforeAll(async () => {
  const result = await postcss([tailwindcss({ base: ROOT })]).process(readFileSync(GLOBALS, "utf8"), { from: GLOBALS });
  css = result.css;
}, 60_000);

const escape = (cls: string) => cls.replace(/[^\w-]/g, (c) => `\\${c}`);

describe("compiled Tailwind output", () => {
  it.each([
    "h-(--button-primary-height)",
    "bg-(color:--button-primary-background-color)",
    "text-title-lg",
    "bg-surface/55",
    "gap-tile-gap",
    "px-gutter",
    "px-inset",
    "rounded-(--field-rounded)",
    "outline-danger",
    "bg-sleep-fill",
    "focus:outline-breast-ink",
    "bg-diaper-fill",
    "text-diaper-ink",
    "border-diaper-ink",
    "grid-cols-5",
    "-rotate-45",
    "rounded-[50%_0_50%_50%]",
    "max-w-160",
    "h-(--tab-bar-height)",
    "motion-safe:animate-[tile-land_180ms_ease-out]",
    "h-(--add-tile-height)",
    "h-(--week-row-height)",
    "rounded-(--week-row-rounded)",
    "border-[1.2px]",
    "text-[11.5px]",
    "w-[7px]",
    "w-[18px]",
    "rounded-[1.5px]",
    "rounded-[3px]",
    "top-[33px]",
    "top-[41px]",
    "top-[42px]",
    "right-[34px]",
    "min-h-[120px]",
    "rounded-card-lg",
  ])("generates %s", (cls) => {
    expect(css).toContain(`.${escape(cls)}`);
  });

  it("declares the tile landing keyframes the landing class animates", () => {
    expect(css).toMatch(/@keyframes tile-land\s*\{/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\)[\s\S]*animation: tile-land 180ms ease-out/);
  });

  it("has no shadow scale, so shadow utilities generate nothing", () => {
    // Bare `ring` can still be generated from a word in a comment; using it as a class is
    // caught by the source rules in shell.test.tsx.
    expect(css).not.toMatch(/--(?:shadow|inset-shadow|drop-shadow|text-shadow)-[\w]+\s*:/);
    expect(css).not.toMatch(/\.(?:shadow|inset-shadow|drop-shadow|text-shadow)-[\w-]+\s*\{/);
  });

  it("every custom property a component references is declared", () => {
    const declared = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const missing: string[] = [];
    for (const file of sources(join(ROOT, "src"))) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/(?:\((?:color:)?|var\()(--[\w-]+)/g)) {
        if (!m[1].startsWith("--tw-") && !declared.has(m[1])) missing.push(`${file}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
