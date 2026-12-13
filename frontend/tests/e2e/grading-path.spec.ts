import { expect, test } from "@playwright/test";

// The grading-path smoke check (deferred from Story 1.1): the compose stack is up, the
// frontend's `/api` rewrite reaches the backend, and the AI runs in Mock Mode without a key.

test("the API answers through the frontend on the published port", async ({ request }) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: "ok", ai_mode: "mock", model: null });

  const unknown = await request.get("/api/nope");
  expect(unknown.status()).toBe(404);
  expect((await unknown.json()).error.code).toBe("not_found");

  const docs = await request.get("/api/docs");
  expect(docs.status()).toBe(200);
  expect(docs.headers()["content-type"]).toContain("text/html");

  const openapi = await request.get("/api/openapi.json");
  expect(openapi.status()).toBe(200);
  expect((await openapi.json()).paths).toHaveProperty("/api/health");
});
