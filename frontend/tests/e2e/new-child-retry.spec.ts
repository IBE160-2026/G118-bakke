import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { checkScreen, expectMockMode } from "./support";

// Retro action 7 (AD-26): the reply to "Lagre og start" is lost after the server stored the
// child. "Prøv igjen" resends the same client id, so the account still has exactly one child.
// Each run signs up its own Real Account, as signup.spec.ts does.

test("a lost reply to Lagre og start: Prøv igjen stores one child, not two", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 500) {
      problems.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
    }
  });
  await expectMockMode(page);
  // A run-unique client IP keeps repeated runs off the per-IP sign-up limit (see signup.spec.ts).
  const runId = randomUUID();
  await page.setExtraHTTPHeaders({ "X-Forwarded-For": `2001:db8:${runId.slice(0, 4)}:${runId.slice(4, 8)}::2` });
  const email = `e2e-retry-${randomUUID().slice(0, 12)}@eksempel.no`;
  const password = "e2e-passord-1";

  await page.goto("/registrer");
  await page.getByLabel("E-post").fill(email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByLabel("Gjenta passord").fill(password);
  await page.getByRole("button", { name: "Opprett konto" }).click();
  await expect(page).toHaveURL(/\/barn\/ny$/);
  await expect(page.getByRole("heading", { level: 1, name: "Hvem skal du logge for?" })).toBeVisible();

  // The first POST reaches the server, but its reply never reaches the page.
  const sent: { id?: string; name: string }[] = [];
  const statuses: number[] = [];
  await page.route("**/api/children", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent.push(route.request().postDataJSON());
    const response = await route.fetch();
    statuses.push(response.status());
    if (sent.length === 1) return route.abort("failed");
    return route.fulfill({ response });
  });

  await page.getByLabel("Navn", { exact: true }).fill("Testbarn");
  await page.getByLabel("Fødselsdato").fill("01.02.2026");
  await page.getByRole("button", { name: "Lagre og start" }).click();
  await expect(page.getByText("Fikk ikke lagret – sjekk nettet")).toBeVisible();
  await expect(page.getByLabel("Navn", { exact: true })).toHaveValue("Testbarn");
  await checkScreen(page, "barn/ny after a lost reply");

  await page.getByRole("button", { name: "Prøv igjen" }).click();
  await expect(page).toHaveURL(/\/oversikt$/);
  await expect(page.getByRole("heading", { level: 1, name: "Testbarn" })).toBeVisible();

  // One child, stored by the first POST and returned by the retry (200, AD-26).
  expect(sent).toHaveLength(2);
  expect(sent[0].id).toMatch(/^[0-9a-f-]{36}$/);
  expect(sent[1].id).toBe(sent[0].id);
  expect(statuses).toEqual([201, 200]);
  const children = await (await page.request.get("/api/children")).json();
  expect(children).toHaveLength(1);
  expect(children[0]).toMatchObject({ id: sent[0].id, name: "Testbarn", birth_date: "2026-02-01" });

  expect(problems).toEqual([]);
});
