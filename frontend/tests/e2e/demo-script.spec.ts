import { expect, test, type Page } from "@playwright/test";
import { checkBoard, checkScreen, daysBefore, expectMockMode, resetDemo, signInDemo } from "./support";

// The README's demo script (Story 6.2, SM-5), step for step on a fresh `reset-demo`: log in,
// a sleep, a meal from a sentence, the food catalog, the overview, a diaper change on the Bleie
// tab, and that meal deleted again
// from today's day view through the "I dag" link. No error may show on the way: no uncaught
// page error, no 5xx from the API, and no 4xx once signed in (before that, the session check
// answers 401 by design). The sentence has no clock time, so the meal lands "now"
// at any hour, and "mango" is not in the demo seed, so it is a new food in the catalog.

const SENTENCE = "Emma spiste en halv banan og litt mango";
const MEALS_POST = /\/api\/children\/[^/]+\/meals$/;
const SLEEPS_POST = /\/api\/children\/[^/]+\/sleeps$/;
const DIAPERS_POST = /\/api\/children\/[^/]+\/diapers$/;

test.beforeEach(() => resetDemo());

async function openTab(page: Page, name: "Oversikt" | "Søvn" | "Mat" | "Bleie") {
  await page.getByRole("navigation", { name: "Hovedmeny" }).getByRole("link", { name }).click();
}

test("demo script: login, sleep, meal by sentence, catalog, overview, diaper, delete from today", async ({ page }) => {
  const problems: string[] = [];
  let signedIn = false;
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= (signedIn ? 400 : 500)) {
      problems.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
    }
  });
  await expectMockMode(page);

  // 1. "Prøv demo": Oversikt with Emma's day band and six week rows.
  await signInDemo(page);
  signedIn = true;
  // Today and yesterday as the browser (in Oslo, like DEMO_TZ) sees them.
  const today = await page.evaluate(() =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()),
  );
  const band = page.locator('[data-slot="day-band"]');
  await expect(band.getByRole("link", { name: "I dag" })).toBeVisible();
  await expect(page.locator('[data-slot="week-row"]')).toHaveCount(6);
  await checkScreen(page, "oversikt");
  await checkBoard(page, "oversikt");

  // 2. Søvn: start a sleep, rate it "Rolig" and record the wake-up.
  await openTab(page, "Søvn");
  await expect(page).toHaveURL(/\/sovn$/);
  const cards = page.locator('[data-slot="sleep-card"]');
  const cardsBefore = await cards.count();
  const started = page.waitForResponse((r) => r.request().method() === "POST" && SLEEPS_POST.test(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Start søvn" }).click();
  expect((await started).status()).toBe(201);
  const rated = page.waitForResponse((r) => r.request().method() === "PATCH" && /\/sleeps\/[^/]+$/.test(r.url()));
  await page.getByRole("radiogroup", { name: "Hvordan var søvnen?", exact: true }).locator("label", { hasText: /^Rolig$/ }).click();
  expect((await rated).status()).toBe(200);
  const woken = page.waitForResponse((r) => r.request().method() === "PATCH" && /\/sleeps\/[^/]+$/.test(r.url()));
  await page.getByRole("button", { name: "Lagre oppvåkning" }).click();
  expect((await woken).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Start søvn" })).toBeVisible();
  await expect(cards).toHaveCount(cardsBefore + 1);
  await checkScreen(page, "sovn after the demo sleep");

  // 3. Oversikt → "Skriv en setning" → a mock draft → fill the missing amount → "Lagre måltid".
  await openTab(page, "Oversikt");
  await page.getByRole("link", { name: "Skriv en setning" }).click();
  const box = page.getByLabel("Beskriv det med en setning");
  await box.fill(SENTENCE);
  const draftAnswer = page.waitForResponse((r) => r.request().method() === "POST" && /\/ai\/meal-draft$/.test(r.url()));
  await page.getByRole("button", { name: "Lag utkast" }).click();
  expect((await draftAnswer).status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Sjekk utkastet" })).toBeVisible();
  await expect(page.getByText("Fast føde · ikke lagret ennå")).toBeVisible();
  const card = page.getByTestId("draft-card");
  await expect(card.getByLabel("Matvare 1", { exact: true })).toHaveValue("banan");
  await expect(card.getByLabel("Mengde, matvare 1", { exact: true })).toHaveValue("½");
  await expect(card.getByLabel("Matvare 2", { exact: true })).toHaveValue("mango");
  const missingAmount = card.getByLabel("Mengde, matvare 2", { exact: true });
  await expect(missingAmount).toHaveValue("");
  await expect(missingAmount).toHaveAttribute("placeholder", "?");
  await checkScreen(page, "mat/ny draft step");
  await missingAmount.fill("2 ss");
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && MEALS_POST.test(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Lagre måltid" }).click();
  const savedResponse = await saved;
  expect(savedResponse.status()).toBe(201);
  const mealId: string = (await savedResponse.json()).id;
  await expect(page).toHaveURL(/\/oversikt$/);
  const solidsTiles = band.locator('[data-slot="day-tile"][data-role="solids"]');
  await expect(solidsTiles.filter({ hasText: /banan/i }).filter({ hasText: "+1" }).last()).toBeVisible();
  await checkScreen(page, "oversikt after the meal");

  // 4. Mat: the new food tops the catalog, marked "Ny", logged once.
  await openTab(page, "Mat");
  await expect(page).toHaveURL(/\/mat$/);
  await expect(page.getByRole("heading", { name: "Matkatalog" })).toBeVisible();
  const newest = page.locator('[data-slot="food-row"]').first();
  await expect(newest).toContainText(/mango/i);
  await expect(newest).toContainText("Ny");
  await expect(newest).toContainText("1 gang");
  await expect(newest).toContainText("Første gang");
  await checkScreen(page, "mat with the catalog");

  // 5. Oversikt: open yesterday from its week row, then back.
  await openTab(page, "Oversikt");
  const yesterdayKey = daysBefore(today, 1);
  const yesterday = page.locator('[data-slot="week-row"]').first();
  await expect(yesterday).toHaveAttribute("data-day", yesterdayKey);
  await yesterday.click();
  await expect(page).toHaveURL(new RegExp(`/oversikt/${yesterdayKey}$`));
  await expect(page.locator('[data-slot="entry-row"]').first()).toBeVisible();
  await page.getByRole("link", { name: "Tilbake" }).click();
  await expect(page).toHaveURL(/\/oversikt$/);

  // 6. Bleie: "Nytt bleieskift" → Skitten, Gul, Myk → "Lagre bleieskift"; back on the tab, the
  // card "Siste bleie" shows the new change.
  await openTab(page, "Bleie");
  await expect(page).toHaveURL(/\/bleier$/);
  await page.getByRole("link", { name: "Nytt bleieskift" }).click();
  const chip = (group: string, label: string) =>
    page.getByRole("radiogroup", { name: group, exact: true }).locator("label", { hasText: new RegExp(`^${label}$`) });
  await chip("Type", "Skitten").click();
  await chip("Farge", "Gul").click();
  await chip("Konsistens", "Myk").click();
  await checkScreen(page, "bleier/ny with Skitten");
  const diaperSaved = page.waitForResponse((r) => r.request().method() === "POST" && DIAPERS_POST.test(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Lagre bleieskift" }).click();
  expect((await diaperSaved).status()).toBe(201);
  await expect(page).toHaveURL(/\/bleier$/);
  await expect(page.locator('[data-slot="last-diaper"]')).toContainText("Skitten ·");
  await checkScreen(page, "bleier after the demo diaper");
  await openTab(page, "Oversikt");

  // 7. "I dag" opens today's day view; delete the demo meal there with the inline confirmation.
  // count() does not wait: first wait for the band to show the demo meal (always today's), or a
  // band still loading after the tab switch counts 0.
  await expect(solidsTiles.filter({ hasText: /banan/i }).filter({ hasText: "+1" }).last()).toBeVisible();
  const tilesBefore = await solidsTiles.count();
  await band.getByRole("link", { name: "I dag" }).click();
  await expect(page).toHaveURL(new RegExp(`/oversikt/${today}$`));
  const row = page.locator(`[data-slot="entry-row"][data-entry-id="${mealId}"]`);
  await expect(row).toBeVisible();
  await checkScreen(page, "today's day view", { formBlock: false });
  await row.locator('[data-slot="delete-control"]').click();
  const deleted = page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().endsWith(`/meals/${mealId}`));
  await row.getByRole("group").getByRole("button", { name: "Slett" }).click();
  expect((await deleted).status()).toBe(204);
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-slot="entry-row"]').first()).toBeVisible();
  await expect(row).toHaveCount(0);

  // Back on Oversikt the band has one solids tile fewer.
  await page.getByRole("link", { name: "Tilbake" }).click();
  await expect(page).toHaveURL(/\/oversikt$/);
  await expect(solidsTiles).toHaveCount(tilesBefore - 1);

  expect(problems, "errors during the demo script").toEqual([]);
});
