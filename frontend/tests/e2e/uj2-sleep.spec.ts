import { expect, test, type Page } from "@playwright/test";
import { checkScreen, resetDemo, signInDemo } from "./support";

// UJ-2: a live sleep, a sleep logged after the fact across midnight, and an overlap that is
// refused. The after-the-fact sleep goes on the demo's empty day (today−3, AD-17), the one
// day whose night is free, reached in-app through its week row and the empty-day card.

const SLEEPS_POST = /\/api\/children\/[^/]+\/sleeps$/;

test.beforeEach(() => resetDemo());

async function openTab(page: Page, name: "Oversikt" | "Søvn") {
  await page.getByRole("navigation", { name: "Hovedmeny" }).getByRole("link", { name }).click();
}

test("UJ-2: start and wake a sleep, log 22:40–03:15 after the fact, an overlap is refused", async ({ page }) => {
  await signInDemo(page);
  // The generator's empty day (today−3 at the reset), read from the board the browser shows, so
  // a run across midnight still finds it.
  const emptyWeekRow = page.locator('[data-slot="week-row"]').filter({ hasText: "0 t 00 søvn · 0 mål" });
  await expect(emptyWeekRow).toHaveCount(1);
  const emptyDay = (await emptyWeekRow.getAttribute("data-day"))!;

  // --- Start a sleep and wake it up on the Søvn tab ------------------------------------------
  await openTab(page, "Søvn");
  await expect(page).toHaveURL(/\/sovn$/);
  await expect(page.getByRole("button", { name: "Start søvn" })).toBeVisible();
  await checkScreen(page, "sovn awake");
  const cards = page.locator('[data-slot="sleep-card"]');
  const cardsBefore = await cards.count();

  const started = page.waitForResponse((r) => r.request().method() === "POST" && SLEEPS_POST.test(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Start søvn" }).click();
  expect((await started).status()).toBe(201);
  await expect(page.getByRole("button", { name: "Lagre oppvåkning" })).toBeVisible();
  await checkScreen(page, "sovn sleeping");

  const woken = page.waitForResponse((r) => r.request().method() === "PATCH" && /\/sleeps\/[^/]+$/.test(r.url()));
  await page.getByRole("button", { name: "Lagre oppvåkning" }).click();
  expect((await woken).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Start søvn" })).toBeVisible();
  await expect(cards).toHaveCount(cardsBefore + 1);
  // Every completed sleep today shows its range and its duration.
  for (const card of await cards.all()) {
    await expect(card).toContainText(/\d{2}:\d{2}\s*–\s*\d{2}:\d{2}/);
    await expect(card).toContainText(/\d+ (min|t)/);
  }
  await checkScreen(page, "sovn after the wake-up");

  // --- 22:40–03:15 after the fact, on the empty day ------------------------------------------
  await openTab(page, "Oversikt");
  const emptyRow = page.locator(`[data-slot="week-row"][data-day="${emptyDay}"]`);
  await expect(emptyRow).toContainText("0 t 00 søvn · 0 mål");
  await checkScreen(page, "oversikt");
  await emptyRow.click();
  await expect(page).toHaveURL(new RegExp(`/oversikt/${emptyDay}$`));
  await expect(page.getByText("Ingen hendelser denne dagen.")).toBeVisible();
  await checkScreen(page, "empty day view", { formBlock: false });

  await page.locator('[data-slot="empty-day"]').getByRole("link", { name: "Søvn" }).click();
  await expect(page).toHaveURL(new RegExp(`/sovn/ny\\?dato=${emptyDay}$`));
  await checkScreen(page, "sovn/ny");
  // An empty "Lagre søvn" sends nothing; focus lands on Sovnet, described by its error.
  await page.getByRole("button", { name: "Lagre søvn" }).click();
  await expect(page.getByLabel("Sovnet")).toBeFocused();
  await expect(page.getByLabel("Sovnet")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Sovnet")).toHaveAccessibleDescription("Skriv inn når Emma sovnet.");
  await page.getByLabel("Sovnet").fill("22:40");
  await page.getByLabel("Våknet", { exact: true }).fill("03:15");
  const logged = page.waitForResponse((r) => r.request().method() === "POST" && SLEEPS_POST.test(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Lagre søvn" }).click();
  expect((await logged).status()).toBe(201);
  await expect(page).toHaveURL(/\/sovn$/);

  // The night shows on its day with its duration: 4 t 35 min, ending the next morning.
  await openTab(page, "Oversikt");
  await expect(emptyRow).toContainText("4 t 35 søvn · 0 mål");
  await emptyRow.click();
  const rows = page.locator('[data-slot="entry-row"]');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute("data-role", "sleep");
  await expect(rows.first()).toContainText("22:40");
  await expect(rows.first()).toContainText("4 t 35 min");
  await expect(rows.first()).toContainText("til 03:15 neste dag");
  await checkScreen(page, "day view with the night", { formBlock: false });

  // --- An overlapping interval is refused ----------------------------------------------------
  // The empty-day card is gone now that the day has an entry, so the same form is opened by URL.
  await page.goto(`/sovn/ny?dato=${emptyDay}`);
  await page.getByLabel("Sovnet").fill("23:00");
  await page.getByLabel("Våknet", { exact: true }).fill("01:30");
  const refused = page.waitForResponse((r) => r.request().method() === "POST" && SLEEPS_POST.test(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Lagre søvn" }).click();
  expect((await refused).status()).toBe(409);
  await expect(page.getByText("Overlapper med en annen søvn")).toBeVisible();
  await expect(page.getByText("Emma sov 22:40–03:15. Endre tidene, eller slett den andre søvnen først.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lagre søvn" })).toBeDisabled();
  // The server's answer marks Sovnet (it starts inside the other sleep): focus goes there.
  await expect(page.getByLabel("Sovnet")).toBeFocused();
  await expect(page.getByLabel("Sovnet")).toHaveAccessibleDescription("Må være 03:15 eller senere");
  await expect(page).toHaveURL(new RegExp(`/sovn/ny\\?dato=${emptyDay}$`));
  await checkScreen(page, "sovn/ny overlap");

  // Nothing else changed: the day, its week row and today's sleeps are as before.
  await openTab(page, "Oversikt");
  await expect(emptyRow).toContainText("4 t 35 søvn · 0 mål");
  await emptyRow.click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("22:40");
  await openTab(page, "Søvn");
  await expect(cards).toHaveCount(cardsBefore + 1);
});
