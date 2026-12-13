import { expect, test, type Page } from "@playwright/test";
import { checkBoard, checkScreen, resetDemo, signInDemo } from "./support";

// UJ-4 (Story 7.6): log a dirty diaper with colour and consistency from the Bleie tab, see it
// in the "I dag" band and in today's day view, and delete it there. Plus the five-tab bar at
// 360 px (Story 7.3), whatever the project's viewport.

test.beforeEach(() => resetDemo());

const DIAPERS_POST = /\/api\/children\/[^/]+\/diapers$/;
const COMMENT = "Logget av UJ-4";

async function openTab(page: Page, name: "Oversikt" | "Bleie") {
  await page.getByRole("navigation", { name: "Hovedmeny" }).getByRole("link", { name }).click();
}

/** The Oslo wall clock of an instant, "HH:MM" (the browser runs in Oslo). */
const osloClock = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

test("UJ-4: Bleie tab → Skitten, Brun, Myk → in the band and today's day view → delete", async ({ page }) => {
  await signInDemo(page);
  const band = page.locator('[data-slot="day-band"]');
  const diaperTiles = band.locator('[data-slot="day-tile"][data-role="diaper"]');
  await expect(page.getByRole("link", { name: "Legg til bleie" })).toHaveAttribute("href", "/bleier/ny?fra=/oversikt");
  const tilesBefore = await diaperTiles.count();
  await checkScreen(page, "oversikt");
  await checkBoard(page, "oversikt");

  // The Bleie tab: the primary, the last demo diaper and today's count.
  await openTab(page, "Bleie");
  await expect(page).toHaveURL(/\/bleier$/);
  await expect(page.getByRole("heading", { level: 1, name: "Bleie" })).toBeVisible();
  await expect(page.locator('[data-slot="last-diaper"]')).toContainText("Siste bleie");
  await checkScreen(page, "bleier");

  // The form: Type first, then the detail chips that only Skitten and Begge show.
  await page.getByRole("link", { name: "Nytt bleieskift" }).click();
  await expect(page).toHaveURL(/\/bleier\/ny$/);
  await expect(page.getByRole("heading", { level: 1, name: "Nytt bleieskift" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Farge" })).toHaveCount(0);
  const chip = (group: string, label: string) =>
    page.getByRole("radiogroup", { name: group, exact: true }).locator("label", { hasText: new RegExp(`^${label}$`) });
  await chip("Type", "Skitten").click();
  await chip("Farge", "Brun").click();
  await chip("Konsistens", "Myk").click();
  await page.getByLabel("Kommentar").fill(COMMENT);
  await checkScreen(page, "bleier/ny with Skitten");
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && DIAPERS_POST.test(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Lagre bleieskift" }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body).toMatchObject({ kind: "dirty", colour: "brown", consistency: "soft", comment: COMMENT });
  const diaperId: string = body.id;
  const clock = osloClock(body.changed_at);

  // Back on the Bleie tab, the new diaper is the last one.
  await expect(page).toHaveURL(/\/bleier$/);
  await expect(page.locator('[data-slot="last-diaper"]')).toContainText(`Siste bleie kl. ${clock}`);
  await expect(page.locator('[data-slot="last-diaper"]')).toContainText("Skitten ·");

  // In the band: one diaper tile more, the newest with the kind as its detail.
  await openTab(page, "Oversikt");
  await expect(diaperTiles).toHaveCount(tilesBefore + 1);
  await expect(diaperTiles.filter({ hasText: clock }).filter({ hasText: "skitten" }).last()).toBeVisible();
  await checkScreen(page, "oversikt with the diaper");
  await checkBoard(page, "oversikt with the diaper");

  // Today's day view lists it with its details; delete it with the inline confirmation.
  await band.getByRole("link", { name: "I dag" }).click();
  await expect(page).toHaveURL(/\/oversikt\/\d{4}-\d{2}-\d{2}$/);
  const row = page.locator(`[data-slot="entry-row"][data-entry-id="${diaperId}"]`);
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute("data-role", "diaper");
  await expect(row).toContainText(`${clock}Bleie · skitten`);
  await expect(row).toContainText(`brun · myk · ${COMMENT}`);
  await expect(page.getByText(/· \d+ måltid(er)? · \d+ bleie(r)?$/)).toBeVisible();
  await checkScreen(page, "today's day view with the diaper", { formBlock: false });
  await row.locator('[data-slot="delete-control"]').click();
  const confirm = row.getByRole("group");
  await expect(confirm).toContainText(`Slette bleie kl. ${clock}?`);
  await expect(confirm).toContainText("Kan ikke angres.");
  await checkScreen(page, "day view diaper delete confirmation", { formBlock: false });
  const deleted = page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().endsWith(`/diapers/${diaperId}`));
  await confirm.getByRole("button", { name: "Slett" }).click();
  expect((await deleted).status()).toBe(204);
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-slot="entry-row"]').first()).toBeVisible();
  await expect(row).toHaveCount(0);

  // Back on Oversikt the band has its demo diapers again.
  await page.getByRole("link", { name: "Tilbake" }).click();
  await expect(page).toHaveURL(/\/oversikt$/);
  await expect(diaperTiles).toHaveCount(tilesBefore);
});

test("UJ-4: the five-tab bar fits at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await signInDemo(page);
  const nav = page.getByRole("navigation", { name: "Hovedmeny" });
  const tabs = nav.getByRole("link");
  await expect(tabs).toHaveText(["Oversikt", "Søvn", "Mat", "Bleie", "Profil"]);
  const boxes = await tabs.evaluateAll((links) =>
    links.map((a) => {
      const r = a.getBoundingClientRect();
      // The label is the link's own text node (after the pictogram pill): one client rect per line.
      const label = [...a.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) ?? a;
      const range = document.createRange();
      range.selectNodeContents(label);
      return { left: r.left, right: r.right, width: r.width, height: r.height, lines: range.getClientRects().length };
    }),
  );
  for (const [i, box] of boxes.entries()) {
    expect(box.width, `tab ${i} width`).toBeGreaterThanOrEqual(44);
    expect(box.height, `tab ${i} height`).toBeGreaterThanOrEqual(44);
    expect(box.lines, `tab ${i} label on one line`).toBe(1);
    if (i > 0) expect(box.left, `tab ${i} does not overlap the one before`).toBeGreaterThanOrEqual(boxes[i - 1].right - 0.5);
  }
  expect(boxes.at(-1)!.right).toBeLessThanOrEqual(360.5);
  await openTab(page, "Bleie");
  await expect(nav.getByRole("link", { name: "Bleie" })).toHaveAttribute("aria-current", "page");
  await checkScreen(page, "bleier at 360");
});
