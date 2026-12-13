import { expect, test } from "@playwright/test";
import { checkBoard, checkScreen, resetDemo, signInDemo } from "./support";

// UJ-3: open a day from the week and delete a mistake. Yesterday is a full demo day; today's
// day view has no in-app entry point yet (deferred in Story 5.3), so the journey uses a
// previous day, as the week rows do.

test.beforeEach(() => resetDemo());

/** "… · {n} mål" on a week row. */
const mealCount = (totals: string) => Number(/(\d+) mål/.exec(totals)?.[1]);
/** Exactly `n` meals on a week row ("· 5 mål", never the tail of "· 15 mål"). */
const rowMeals = (n: number) => new RegExp(`· ${n} mål`);
/** Exactly `n` meals in the day view's subline ("· 1 måltid · …" / "· 5 måltider · 6 bleier"). */
const sublineMeals = (n: number) => new RegExp(`· ${n} ${n === 1 ? "måltid" : "måltider"} · \\d+ bleier?$`);
/** Meals only: diapers share the week row's meal lane and the day view since Story 7.5. */
const MEAL_ROLES = ':is([data-role="breastfeeding"], [data-role="bottle"], [data-role="solids"])';

test("UJ-3: Oversikt → a week row → delete a meal; gone from the day, the week row and after a reload", async ({ page }) => {
  await signInDemo(page);
  // Yesterday is the first week row (newest first), read from the browser's own calendar.
  const day = (await page.locator('[data-slot="week-row"]').first().getAttribute("data-day"))!;
  const weekRow = page.locator(`[data-slot="week-row"][data-day="${day}"]`);
  const rowMarks = weekRow.locator(`[data-slot="week-mark"]${MEAL_ROLES}`);
  await expect(weekRow).toContainText(/\d+ mål/);
  const totalsBefore = (await weekRow.textContent()) ?? "";
  const mealsBefore = mealCount(totalsBefore);
  expect(mealsBefore).toBeGreaterThan(0);
  await expect(rowMarks).toHaveCount(mealsBefore);
  await checkScreen(page, "oversikt");
  await checkBoard(page, "oversikt");

  // The day view lists the day's entries.
  await weekRow.click();
  await expect(page).toHaveURL(new RegExp(`/oversikt/${day}$`));
  const rows = page.locator('[data-slot="entry-row"]');
  await expect(rows.first()).toBeVisible();
  const entriesBefore = await rows.count();
  const subline = page.getByText(/· \d+ måltid/);
  await expect(subline).toHaveText(sublineMeals(mealsBefore));
  await checkScreen(page, "day view", { formBlock: false });

  // Delete the first meal: trash, then the inline confirmation.
  const meal = page.locator(`[data-slot="entry-row"]${MEAL_ROLES}`).first();
  const entryId = (await meal.getAttribute("data-entry-id"))!;
  const target = page.locator(`[data-slot="entry-row"][data-entry-id="${entryId}"]`);
  await meal.locator('[data-slot="delete-control"]').click();
  const confirm = target.getByRole("group");
  await expect(confirm).toContainText("Kan ikke angres.");
  await expect(confirm.getByRole("button", { name: "Avbryt" })).toBeVisible();
  await checkScreen(page, "day view delete confirmation", { formBlock: false });
  const deleted = page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().endsWith(`/meals/${entryId}`));
  await confirm.getByRole("button", { name: "Slett" }).click();
  expect((await deleted).status()).toBe(204);

  // Gone from the day view, and the day's meal count follows.
  await expect(target).toHaveCount(0);
  await expect(rows).toHaveCount(entriesBefore - 1);
  const mealsAfter = mealsBefore - 1;
  await expect(subline).toHaveText(sublineMeals(mealsAfter));
  await checkScreen(page, "day view after the delete", { formBlock: false });

  // Still gone after a reload.
  await page.reload();
  await expect(rows.first()).toBeVisible();
  await expect(rows).toHaveCount(entriesBefore - 1);
  await expect(target).toHaveCount(0);

  // Gone from the week row: one meal and one mark fewer, also after a reload of the board.
  await page.getByRole("link", { name: "Tilbake" }).click();
  await expect(page).toHaveURL(/\/oversikt$/);
  await expect(weekRow).toContainText(rowMeals(mealsAfter));
  await expect(rowMarks).toHaveCount(mealsAfter);
  await page.reload();
  await expect(weekRow).toContainText(rowMeals(mealsAfter));
  await expect(rowMarks).toHaveCount(mealsAfter);
  await checkScreen(page, "oversikt after the delete");
  await checkBoard(page, "oversikt after the delete");
});
