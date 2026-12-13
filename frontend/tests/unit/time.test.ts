import { describe, expect, it } from "vitest";
import {
  ageLabel,
  dayKey,
  atLocalTime,
  elapsedMinutes,
  formatAgo,
  formatClock,
  formatDate,
  formatDayHeading,
  formatDuration,
  formatNbDate,
  formatShortDate,
  isIsoDate,
  localToday,
  msUntilNextLocalMidnight,
  parseNbDate,
  parseLocalDate,
  resolveDraftTime,
  resolveLoggedSleep,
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

describe("formatShortDate", () => {
  const now = new Date(2026, 11, 13, 12, 0);
  it("is the local day and short month, without the year in this year", () => {
    expect(formatShortDate("2026-12-13T08:00:00Z", now)).toBe("13. des");
    expect(formatShortDate("2026-01-05T12:00:00Z", now)).toBe("5. jan");
    expect(formatShortDate("2026-05-17T12:00:00Z", now)).toBe("17. mai");
    expect(formatShortDate("2026-10-01T12:00:00Z", now)).toBe("1. okt");
  });
  it("uses the device's day, not UTC", () => {
    // 23:30 UTC on 30 June is 01:30 on 1 July in Oslo.
    expect(formatShortDate("2026-06-30T23:30:00Z", now)).toBe("1. jul");
  });
  it("adds the year when it is not this year", () => {
    expect(formatShortDate("2025-12-31T12:00:00Z", now)).toBe("31. des 2025");
    expect(formatShortDate("2025-12-31T23:30:00Z", now)).toBe("1. jan");
  });
});

describe("formatAgo", () => {
  const now = new Date(2026, 11, 13, 12, 0);
  const ago = (d: number, h: number, m: number, month = 11) => new Date(2026, month, d, h, m).toISOString();
  it.each([
    [ago(13, 12, 3), "0 min"],
    [ago(13, 12, 0), "0 min"],
    [new Date(now.getTime() - 45.9 * 60_000).toISOString(), "45 min"],
    [ago(13, 9, 55), "2 t 5 min"],
    [ago(12, 12, 1), "23 t 59 min"],
  ])("under 24 hours is a duration: %s -> %s", (from, text) => {
    expect(formatAgo(from, now)).toBe(text);
  });
  it.each([
    [ago(12, 12, 0), "1 dag"],
    [ago(12, 0, 0), "1 dag"],
    [ago(11, 18, 0), "2 dager"],
    [ago(11, 13, 0), "2 dager"],
    [ago(3, 11, 55), "10 dager"],
    [ago(30, 12, 0, 10), "13 dager"],
  ])("from 24 hours is local calendar days: %s -> %s", (from, text) => {
    expect(formatAgo(from, now)).toBe(text);
  });
  it("counts local days across a DST change", () => {
    // 28 Mar 23:00 (CET) to 30 Mar 01:00 (CEST) is 25 wall hours but two calendar days.
    expect(formatAgo(new Date(2026, 2, 28, 23, 0).toISOString(), new Date(2026, 2, 30, 1, 0))).toBe("2 dager");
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

describe("elapsedMinutes", () => {
  it("floors to whole minutes and never goes negative", () => {
    const start = new Date(2026, 11, 12, 13, 5).toISOString();
    expect(elapsedMinutes(start, new Date(2026, 11, 12, 14, 30, 59))).toBe(85);
    expect(elapsedMinutes(start, new Date(2026, 11, 12, 14, 31))).toBe(86);
    expect(elapsedMinutes(start, new Date(2026, 11, 12, 13, 0))).toBe(0);
    expect(elapsedMinutes("ikke en tid", new Date())).toBe(0);
  });
});

describe("resolveDraftTime", () => {
  const iso = (d: Date | null) => d?.toISOString() ?? null;

  it("is today's time when it has passed (cross-midnight wake-up)", () => {
    const now = new Date(2026, 11, 13, 7, 10, 30);
    expect(resolveDraftTime("03:15", now)).toEqual(new Date(2026, 11, 13, 3, 15));
    // The sleep started 22:40 the evening before: 4 t 35 min.
    expect(elapsedMinutes(new Date(2026, 11, 12, 22, 40).toISOString(), resolveDraftTime("03:15", now)!)).toBe(275);
  });

  it("is yesterday's time when today's is later than now", () => {
    expect(resolveDraftTime("07:30", new Date(2026, 11, 13, 7, 10))).toEqual(new Date(2026, 11, 12, 7, 30));
  });

  it("includes the current minute (hh:mm:00 at or before now)", () => {
    expect(resolveDraftTime("07:10", new Date(2026, 11, 13, 7, 10, 0))).toEqual(new Date(2026, 11, 13, 7, 10));
    expect(resolveDraftTime("07:10", new Date(2026, 11, 13, 7, 10, 59))).toEqual(new Date(2026, 11, 13, 7, 10));
    expect(resolveDraftTime("07:11", new Date(2026, 11, 13, 7, 10, 59))).toEqual(new Date(2026, 11, 12, 7, 11));
  });

  it("crosses month and year boundaries", () => {
    expect(resolveDraftTime("23:50", new Date(2027, 0, 1, 0, 10))).toEqual(new Date(2026, 11, 31, 23, 50));
    expect(resolveDraftTime("7:05", new Date(2026, 11, 13, 9, 0))).toEqual(new Date(2026, 11, 13, 7, 5));
  });

  it("takes the later of two equal wall times on the DST fall-back day once both have passed", () => {
    // 25 October 2026: 02:00-02:59 happens at UTC+2 (00:xxZ) and again at UTC+1 (01:xxZ).
    expect(iso(resolveDraftTime("02:30", new Date("2026-10-25T02:00:00Z")))).toBe("2026-10-25T01:30:00.000Z");
    // Only the first 02:30 has passed.
    expect(iso(resolveDraftTime("02:30", new Date("2026-10-25T00:45:00Z")))).toBe("2026-10-25T00:30:00.000Z");
    expect(iso(resolveDraftTime("02:30", new Date("2026-10-25T01:15:00Z")))).toBe("2026-10-25T00:30:00.000Z");
    // The next night, yesterday's later 02:30.
    expect(iso(resolveDraftTime("02:30", new Date("2026-10-26T00:00:00Z")))).toBe("2026-10-25T01:30:00.000Z");
  });

  it("moves a wall time skipped by spring-forward on by the gap", () => {
    // 29 March 2026: 02:00-02:59 does not exist; 02:30 becomes 03:30 (01:30Z).
    expect(iso(resolveDraftTime("02:30", new Date(2026, 2, 29, 5, 0)))).toBe("2026-03-29T01:30:00.000Z");
    expect(iso(resolveDraftTime("01:30", new Date(2026, 2, 29, 5, 0)))).toBe("2026-03-29T00:30:00.000Z");
    expect(iso(resolveDraftTime("03:30", new Date(2026, 2, 29, 5, 0)))).toBe("2026-03-29T01:30:00.000Z");
  });

  it.each(["", " ", "24:00", "12:60", "7:5", "0730", "12.30", "12:30:15", "abc", "-1:00"])("%j is not a time", (text) => {
    expect(resolveDraftTime(text, new Date(2026, 11, 13, 7, 10))).toBeNull();
  });
});

describe("parseLocalDate", () => {
  it("keeps a real YYYY-MM-DD day", () => {
    expect(parseLocalDate("2026-12-10")).toBe("2026-12-10");
    expect(parseLocalDate("2028-02-29")).toBe("2028-02-29");
  });

  it.each([null, undefined, "", "2026-13-40", "2026-02-29", "2026-1-5", "10.12.2026", "1899-12-31", "2026-12-10T00:00", " 2026-12-10"])(
    "%j is not a day",
    (text) => {
      expect(parseLocalDate(text)).toBeNull();
    },
  );
});

describe("resolveLoggedSleep", () => {
  const now = new Date(2026, 11, 12, 7, 10);

  it("without a date: Våknet at or before now, Sovnet the latest before it (across midnight)", () => {
    expect(resolveLoggedSleep("22:40", "03:15", now)).toEqual({
      start: new Date(2026, 11, 11, 22, 40),
      end: new Date(2026, 11, 12, 3, 15),
    });
    expect(resolveLoggedSleep("09:30", "10:15", now)).toEqual({
      start: new Date(2026, 11, 11, 9, 30),
      end: new Date(2026, 11, 11, 10, 15),
    });
  });

  it("a Våknet later than now is yesterday's", () => {
    expect(resolveLoggedSleep("06:00", "07:30", now)).toEqual({
      start: new Date(2026, 11, 11, 6, 0),
      end: new Date(2026, 11, 11, 7, 30),
    });
  });

  it("with a date: Sovnet on that day, Våknet the first such time at or after it", () => {
    expect(resolveLoggedSleep("22:40", "03:15", now, "2026-12-10")).toEqual({
      start: new Date(2026, 11, 10, 22, 40),
      end: new Date(2026, 11, 11, 3, 15),
    });
    expect(resolveLoggedSleep("09:30", "10:15", now, "2026-12-10")).toEqual({
      start: new Date(2026, 11, 10, 9, 30),
      end: new Date(2026, 11, 10, 10, 15),
    });
    // Month and year ends roll over.
    expect(resolveLoggedSleep("23:00", "01:00", now, "2026-12-31")!.end).toEqual(new Date(2027, 0, 1, 1, 0));
  });

  it("equal times give an empty sleep, which the form rejects", () => {
    const same = resolveLoggedSleep("09:00", "09:00", now)!;
    expect(same.end.getTime()).toBe(same.start.getTime());
    const pinned = resolveLoggedSleep("09:00", "09:00", now, "2026-12-10")!;
    expect(pinned.end.getTime()).toBe(pinned.start.getTime());
  });

  it("spans a DST change by real elapsed time", () => {
    // 2026-10-25: 03:00 CEST -> 02:00 CET; 22:00 -> 06:00 is 9 hours.
    const autumn = resolveLoggedSleep("22:00", "06:00", new Date(2026, 9, 25, 12, 0))!;
    expect(elapsedMinutes(autumn.start.toISOString(), autumn.end)).toBe(9 * 60);
    // 2026-03-29: 02:00 CET -> 03:00 CEST; 22:00 -> 06:00 is 7 hours.
    const spring = resolveLoggedSleep("22:00", "06:00", new Date(2026, 2, 29, 12, 0), "2026-03-28")!;
    expect(elapsedMinutes(spring.start.toISOString(), spring.end)).toBe(7 * 60);
  });

  it("is null when a time is not a clock time", () => {
    expect(resolveLoggedSleep("", "03:15", now)).toBeNull();
    expect(resolveLoggedSleep("22:40", "25:00", now, "2026-12-10")).toBeNull();
  });
});

describe("isIsoDate", () => {
  it.each(["2026-12-10", "2024-02-29", "1999-01-01"])("%s is a date", (text) => {
    expect(isIsoDate(text)).toBe(true);
  });

  it.each(["", null, undefined, "2026-02-29", "2026-13-01", "2026-12-00", "2026-12-1", "10.12.2026", "2026-12-10T08:00", " 2026-12-10", "0099-01-01", "1899-12-31"])(
    "%j is not a date",
    (text) => {
      expect(isIsoDate(text)).toBe(false);
    },
  );
});

describe("atLocalTime", () => {
  it("is the local instant at that clock time on that day", () => {
    expect(atLocalTime("2026-12-10", "08:00")).toEqual(new Date(2026, 11, 10, 8, 0));
    expect(atLocalTime("2026-12-10", "8:05")).toEqual(new Date(2026, 11, 10, 8, 5));
    expect(atLocalTime("2026-12-10", "23:59:00")?.toISOString()).toBe("2026-12-10T22:59:00.000Z");
  });

  it("follows DST: summer time is UTC+2, a skipped wall time moves forward", () => {
    expect(atLocalTime("2026-07-01", "12:00")?.toISOString()).toBe("2026-07-01T10:00:00.000Z");
    // Europe/Oslo springs forward at 02:00 on 29 March 2026.
    expect(atLocalTime("2026-03-29", "02:30")?.toISOString()).toBe("2026-03-29T01:30:00.000Z");
  });

  it.each([
    ["2026-02-30", "08:00"],
    ["2026-12-10", "24:00"],
    ["2026-12-10", "08:60"],
    ["2026-12-10", ""],
    ["2026-12-10", "8"],
  ])("is null for %s %s", (date, hhmm) => {
    expect(atLocalTime(date, hhmm)).toBeNull();
  });
});
