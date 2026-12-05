import { describe, expect, it } from "vitest";
import {
  apiDate,
  duePrayers,
  formatMinutes,
  localNow,
  parseTimings,
  timeToMinutes,
} from "./schedule.mjs";

describe("timeToMinutes", () => {
  it("parses HH:MM and ignores a trailing timezone", () => {
    expect(timeToMinutes("04:57")).toBe(297);
    expect(timeToMinutes("04:57 (PKT)")).toBe(297);
    expect(timeToMinutes("00:00")).toBe(0);
  });

  it("rejects invalid input", () => {
    expect(timeToMinutes("")).toBeNull();
    expect(timeToMinutes("24:00")).toBeNull();
    expect(timeToMinutes("12:60")).toBeNull();
    expect(timeToMinutes(undefined)).toBeNull();
  });
});

describe("parseTimings", () => {
  it("keeps the five prayers and drops the rest", () => {
    const parsed = parseTimings({
      Fajr: "05:01",
      Sunrise: "06:20",
      Dhuhr: "12:30",
      Asr: "15:45",
      Maghrib: "18:10",
      Isha: "19:40",
      Midnight: "00:15",
    });
    expect(parsed).toEqual({
      Fajr: 301,
      Dhuhr: 750,
      Asr: 945,
      Maghrib: 1090,
      Isha: 1180,
    });
  });
});

describe("duePrayers", () => {
  const timings = { Fajr: 300, Dhuhr: 720 };

  it("returns prayers inside the due window only", () => {
    expect(duePrayers(300, timings)).toEqual(["Fajr"]);
    expect(duePrayers(302, timings)).toEqual(["Fajr"]);
    expect(duePrayers(305, timings)).toEqual([]);
    expect(duePrayers(299, timings)).toEqual([]);
  });

  it("skips prayers already sent today", () => {
    expect(duePrayers(301, timings, ["Fajr"])).toEqual([]);
  });
});

describe("zone helpers", () => {
  it("reads wall-clock time in the given timezone", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    expect(localNow("Asia/Karachi", now)).toEqual({
      dateKey: "2026-12-04",
      minutes: 17 * 60,
    });
    expect(localNow("America/New_York", now)).toEqual({
      dateKey: "2026-12-04",
      minutes: 7 * 60,
    });
  });

  it("formats minutes and AlAdhan dates", () => {
    expect(formatMinutes(297)).toBe("04:57");
    expect(apiDate("2026-12-04")).toBe("04-12-2026");
  });
});
