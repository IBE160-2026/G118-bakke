import { expect, test, type Request } from "@playwright/test";
import { checkScreen, expectMockMode, resetDemo, signInDemo, uj1DeviceClock } from "./support";

// UJ-1: a meal from one sentence. The AI draft runs in Mock Mode, so the design sentence
// (fixture `solids-design-08`) gives a fixed draft: Fast føde at 10:00, banan ½, havregrøt
// without an amount. Nothing is stored before "Lagre måltid".

const SENTENCE = "Emma spiste en halv banan og litt havregrøt klokken 10";
const MEALS_POST = /\/api\/children\/[^/]+\/meals$/;

test.beforeEach(() => resetDemo());

test("UJ-1: demo → a sentence → check the draft → the meal lands in the day band", async ({ page }) => {
  await expectMockMode(page);
  const deviceClock = uj1DeviceClock();
  if (deviceClock) await page.clock.install({ time: deviceClock });

  const mealPosts: Request[] = [];
  let confirmTapped = false;
  const postsBeforeConfirm: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !MEALS_POST.test(new URL(request.url()).pathname)) return;
    mealPosts.push(request);
    if (!confirmTapped) postsBeforeConfirm.push(request.url());
  });

  await signInDemo(page);
  await checkScreen(page, "oversikt");

  const band = page.locator('[data-slot="day-band"]');
  const solidsAtTen = band.locator('[data-slot="day-tile"][data-role="solids"]').filter({ hasText: "10:00" });
  const before = await solidsAtTen.count();

  // "Skriv en setning" on the board opens the sentence step.
  await page.getByRole("link", { name: "Skriv en setning" }).click();
  await expect(page).toHaveURL(/\/mat\/ny\?fra=\/oversikt$/);
  const box = page.getByLabel("Beskriv det med en setning");
  await expect(box).toBeVisible();
  await checkScreen(page, "mat/ny sentence step");

  await box.fill(SENTENCE);
  const draftAnswer = page.waitForResponse((r) => r.request().method() === "POST" && /\/ai\/meal-draft$/.test(r.url()));
  await page.getByRole("button", { name: "Lag utkast" }).click();
  expect((await draftAnswer).status()).toBe(200);

  // The draft: what the sentence says, and the missing amount marked for the parent.
  await expect(page.getByRole("heading", { level: 1, name: "Sjekk utkastet" })).toBeVisible();
  await expect(page.getByText("Fast føde · ikke lagret ennå")).toBeVisible();
  const card = page.getByTestId("draft-card");
  await expect(card).toBeVisible();
  await expect(card.locator('input[name="started_at"]')).toHaveValue("10:00");
  await expect(card.getByLabel("Matvare 1", { exact: true })).toHaveValue("banan");
  await expect(card.getByLabel("Mengde, matvare 1", { exact: true })).toHaveValue("½");
  await expect(card.getByLabel("Matvare 2", { exact: true })).toHaveValue("havregrøt");
  const missingAmount = card.getByLabel("Mengde, matvare 2", { exact: true });
  await expect(missingAmount).toHaveValue("");
  await expect(missingAmount).toHaveAttribute("placeholder", "?");
  await checkScreen(page, "mat/ny draft step");

  // Fill the missing amount, then confirm: the first and only meal POST.
  await missingAmount.fill("2 ss");
  expect(postsBeforeConfirm, "a meal POST before the confirm tap").toEqual([]);
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && MEALS_POST.test(new URL(r.url()).pathname));
  confirmTapped = true;
  await page.getByRole("button", { name: "Lagre måltid" }).click();
  expect((await saved).status()).toBe(201);

  // Back on Oversikt, the meal is a new tile in today's band.
  await expect(page).toHaveURL(/\/oversikt$/);
  await expect(solidsAtTen).toHaveCount(before + 1);
  await expect(solidsAtTen.filter({ hasText: /banan/i }).filter({ hasText: "+1" }).first()).toBeVisible();
  await checkScreen(page, "oversikt after the meal");
  // Swiped back to the day's first tile, the later tiles sit beyond the right edge: still no
  // page scroll (the band scrolls inside itself).
  await page.locator('[data-slot="day-band-scroller"]').evaluate((el) => el.scrollTo({ left: 0 }));
  await checkScreen(page, "oversikt with the band at its first tile");
  expect(mealPosts).toHaveLength(1);
});
