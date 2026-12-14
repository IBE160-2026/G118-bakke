import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

// Shared steps for the journey specs (Story 6.1): demo reset and sign-in, the screen check
// every visited screen must pass, and Oslo calendar helpers.

/** The repository root, where `docker-compose.yml` lives. */
const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const COMPOSE_PROJECT = process.env.E2E_COMPOSE_PROJECT ?? "barneloggen";

/**
 * Wipe and regenerate the demo account (`cli reset-demo`) in the compose stack's backend, so
 * every journey starts from the same four weeks of demo data whatever ran before it.
 */
export function resetDemo(): void {
  execFileSync(
    "docker",
    ["compose", "-p", COMPOSE_PROJECT, "exec", "-T", "backend", "python", "-m", "app.cli", "reset-demo"],
    { cwd: REPO_ROOT, stdio: "pipe", timeout: 60_000 },
  );
}

/** The journeys assume Mock Mode (deterministic drafts, no paid calls): stop early otherwise. */
export async function expectMockMode(page: Page): Promise<void> {
  const health = await page.request.get("/api/health");
  expect(health.status(), "the stack answers /api/health").toBe(200);
  expect((await health.json()).ai_mode, "the stack runs in Mock Mode (no OPENROUTER_API_KEY)").toBe("mock");
}

/** From a signed-out start, "Prøv demo" lands on Oversikt with Emma's board. */
export async function signInDemo(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page).toHaveURL(/\/logg-inn$/);
  await expect(page.getByRole("button", { name: "Prøv demo" })).toBeVisible();
  await checkScreen(page, "logg-inn");
  await page.getByRole("button", { name: "Prøv demo" }).click();
  await expect(page).toHaveURL(/\/oversikt$/);
  await expect(page.getByRole("heading", { level: 1, name: "Emma" })).toBeVisible();
  await expect(page.locator('[data-slot="day-band"]')).toBeVisible();
}

// --- The screen check ------------------------------------------------------------------------

const MIN_TARGET = 44;
const COLUMN_MAX = 640;
const FORM_MAX = 480;
/** Sub-pixel rounding in getBoundingClientRect. */
const SLACK = 0.5;

type ScreenReport = {
  viewport: number;
  scrollWidth: number;
  clientWidth: number;
  smallTargets: string[];
  column: { left: number; right: number; width: number } | null;
  formBlocks: { left: number; right: number; content: number }[];
  wideControls: string[];
};

/**
 * The accessibility basics on the screen as it is now (UX-GAP3, NFR11):
 * - no horizontal page scroll (`scrollWidth ≤ clientWidth`);
 * - every visible button, link, input, select, textarea and choice chip is at least 44×44 px
 *   (a chip's native radio is visually hidden, so the chip around it is measured instead);
 * - from a 640 px viewport (the 1280 px run of the AC, and 640 itself): the column is centred
 *   and at most 640 px wide, every form block's content is centred and at most 480 px wide,
 *   and no form control is wider than 480 px.
 */
export async function checkScreen(page: Page, screen: string, { formBlock = true }: { formBlock?: boolean } = {}): Promise<void> {
  const report = await page.evaluate(
    ({ minTarget, formMax, slack }): ScreenReport => {
      const doc = document.documentElement;
      const describe = (el: Element, r: DOMRect) => {
        const name = el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
        return `<${el.tagName.toLowerCase()}${el.getAttribute("type") ? ` type=${el.getAttribute("type")}` : ""}> "${name}" ${Math.round(r.width)}×${Math.round(r.height)}`;
      };
      const shown = (el: Element) => {
        if (!el.checkVisibility({ checkVisibilityCSS: true })) return null;
        if (el.closest('[aria-hidden="true"], [inert]')) return null;
        const r = el.getBoundingClientRect();
        // A visually hidden (sr-only) native control: its label or chip is the target.
        if (r.width <= 1 || r.height <= 1) return null;
        return r;
      };

      const targets = document.querySelectorAll(
        'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], label:has(> input[type="radio"]), label:has(> input[type="checkbox"])',
      );
      const smallTargets: string[] = [];
      for (const el of targets) {
        const r = shown(el);
        if (r && (r.width < minTarget - slack || r.height < minTarget - slack)) smallTargets.push(describe(el, r));
      }

      const main = document.querySelector('[data-slot="column"]');
      const mr = main?.getBoundingClientRect();
      const formBlocks = [...document.querySelectorAll('[data-slot="form-block"]')].flatMap((el) => {
        const r = shown(el);
        if (!r) return [];
        const style = getComputedStyle(el);
        const content = r.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return [{ left: r.left, right: r.right, content }];
      });
      const wideControls: string[] = [];
      for (const el of document.querySelectorAll(
        'button, input:not([type="hidden"]), select, textarea, label:has(> input[type="radio"])',
      )) {
        const r = shown(el);
        if (r && r.width > formMax + slack) wideControls.push(describe(el, r));
      }

      return {
        viewport: window.innerWidth,
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        smallTargets,
        column: mr ? { left: mr.left, right: mr.right, width: mr.width } : null,
        formBlocks,
        wideControls,
      };
    },
    { minTarget: MIN_TARGET, formMax: FORM_MAX, slack: SLACK },
  );

  const at = `${screen} at ${report.viewport} px`;
  expect(report.scrollWidth, `${at}: horizontal page scroll`).toBeLessThanOrEqual(report.clientWidth);
  expect(report.smallTargets, `${at}: targets under ${MIN_TARGET}×${MIN_TARGET} px`).toEqual([]);

  if (report.viewport >= COLUMN_MAX) {
    expect(report.column, `${at}: the column`).not.toBeNull();
    const column = report.column!;
    expect(column.width, `${at}: column width`).toBeLessThanOrEqual(COLUMN_MAX + SLACK);
    expect(Math.abs(column.left - (report.clientWidth - column.right)), `${at}: column centred`).toBeLessThanOrEqual(1);
    // Screens with form content must have it measured; only the day view (rows) has none.
    if (formBlock) expect(report.formBlocks.length, `${at}: form blocks found`).toBeGreaterThan(0);
    for (const block of report.formBlocks) {
      expect(block.content, `${at}: form content width`).toBeLessThanOrEqual(FORM_MAX + SLACK);
      const centre = (block.left + block.right) / 2;
      expect(Math.abs(centre - (column.left + column.right) / 2), `${at}: form block centred`).toBeLessThanOrEqual(1);
    }
    expect(report.wideControls, `${at}: form controls wider than ${FORM_MAX} px`).toEqual([]);
  }
}

/**
 * The Oversikt board's own layout (deferred real-browser checks of Stories 5.1 and 5.2): the
 * day band spans the whole column, the week legend stays on one line with at least 8 px to spare
 * (a few px of font metrics must not wrap it), and the week rows span the column less the 16 px
 * gutters.
 */
export async function checkBoard(page: Page, screen: string): Promise<void> {
  const board = await page.evaluate(() => {
    const width = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().width ?? null;
    const legend = document.querySelector('[data-slot="week-legend"]');
    const items = legend ? [...legend.children].map((li) => li.getBoundingClientRect().top) : [];
    const last = legend?.lastElementChild?.getBoundingClientRect().right ?? null;
    const legendEnd = legend ? legend.getBoundingClientRect().right - parseFloat(getComputedStyle(legend).paddingRight) : null;
    return {
      column: width('[data-slot="column"]'),
      band: width('[data-slot="day-band"]'),
      legendLines: new Set(items.map((top) => Math.round(top))).size,
      legendSpare: last === null || legendEnd === null ? null : legendEnd - last,
      rows: [...document.querySelectorAll('[data-slot="week-row"]')].map((el) => el.getBoundingClientRect().width),
    };
  });
  const at = `${screen} at ${page.viewportSize()?.width} px`;
  expect(board.band, `${at}: the day band spans the column`).toBeCloseTo(board.column!, 0);
  expect(board.legendLines, `${at}: the week legend on one line`).toBe(1);
  expect(board.legendSpare, `${at}: the week legend has room to spare`).toBeGreaterThanOrEqual(8);
  expect(board.rows.length, `${at}: six week rows`).toBe(6);
  for (const row of board.rows) expect(row, `${at}: a week row spans the column less its gutters`).toBeCloseTo(board.column! - 32, 0);
}

// --- Oslo calendar -----------------------------------------------------------------------------

const OSLO = "Europe/Oslo";

/** The Oslo calendar day of `at` as YYYY-MM-DD (the app's day keys; the browser runs in Oslo). */
export function osloDay(at: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: OSLO, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Minutes after Oslo midnight at `at`. */
export function osloMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: OSLO, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return get("hour") * 60 + get("minute");
}

/** The YYYY-MM-DD `days` calendar days before `day` (calendar arithmetic, DST-proof). */
export function daysBefore(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d - days));
  return date.toISOString().slice(0, 10);
}

/** The UTC instant of Oslo wall-clock `hh:mm` on `day`. */
export function osloInstant(day: string, hh: number, mm: number): Date {
  // Start from the same wall time read as UTC, then correct by Oslo's offset at that moment.
  const guess = new Date(`${day}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00Z`);
  const offset = osloMinutes(guess) - (hh * 60 + mm);
  const wrapped = ((((offset % 1440) + 1440 + 720) % 1440) - 720);
  return new Date(guess.getTime() - wrapped * 60_000);
}

/**
 * UJ-1's device clock. The design sentence says "klokken 10", which the AI guard reads as the
 * most recent 10:00 or 22:00: before 10:05 Oslo time that is yesterday's 22:00, from 22:00 it
 * is tonight's 22:00, and either way the meal would not be today's 10:00 tile. Outside
 * 10:05–21:50 (or with `E2E_UJ1_CLOCK=fixed`) the browser clock is pinned to yesterday 14:30 Oslo,
 * the design fixture's `client_local_time`, and runs on from there; otherwise it is the real
 * clock (null). The server keeps the real clock: yesterday 10:00 is in its past.
 */
export function uj1DeviceClock(now = new Date(), mode = process.env.E2E_UJ1_CLOCK): Date | null {
  const minutes = osloMinutes(now);
  if (mode !== "fixed" && minutes >= 10 * 60 + 5 && minutes < 21 * 60 + 50) return null;
  return osloInstant(daysBefore(osloDay(now), 1), 14, 30);
}
