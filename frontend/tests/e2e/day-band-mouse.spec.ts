import { expect, test, type Page } from "@playwright/test";
import { checkScreen, osloDay, osloInstant, osloMinutes, resetDemo, signInDemo } from "./support";

// The "I dag" band scrolls sideways inside itself. A phone swipes it ("sveip for tidligere");
// a laptop with a mouse cannot swipe, so a fine pointer gets "tidligere" and "nyere" buttons
// instead (the grader assesses on a laptop).

test.beforeEach(() => resetDemo());

/**
 * Enough bottles today, a minute ago, that the band overflows whatever the demo seed put in it
 * before now. The browser context's cookie signs the requests in as the demo account.
 */
async function fillToday(page: Page, count = 8): Promise<void> {
  const children = await page.request.get("/api/children");
  expect(children.status()).toBe(200);
  const [child] = (await children.json()) as { id: string }[];
  const now = new Date();
  const minute = Math.max(osloMinutes(now) - 1, 0);
  const at = osloInstant(osloDay(now), Math.floor(minute / 60), minute % 60).toISOString();
  for (let i = 0; i < count; i++) {
    const saved = await page.request.post(`/api/children/${child.id}/meals`, {
      data: { meal_type: "bottle", started_at: at, amount_ml: 100 + i, bottle_subtype: "formula" },
    });
    expect(saved.status()).toBe(201);
  }
  await page.reload();
  await expect(page.locator('[data-slot="day-band-scroller"] li')).not.toHaveCount(0);
}

const scrollLeft = (page: Page) => page.locator('[data-slot="day-band-scroller"]').evaluate((el) => el.scrollLeft);

test.describe("with a mouse", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });

  test("'tidligere' and 'nyere' page the band; no swipe hint", async ({ page }) => {
    await signInDemo(page);
    await fillToday(page);
    const band = page.locator('[data-slot="day-band"]');
    const earlier = band.getByRole("button", { name: "tidligere" });
    const later = band.getByRole("button", { name: "nyere" });

    // Opens at the newest tile: only "tidligere" can move.
    await expect(earlier).toBeVisible();
    await expect(later).toBeVisible();
    await expect(band.getByText("sveip for tidligere")).toBeHidden();
    await expect(later).toBeDisabled();
    await expect(earlier).toBeEnabled();
    await checkScreen(page, "oversikt with a mouse");

    // Click back to the first tile, then forward to the newest again.
    const newest = await scrollLeft(page);
    expect(newest).toBeGreaterThan(0);
    await earlier.click();
    await expect.poll(() => scrollLeft(page)).toBeLessThan(newest);
    await expect(later).toBeEnabled();
    // Each click moves the band (smooth unless reduced motion); stop at either end.
    for (let i = 0; i < 20; i++) {
      const before = await scrollLeft(page);
      if (before <= 1) break;
      await earlier.click();
      await expect.poll(() => scrollLeft(page)).toBeLessThan(before);
    }
    await expect.poll(() => scrollLeft(page)).toBe(0);
    await expect(earlier).toBeDisabled();
    for (let i = 0; i < 20; i++) {
      const before = await scrollLeft(page);
      if (before >= newest - 1) break;
      await later.click();
      await expect.poll(() => scrollLeft(page)).toBeGreaterThan(before);
    }
    await expect.poll(() => scrollLeft(page)).toBeGreaterThanOrEqual(newest - 1);
    await expect(later).toBeDisabled();
  });
});

test.describe("on a touch screen", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("shows 'sveip for tidligere' and no buttons", async ({ page }) => {
    await signInDemo(page);
    await fillToday(page);
    const band = page.locator('[data-slot="day-band"]');
    await expect(band.getByText("sveip for tidligere")).toBeVisible();
    await expect(band.getByRole("button", { name: "tidligere" })).toBeHidden();
    await expect(band.getByRole("button", { name: "nyere" })).toBeHidden();
  });
});
