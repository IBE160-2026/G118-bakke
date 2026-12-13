import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Local-day tests (lib/time.ts, the overview window) assume Europe/Oslo, DST days included.
// Set before the workers start so every test process has the same zone.
process.env.TZ = "Europe/Oslo";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/unit/**/*.test.{ts,tsx}"], environment: "node", env: { TZ: "Europe/Oslo" } },
});
