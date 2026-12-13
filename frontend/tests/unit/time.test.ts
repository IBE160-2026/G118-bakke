import { describe, expect, it } from "vitest";
import { ageLabel, formatDayHeading, formatNbDate, localToday, parseNbDate } from "@/lib/time";

describe("localToday", () => {
  it("is the device's calendar day, zero-padded", () => {
    expect(localToday(new Date(2026, 2, 5, 23, 59))).toBe("2026-03-05");
    expect(localToday(new Date(2026, 11, 13, 0, 1))).toBe("2026-12-13");
  });
});

describe("parseNbDate", () => {
  it.each([
    ["12.03.2026", "2026-03-12"],
    [" 1.3.2026 ", "2026-03-01"],
    ["12,03,2026", "2026-03-12"],
    ["12/03/2026", "2026-03-12"],
    ["12-03-2026", "2026-03-12"],
    ["12. 03. 2026", "2026-03-12"],
    ["12032026", "2026-03-12"],
    ["29.02.2024", "2024-02-29"],
  ])("%s -> %s", (text, iso) => {
    expect(parseNbDate(text)).toBe(iso);
  });

  it.each(["", "dd.mm.åååå", "31.02.2026", "29.02.2026", "12.13.2026", "00.03.2026", "12-3", "12.03.26", "2026-03-12", "12.03.0026", "1.1.1899", "12.03.2026x"])(
    "%j is not a date",
    (text) => {
      expect(parseNbDate(text)).toBeNull();
    },
  );
});

describe("formatNbDate", () => {
  it("writes dd.mm.åååå", () => {
    expect(formatNbDate("2026-03-01")).toBe("01.03.2026");
  });
});

describe("ageLabel", () => {
  it.each([
    ["2026-12-13", "2026-12-13", "Født i dag"],
    ["2026-12-12", "2026-12-13", "1 dag"],
    ["2026-11-14", "2026-12-13", "29 dager"],
    ["2026-11-13", "2026-12-13", "1 måned"],
    ["2026-03-12", "2026-12-12", "9 måneder"],
    ["2026-03-12", "2026-12-11", "8 måneder"],
    // 31 January to 28 February is not yet a whole month.
    ["2026-01-31", "2026-02-28", "28 dager"],
    ["2024-12-14", "2026-12-13", "23 måneder"],
    ["2024-12-13", "2026-12-13", "2 år"],
    ["2020-06-01", "2026-12-13", "6 år"],
  ])("born %s, today %s: %s", (birth, today, label) => {
    expect(ageLabel(birth, today)).toBe(label);
  });

  it("is null for a birth date after today", () => {
    expect(ageLabel("2026-12-14", "2026-12-13")).toBeNull();
  });

  it("280 days (the demo child) is always nine months", () => {
    for (let d = 0; d < 366; d++) {
      const today = new Date(Date.UTC(2026, 0, 1 + d));
      const birth = new Date(today.getTime() - 280 * 86_400_000);
      const iso = (x: Date) => x.toISOString().slice(0, 10);
      expect(ageLabel(iso(birth), iso(today))).toBe("9 måneder");
    }
  });
});

describe("formatDayHeading", () => {
  it("is the capitalised nb-NO weekday and date", () => {
    expect(formatDayHeading(new Date(2026, 11, 12, 12))).toBe("Lørdag 12. desember");
  });
});
