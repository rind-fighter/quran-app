import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PrayerTimes from "./PrayerTimes";
import { METHOD_KEY, readMethod } from "./prayerSettings";
import { PRAYER_LOCATION_KEY, type PrayerAlertsApi } from "./usePrayerAlerts";

const { fixture } = vi.hoisted(() => ({
  fixture: {
    dateLabel: "Dec 1, 2026",
    hijriLabel: "Jumada II 21, 1448 AH",
    hijriLabelAr: "جمادى الآخرة ٢١ ١٤٤٨",
    timezone: "Asia/Riyadh",
    prayers: [
      { name: "Fajr", time: "05:23" },
      { name: "Dhuhr", time: "12:10" },
      { name: "Asr", time: "15:17" },
      { name: "Maghrib", time: "17:37" },
      { name: "Isha", time: "18:51" },
    ],
    latitude: 21.42,
    longitude: 39.83,
  },
}));

vi.mock("./prayerApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./prayerApi")>();
  return {
    ...actual,
    fetchPrayerTimes: vi.fn().mockResolvedValue(fixture),
    fetchPrayerTimesByCity: vi.fn().mockResolvedValue(fixture),
    getNextPrayer: vi.fn(() => ({
      prayer: fixture.prayers[1],
      target: new Date(Date.now() + 60 * 60 * 1000),
      tomorrow: false,
    })),
  };
});

vi.mock("./pushClient", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./pushClient")>();
  return {
    ...actual,
    listSubscriptions: vi.fn().mockResolvedValue([]),
    removeSubscription: vi.fn().mockResolvedValue(undefined),
  };
});

function makeAlerts(overrides: Partial<PrayerAlertsApi> = {}): PrayerAlertsApi {
  return {
    enabled: false,
    sound: true,
    toggleEnabled: vi.fn(),
    toggleSound: vi.fn(),
    permission: "default",
    requestPermission: vi.fn(),
    activeAlert: null,
    dismissAlert: vi.fn(),
    hasLocation: false,
    location: null,
    refreshLocation: vi.fn(),
    backgroundSupported: false,
    appInstalled: false,
    periodicSyncStatus: "unknown",
    pushArmed: false,
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  // jsdom has no geolocation; make the failure explicit and immediate.
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (_ok: unknown, fail: (error: unknown) => void) =>
        fail({ code: 1, PERMISSION_DENIED: 1 }),
    },
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

describe("PrayerTimes", () => {
  it("shows the panel head and a city fallback when location is refused", async () => {
    const onClose = vi.fn();
    const { container } = render(
      <PrayerTimes onClose={onClose} alerts={makeAlerts()} />
    );

    expect(screen.getByText("Prayer Times")).toBeTruthy();
    await waitFor(() =>
      expect(container.querySelector(".prayer-error")).not.toBeNull()
    );
    expect(container.querySelector(".city-form")).not.toBeNull();
    expect(container.querySelector(".prayer-list")).toBeNull();

    fireEvent.click(screen.getByText("Close"));
    expect(onClose).toHaveBeenCalled();
  });

  it("renders every section once a city supplies the times", async () => {
    const { container } = render(
      <PrayerTimes onClose={vi.fn()} alerts={makeAlerts()} />
    );
    await waitFor(() =>
      expect(container.querySelector(".city-form")).not.toBeNull()
    );

    const inputs =
      container.querySelectorAll<HTMLInputElement>(".city-form input");
    fireEvent.change(inputs[0], { target: { value: "Makkah" } });
    fireEvent.change(inputs[1], { target: { value: "Saudi Arabia" } });
    fireEvent.submit(container.querySelector(".city-form")!);

    await waitFor(() =>
      expect(container.querySelectorAll(".prayer-list li")).toHaveLength(5)
    );

    const rows = [...container.querySelectorAll(".prayer-list li")].map((li) =>
      li.textContent?.replace(/\s+/g, " ").trim()
    );
    expect(rows[0]).toContain("Fajr");
    expect(rows[0]).toContain("05:23");
    expect(rows[4]).toContain("Isha");

    expect(
      container.querySelector(".next-prayer")?.textContent?.replace(/\s+/g, " ")
    ).toContain("Dhuhr");
    expect(container.querySelectorAll(".prayer-selects select")).toHaveLength(
      3
    );
    expect(container.querySelectorAll(".offset-field input")).toHaveLength(6);
    expect(screen.getByText("Adhan alerts")).toBeTruthy();
    expect(screen.getByText("Alerts while the app is closed")).toBeTruthy();

    const { fetchPrayerTimesByCity } = await import("./prayerApi");
    expect(fetchPrayerTimesByCity).toHaveBeenCalledWith(
      "Makkah",
      "Saudi Arabia",
      expect.any(Number),
      expect.any(Number),
      expect.objectContaining({ latitudeAdjustmentMethod: expect.any(Number) })
    );

    // The city becomes the saved place, with no fabricated coordinates.
    const saved = JSON.parse(localStorage.getItem(PRAYER_LOCATION_KEY)!);
    expect(saved).toMatchObject({
      city: "Makkah",
      country: "Saudi Arabia",
      label: "Makkah, Saudi Arabia",
      method: 3,
    });
    expect(saved.lat).toBeUndefined();
    expect(saved.lng).toBeUndefined();
  });

  it("keeps the chosen calculation method after a reload", async () => {
    const first = render(
      <PrayerTimes onClose={vi.fn()} alerts={makeAlerts()} />
    );
    await waitFor(() =>
      expect(first.container.querySelector(".city-form")).not.toBeNull()
    );

    const inputs =
      first.container.querySelectorAll<HTMLInputElement>(".city-form input");
    fireEvent.change(inputs[0], { target: { value: "Makkah" } });
    fireEvent.submit(first.container.querySelector(".city-form")!);
    await waitFor(() =>
      expect(first.container.querySelectorAll(".prayer-list li")).toHaveLength(
        5
      )
    );

    const methodSelect = first.container.querySelector<HTMLSelectElement>(
      ".prayer-selects select"
    )!;
    expect(methodSelect.value).toBe("3");

    fireEvent.change(methodSelect, { target: { value: "8" } });

    await waitFor(() => expect(localStorage.getItem(METHOD_KEY)).toBe("8"));
    expect(readMethod()).toBe(8);

    // A fresh mount is what a page refresh really does: the panel must reopen on
    // the saved city (no geolocation prompt) and the saved method.
    first.unmount();
    const second = render(
      <PrayerTimes onClose={vi.fn()} alerts={makeAlerts()} />
    );

    await waitFor(() =>
      expect(second.container.querySelectorAll(".prayer-list li")).toHaveLength(
        5
      )
    );
    expect(second.container.querySelector(".city-form")).toBeNull();
    expect(
      second.container.querySelector<HTMLSelectElement>(
        ".prayer-selects select"
      )!.value
    ).toBe("8");
  });

  it("surfaces a retry when the prayer request fails", async () => {
    const { fetchPrayerTimesByCity } = await import("./prayerApi");
    vi.mocked(fetchPrayerTimesByCity).mockRejectedValueOnce(
      new Error("offline")
    );

    const { container } = render(
      <PrayerTimes onClose={vi.fn()} alerts={makeAlerts()} />
    );
    await waitFor(() =>
      expect(container.querySelector(".city-form")).not.toBeNull()
    );
    fireEvent.change(container.querySelector(".city-form input")!, {
      target: { value: "Nowhere" },
    });
    fireEvent.submit(container.querySelector(".city-form")!);

    await waitFor(() =>
      expect(container.querySelector(".prayer-error")).not.toBeNull()
    );
    expect(screen.getByText("Try again")).toBeTruthy();
  });
});
