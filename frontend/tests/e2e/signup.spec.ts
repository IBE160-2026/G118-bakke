import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { checkScreen, expectMockMode } from "./support";

// Story 1.6: from /logg-inn through "Opprett konto" to a signed-in account on the add-child
// screen, with every screen passing the 44 px / no-scroll check. `reset-demo` never deletes
// Real Accounts, so each run signs up with its own email.

test("sign up from Logg inn and land on the add-child screen", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 500) {
      problems.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
    }
  });
  await expectMockMode(page);
  // Locally every browser shares one sign-up bucket (the frontend container's IP, 10 an hour).
  // Next passes X-Forwarded-For through unchanged, so a run-unique client IP keeps repeated
  // runs on one stack from hitting the per-IP limit (2 attempts per run; the global cap is 50).
  const runId = randomUUID();
  await page.setExtraHTTPHeaders({ "X-Forwarded-For": `2001:db8:${runId.slice(0, 4)}:${runId.slice(4, 8)}::1` });
  const email = `e2e-${randomUUID().slice(0, 12)}@eksempel.no`;
  const password = "e2e-passord-1";

  await page.goto("/logg-inn");
  await expect(page.getByRole("button", { name: "Prøv demo" })).toBeVisible();
  await checkScreen(page, "logg-inn");
  await page.getByRole("link", { name: "Opprett konto" }).click();
  await expect(page).toHaveURL(/\/registrer$/);
  await expect(page.getByRole("heading", { level: 1, name: "Opprett konto" })).toBeVisible();
  await checkScreen(page, "registrer");

  let registerCalls = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/auth/register")) registerCalls += 1;
  });
  // An empty form stops before any request, and focus lands on the first invalid field with
  // its error as the accessible description, so a screen reader reads it (retro action 4).
  await page.getByRole("button", { name: "Opprett konto" }).click();
  const emailField = page.getByLabel("E-post");
  await expect(emailField).toBeFocused();
  await expect(emailField).toHaveAttribute("aria-invalid", "true");
  await expect(emailField).toHaveAccessibleDescription("Skriv inn e-posten din.");
  await checkScreen(page, "registrer empty");

  // Mismatched passwords stop before any request; focus goes to Gjenta passord.
  await emailField.fill(email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByLabel("Gjenta passord").fill(`${password}x`);
  await page.getByRole("button", { name: "Opprett konto" }).click();
  await expect(page.getByText("Passordene er ikke like.")).toBeVisible();
  await expect(page.getByLabel("Gjenta passord")).toBeFocused();
  await checkScreen(page, "registrer with an error");
  expect(registerCalls).toBe(0);

  await page.getByLabel("Gjenta passord").fill(password);
  await page.getByRole("button", { name: "Opprett konto" }).click();
  await expect(page).toHaveURL(/\/barn\/ny$/);
  await expect(page.getByRole("heading", { level: 1, name: "Hvem skal du logge for?" })).toBeVisible();
  await checkScreen(page, "barn/ny after sign-up");
  expect(registerCalls).toBe(1);

  // The new account is a signed-in Real Account.
  const me = await page.request.get("/api/auth/me");
  expect(await me.json()).toMatchObject({ email, is_demo: false });

  // Signed out again, the same email is taken: the error shows under E-post.
  await page.getByRole("button", { name: "Logg ut" }).click();
  await expect(page).toHaveURL(/\/logg-inn$/);
  await page.getByRole("link", { name: "Opprett konto" }).click();
  await expect(page).toHaveURL(/\/registrer$/);
  await page.getByLabel("E-post").fill(email.toUpperCase());
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByLabel("Gjenta passord").fill(password);
  await page.getByRole("button", { name: "Opprett konto" }).click();
  await expect(page.getByText("Det finnes allerede en konto med denne e-posten. Logg inn i stedet.")).toBeVisible();
  await expect(page).toHaveURL(/\/registrer$/);

  // "Har du konto? Logg inn" goes back, and the password signs in to the same account.
  await page.getByRole("link", { name: "Logg inn" }).click();
  await expect(page).toHaveURL(/\/logg-inn$/);
  await page.getByLabel("E-post").fill(email);
  await page.getByLabel("Passord").fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hvem skal du logge for?" })).toBeVisible();

  expect(problems).toEqual([]);
});
