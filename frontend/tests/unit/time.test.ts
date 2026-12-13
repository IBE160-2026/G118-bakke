import { describe, expect, it } from "vitest";
import {
  ageLabel,
  dayKey,
  formatClock,
  formatDate,
  formatDayHeading,
  formatDuration,
  formatNbDate,
  localToday,
  msUntilNextLocalMidnight,
  parseNbDate,
  sevenDayWindow,
} from "@/lib/time";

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

// vitest.config.ts runs every test in Europe/Oslo (+01:00 winter, +02:00 summer).
describe("test time zone", () => {
  it("is Europe/Oslo", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Europe/Oslo");
    expect(new Date(2026, 11, 13).getTimezoneOffset()).toBe(-60);
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-120);
  });
});

const hours = (w: { from: string; to: string }) => (Date.parse(w.to) - Date.parse(w.from)) / 3_600_000;

describe("sevenDayWindow", () => {
  it("is local midnight six days back to local midnight tomorrow, as UTC", () => {
    const w = sevenDayWindow("2026-12-13");
    expect(w.from).toBe("2026-12-06T23:00:00.000Z");
    expect(w.to).toBe("2026-12-13T23:00:00.000Z");
    expect(w.days).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(hours(w)).toBe(168);
  });

  it("crosses month and year ends", () => {
    const w = sevenDayWindow("2027-01-02");
    expect(w.days[0]).toBe("2026-12-27");
    expect(w.days[6]).toBe("2027-01-02");
    expect(w.to).toBe("2027-01-02T23:00:00.000Z");
  });

  it("spring DST week (29 March 2026) is 167 hours, from and to at local 00:00", () => {
    const w = sevenDayWindow("2026-03-29");
    expect(w.from).toBe("2026-03-22T23:00:00.000Z");
    expect(w.to).toBe("2026-03-29T22:00:00.000Z");
    expect(new Date(w.from).getHours()).toBe(0);
    expect(new Date(w.to).getHours()).toBe(0);
    expect(w.days).toHaveLength(7);
    expect(w.days[6]).toBe("2026-03-29");
    expect(hours(w)).toBe(167);
  });

  it("autumn DST week (25 October 2026) is 169 hours, from and to at local 00:00", () => {
    const w = sevenDayWindow("2026-10-25");
    expect(w.from).toBe("2026-10-18T22:00:00.000Z");
    expect(w.to).toBe("2026-10-25T23:00:00.000Z");
    expect(new Date(w.to).getHours()).toBe(0);
    expect(w.days).toEqual(["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"]);
    expect(hours(w)).toBe(169);
  });
});

describe("dayKey", () => {
  it("is the local calendar day of the instant", () => {
    expect(dayKey("2026-12-12T22:59:59Z")).toBe("2026-12-12");
    expect(dayKey("2026-12-12T23:00:00Z")).toBe("2026-12-13");
    expect(dayKey("2026-07-01T22:30:00Z")).toBe("2026-07-02");
  });

  it("groups a cross-midnight sleep by its start, inside the window that holds the start", () => {
    // 22:40 -> 03:15 local; the sleep belongs to the 12th only.
    const sleep = { started_at: "2026-12-12T21:40:00Z", ended_at: "2026-12-13T02:15:00Z" };
    expect(dayKey(sleep.started_at)).toBe("2026-12-12");
    expect(sevenDayWindow("2026-12-13").days).toContain(dayKey(sleep.started_at));
  });

  it("follows DST: the first instant of each changeover day keys to that day", () => {
    expect(dayKey("2026-03-28T23:00:00Z")).toBe("2026-03-29");
    expect(dayKey("2026-03-29T21:59:00Z")).toBe("2026-03-29");
    expect(dayKey("2026-03-29T22:00:00Z")).toBe("2026-03-30");
    expect(dayKey("2026-10-24T22:00:00Z")).toBe("2026-10-25");
    expect(dayKey("2026-10-25T22:59:00Z")).toBe("2026-10-25");
    expect(dayKey("2026-10-25T23:00:00Z")).toBe("2026-10-26");
  });
});

describe("formatClock", () => {
  it("is local 24-hour time, zero-padded", () => {
    expect(formatClock("2026-12-13T08:30:00Z")).toBe("09:30");
    expect(formatClock("2026-12-12T21:40:00Z")).toBe("22:40");
    expect(formatClock("2026-12-12T23:05:00Z")).toBe("00:05");
    expect(formatClock("2026-07-01T05:07:00Z")).toBe("07:07");
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0 min"],
    [1, "1 min"],
    [45, "45 min"],
    [60, "1 t"],
    [85, "1 t 25 min"],
    [120, "2 t"],
    [275, "4 t 35 min"],
    [-3, "0 min"],
  ])("%i -> %s", (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });
});

describe("formatDate", () => {
  it("is the same text as formatDayHeading", () => {
    expect(formatDate("2026-12-12")).toBe("Lørdag 12. desember");
    expect(formatDate("2026-03-29")).toBe(formatDayHeading(new Date(2026, 2, 29, 9)));
    expect(formatDate("2026-10-25")).toBe("Søndag 25. oktober");
  });
});

describe("msUntilNextLocalMidnight", () => {
  it("counts to the next local 00:00", () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 12, 23, 59, 30))).toBe(30_000);
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 13, 0, 0, 0))).toBe(86_400_000);
  });

  it("is 23 h and 25 h across the DST days", () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 2, 29, 0, 0))).toBe(23 * 3_600_000);
    expect(msUntilNextLocalMidnight(new Date(2026, 9, 25, 0, 0))).toBe(25 * 3_600_000);
  });
});
