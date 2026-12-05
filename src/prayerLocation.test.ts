import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTimesForLocation, hasCity, hasCoordinates } from "./prayerApi";
import {
  PRAYER_LOCATION_KEY,
  readPrayerLocation,
  savePrayerLocation,
} from "./usePrayerAlerts";

function timingsResponse(timezone: string) {
  return new Response(
    JSON.stringify({
      code: 200,
      data: {
        timings: {
          Fajr: "05:23",
          Sunrise: "07:10",
          Dhuhr: "12:10",
          Asr: "15:17",
          Maghrib: "17:37",
          Isha: "18:51",
        },
        date: { readable: "2 Dec 2026" },
        meta: {
          latitude: 8.8888888,
          longitude: 7.7777777,
          timezone,
        },
      },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("saved prayer place", () => {
  it("stores a city without inventing coordinates", () => {
    savePrayerLocation({
      city: "London",
      country: "United Kingdom",
      label: "London, United Kingdom",
      method: 3,
    });

    const saved = readPrayerLocation();
    expect(saved).toMatchObject({
      city: "London",
      country: "United Kingdom",
      label: "London, United Kingdom",
      method: 3,
    });
    expect(saved?.lat).toBeUndefined();
    expect(saved && hasCity(saved)).toBe(true);
    expect(saved && hasCoordinates(saved)).toBe(false);
  });

  it("still reads locations saved by older builds", () => {
    localStorage.setItem(
      PRAYER_LOCATION_KEY,
      JSON.stringify({ lat: 24.86, lng: 67.0, method: 1 })
    );

    const saved = readPrayerLocation();
    expect(saved).toMatchObject({ lat: 24.86, lng: 67.0, method: 1 });
    expect(saved && hasCoordinates(saved)).toBe(true);
  });

  it("rejects a saved place with neither coordinates nor a city", () => {
    localStorage.setItem(PRAYER_LOCATION_KEY, JSON.stringify({ method: 3 }));
    expect(readPrayerLocation()).toBeNull();
  });

  it("queries AlAdhan by city for a city place", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      timingsResponse("Europe/London")
    );
    vi.stubGlobal("fetch", fetchMock);

    savePrayerLocation({
      city: "London",
      country: "United Kingdom",
      method: 3,
    });
    const day = await fetchTimesForLocation(readPrayerLocation()!);

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("/timingsByCity?");
    expect(url).toContain("city=London");
    expect(url).toContain("country=United%20Kingdom");
    expect(day.latitude).toBeNull();
    expect(day.longitude).toBeNull();
    expect(day.prayers).toHaveLength(5);
  });

  it("queries AlAdhan by coordinates for a coordinate place", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      timingsResponse("Asia/Riyadh")
    );
    vi.stubGlobal("fetch", fetchMock);

    savePrayerLocation({ lat: 24.7136, lng: 46.6753, method: 4 });
    const day = await fetchTimesForLocation(readPrayerLocation()!);

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("/timings?latitude=24.7136&longitude=46.6753");
    expect(url).not.toContain("timingsByCity");
    expect(day.latitude).toBe(24.7136);
  });

  it("rejects when nothing usable is saved", async () => {
    await expect(fetchTimesForLocation({ method: 3 })).rejects.toThrow(
      "No prayer location"
    );
  });
});
