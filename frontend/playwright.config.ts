import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end runs of UJ-1…UJ-3 (Story 6.1, AR35) and UJ-4, the diaper journey (Story 7.6), the README's demo script (Story 6.2), sign-up
 * (Story 1.6) and the add-child retry after a lost reply (AD-26) against the default compose
 * stack in Mock Mode, not against `next dev`. Start it first
 * (`docker compose up --build -d --wait`); the tests reset the demo account through its
 * `backend` service before each test.
 *
 * - `E2E_BASE_URL` (default `http://localhost:3000`): where the stack's frontend answers.
 * - `E2E_COMPOSE_PROJECT` (default `barneloggen`): the compose project whose `backend` runs
 *   `cli reset-demo`.
 * - `E2E_UJ1_CLOCK=fixed`: pin UJ-1's browser clock to yesterday 14:30 at any hour (see support.ts).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

// The demo account is shared by every test, so the tests run one at a time.
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    // The demo data is generated in DEMO_TZ; the phone reads it in the same zone.
    timezoneId: "Europe/Oslo",
    locale: "nb-NO",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "grading-path",
      testMatch: /grading-path\.spec\.ts/,
    },
    // The journeys need a healthy stack in Mock Mode: fail fast on the smoke check first.
    {
      name: "phone-360",
      dependencies: ["grading-path"],
      testMatch: /uj\d-.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
    },
    // 390 (the design width) and 640 (where the column stops growing) also close the real-browser
    // checks deferred from Stories 5.1–5.3; the AC itself names 360 and 1280.
    {
      name: "phone-390",
      dependencies: ["grading-path"],
      testMatch: /uj\d-.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: "column-640",
      dependencies: ["grading-path"],
      testMatch: /uj\d-.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 640, height: 800 } },
    },
    // The README's demo script (Story 6.2), once at the design width.
    {
      name: "demo-script",
      dependencies: ["grading-path"],
      testMatch: /demo-script\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    // Sign-up in the app (Story 1.6), once at the design width: each run creates a Real Account.
    {
      name: "signup-390",
      dependencies: ["grading-path"],
      testMatch: /signup\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    // A lost reply to the first save, then "Prøv igjen" (AD-26, retro action 7): one Real Account per run.
    {
      name: "new-child-retry-390",
      dependencies: ["grading-path"],
      testMatch: /new-child-retry\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    // The "I dag" band with a mouse (laptop) and with touch: buttons versus the swipe hint.
    {
      name: "day-band-mouse",
      dependencies: ["grading-path"],
      testMatch: /day-band-mouse\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "wide-1280",
      dependencies: ["grading-path"],
      testMatch: /uj\d-.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],
});
