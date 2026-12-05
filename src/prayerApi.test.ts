import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NO_OFFSETS,
  clampOffset,
  describeOffsets,
  fetchPrayerTimes,
  fetchPrayerTimesByCity,
  formatCountdown,
  formatTune,
  getNextPrayer,
  prayerDayKey,
  prayerInstant,
  type PrayerEntry,
} from "./prayerApi";

/** Builds a prayer list from "HH:MM" strings, mirroring the API parser */
function makePrayers(times: Record<string, string>): PrayerEntry[] {
  return Object.entries(times).map(([name, time]) => {
    const [hours, minutes] = time.split(":").map(Number);
    return { name, time, minutes: hours * 60 + minutes };
  });
}

const prayers = makePrayers({
  Fajr: "04:57",
  Dhuhr: "11:42",
  Asr: "14:44",
  Maghrib: "17:04",
  Isha: "18:34",
});

function at(hours: number, minutes: number): Date {
  const date = new Date(2026, 10, 29); // 29 Nov 2026
  date.setHours(hours, minutes, 0, 0);
  return date;
}

describe("manual offsets", () => {
  it("places values in AlAdhan's Imsak,Fajr,Sunrise,Dhuhr,Asr,Maghrib,Sunset,Isha,Midnight order", () => {
    expect(formatTune(NO_OFFSETS)).toBe("0,0,0,0,0,0,0,0,0");
    // Fajr is slot 1, not slot 0 (slot 0 is Imsak), and Isha is slot 7.
    expect(formatTune({ ...NO_OFFSETS, Fajr: 2, Isha: -1 })).toBe(
      "0,2,0,0,0,0,0,-1,0"
    );
    expect(
      formatTune({
        ...NO_OFFSETS,
        Fajr: 2,
        Sunrise: 1,
        Dhuhr: 3,
        Asr: 4,
        Maghrib: 5,
        Isha: -1,
      })
    ).toBe("0,2,1,3,4,5,0,-1,0");
  });

  it("keeps offsets within the ±60 minute range in their slots", () => {
    expect(formatTune({ ...NO_OFFSETS, Fajr: 90 })).toBe("0,60,0,0,0,0,0,0,0");
  });

  it("clamps and truncates offsets to a ±60 minute range", () => {
    expect(clampOffset(90)).toBe(60);
    expect(clampOffset(-90)).toBe(-60);
    expect(clampOffset(1.9)).toBe(1);
    expect(clampOffset(Number.NaN)).toBe(0);
  });

  it("describes only the tuned prayers", () => {
    expect(describeOffsets(NO_OFFSETS)).toBe("");
    expect(describeOffsets({ ...NO_OFFSETS, Dhuhr: 3, Isha: -2 })).toBe(
      "Dhuhr +3, Isha -2"
    );
  });
});

describe("resolved coordinates", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const timings = {
    Fajr: "04:57",
    Sunrise: "06:20",
    Dhuhr: "11:42",
    Asr: "14:44",
    Maghrib: "17:04",
    Isha: "18:34",
  };

  function respondWith(meta: Record<string, unknown>) {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              code: 200,
              data: {
                timings,
                date: { readable: "2 Dec 2026" },
                meta: { timezone: "Asia/Riyadh", ...meta },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
      )
    );
  }

  it("uses the requested coordinates, not the method's calibration city", async () => {
    // AlAdhan reports Makkah under meta.method.location for coordinate lookups
    // with the Umm al-Qura method, even when the request is for Riyadh.
    respondWith({
      latitude: 24.7136,
      longitude: 46.6753,
      method: { location: { latitude: 21.3890824, longitude: 39.8579118 } },
    });

    const day = await fetchPrayerTimes(24.7136, 46.6753, 4);
    expect(day.latitude).toBe(24.7136);
    expect(day.longitude).toBe(46.6753);
  });

  it("falls back to the requested coordinates when meta carries none", async () => {
    respondWith({
      method: { location: { latitude: 21.3890824, longitude: 39.8579118 } },
    });

    const day = await fetchPrayerTimes(51.5072, -0.1276, 3);
    expect(day.latitude).toBe(51.5072);
    expect(day.longitude).toBe(-0.1276);
  });

  it("does not invent coordinates for a city lookup", async () => {
    // timingsByCity returns AlAdhan's placeholder pair plus the method's city.
    respondWith({
      latitude: 8.8888888,
      longitude: 7.7777777,
      method: { location: { latitude: 21.3890824, longitude: 39.8579118 } },
    });

    const day = await fetchPrayerTimesByCity("London", "United Kingdom", 4);
    expect(day.latitude).toBeNull();
    expect(day.longitude).toBeNull();
    expect(day.prayers).toHaveLength(5);
  });
});

describe("alert timing in the location timezone", () => {
  it("builds the instant from the location's wall clock", () => {
    // 17:00 UTC is 20:00 in Riyadh; Fajr 04:57 there is 01:57 UTC.
    const now = new Date("2026-11-29T17:00:00Z");
    expect(prayerInstant(4 * 60 + 57, now, "Asia/Riyadh").toISOString()).toBe(
      "2026-11-29T01:57:00.000Z"
    );
  });

  it("uses the device clock when no timezone is known", () => {
    const now = new Date(2026, 10, 29, 10, 0);
    const target = prayerInstant(11 * 60 + 42, now);
    expect(target.getHours()).toBe(11);
    expect(target.getMinutes()).toBe(42);
  });

  it("keys the day by the location timezone, not the device one", () => {
    const lateUtc = new Date("2026-11-29T22:00:00Z"); // 01:00 next day in Riyadh
    expect(prayerDayKey(lateUtc, "Asia/Riyadh")).toBe("2026-11-30");
    expect(prayerDayKey(lateUtc, "UTC")).toBe("2026-11-29");
  });
});

describe("getNextPrayer", () => {
  it("picks the next prayer later the same day", () => {
    const next = getNextPrayer(prayers, at(10, 0));
    expect(next?.prayer.name).toBe("Dhuhr");
    expect(next?.tomorrow).toBe(false);
    expect(next?.prayer.time).toBe("11:42");
  });

  it("rolls over to Fajr the next morning after Isha", () => {
    const next = getNextPrayer(prayers, at(23, 0));
    expect(next?.prayer.name).toBe("Fajr");
    expect(next?.tomorrow).toBe(true);
  });

  it("targets today when still before Fajr", () => {
    const next = getNextPrayer(prayers, at(3, 0));
    expect(next?.prayer.name).toBe("Fajr");
    expect(next?.tomorrow).toBe(false);
  });

  it("moves on as soon as a prayer time is reached", () => {
    // 11:42 exactly should already look ahead to Asr
    const next = getNextPrayer(prayers, at(11, 42));
    expect(next?.prayer.name).toBe("Asr");
  });

  it("builds a target instant matching the prayer time", () => {
    const next = getNextPrayer(prayers, at(10, 0));
    expect(next?.target.getHours()).toBe(11);
    expect(next?.target.getMinutes()).toBe(42);
  });

  it("sets tomorrow's target one day ahead for Fajr", () => {
    const now = at(23, 0);
    const next = getNextPrayer(prayers, now)!;

    const expected = new Date(now);
    expected.setDate(expected.getDate() + 1);
    expected.setHours(4, 57, 0, 0);

    expect(next.target.getTime()).toBe(expected.getTime());
    expect(next.target.getDate()).toBe(now.getDate() + 1);
    expect(next.target.getHours()).toBe(4);
  });

  it("returns null when there are no prayers", () => {
    expect(getNextPrayer([], at(10, 0))).toBeNull();
  });

  it("reads prayer times in the location timezone, not the device one", () => {
    // 17:00 UTC is 20:00 in Riyadh, so Isha 18:34 has passed.
    const next = getNextPrayer(
      prayers,
      new Date("2026-11-29T17:00:00Z"),
      "Asia/Riyadh"
    )!;
    expect(next.prayer.name).toBe("Fajr");
    expect(next.tomorrow).toBe(true);
    // 04:57 on 30 Nov in Riyadh is 01:57 UTC.
    expect(next.target.toISOString()).toBe("2026-11-30T01:57:00.000Z");
  });

  it("builds the target at the location's wall-clock time", () => {
    // 06:00 UTC is 09:00 in Riyadh, before Dhuhr at 11:42 local.
    const next = getNextPrayer(
      prayers,
      new Date("2026-11-29T06:00:00Z"),
      "Asia/Riyadh"
    )!;
    expect(next.prayer.name).toBe("Dhuhr");
    expect(next.target.toISOString()).toBe("2026-11-29T08:42:00.000Z");
  });
});

describe("formatCountdown", () => {
  it("formats minutes and seconds under an hour", () => {
    expect(formatCountdown(65_000)).toBe("1:05");
    expect(formatCountdown(0)).toBe("0:00");
  });

  it("adds hours when the wait is longer", () => {
    expect(formatCountdown(3_665_000)).toBe("1:01:05");
  });

  it("clamps negative durations to zero", () => {
    expect(formatCountdown(-5_000)).toBe("0:00");
  });

  it("pads seconds in the hour format", () => {
    expect(formatCountdown(3_600_000)).toBe("1:00:00");
  });
});
