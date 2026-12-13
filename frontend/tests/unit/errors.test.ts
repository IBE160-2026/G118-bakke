import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ERROR_MESSAGES, errorMessage, SLEEP_OVERLAP_TITLE, sleepOverlapMessage } from "@/lib/errors";

// Every code in the generated ErrorCode union must have bokmål text.
const schema = readFileSync(new URL("../../src/lib/api/schema.d.ts", import.meta.url), "utf8");
const serverCodes = [...(schema.match(/ErrorCode: ([^;]+);/)?.[1].matchAll(/"([a-z_]+)"/g) ?? [])].map((m) => m[1]);

describe("error messages", () => {
  it("maps every server code plus network_error", () => {
    expect(serverCodes.length).toBeGreaterThan(5);
    for (const code of [...serverCodes, "network_error"]) {
      expect(ERROR_MESSAGES[code as keyof typeof ERROR_MESSAGES], code).toBeTruthy();
    }
  });

  it("falls back for an unknown code", () => {
    expect(errorMessage("nope" as never)).toBe(ERROR_MESSAGES.internal_error);
  });

  it("words a sleep overlap with and without details", () => {
    expect(sleepOverlapMessage(null)).toBe(ERROR_MESSAGES.sleep_overlap);
    expect(sleepOverlapMessage({ start: "09:30", end: "10:15" })).toContain("09:30–10:15");
    expect(sleepOverlapMessage({ start: "13:05", end: null })).toContain("pågår");
  });

  it("words the screen 06 banner line with the child's name", () => {
    expect(SLEEP_OVERLAP_TITLE).toBe("Overlapper med en annen søvn");
    expect(sleepOverlapMessage({ start: "09:30", end: "10:15" }, "Emma")).toBe(
      "Emma sov 09:30–10:15. Endre tidene, eller slett den andre søvnen først.",
    );
    expect(sleepOverlapMessage({ start: "13:05", end: null }, "Emma")).toBe(
      "Emma sover fortsatt – søvnen pågår siden kl. 13:05. Avslutt den eller slett den først.",
    );
    expect(sleepOverlapMessage(null, "Emma")).toBe("Endre tidene, eller slett den andre søvnen først.");
  });
});
