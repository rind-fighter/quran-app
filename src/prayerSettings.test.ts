import { afterEach, describe, expect, it, vi } from "vitest";
import { CALCULATION_METHODS } from "./prayerApi";
import { METHOD_KEY, readMethod } from "./prayerSettings";

const DEFAULT_METHOD = CALCULATION_METHODS[0].id;

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("prayer calculation method", () => {
  it("keeps the stored key stable, so a saved choice is not lost on upgrade", () => {
    expect(METHOD_KEY).toBe("quran_prayer_method");
  });

  it("falls back to the first listed method when nothing is stored", () => {
    expect(readMethod()).toBe(DEFAULT_METHOD);
    expect(DEFAULT_METHOD).toBe(3);
  });

  it("returns the method the user picked, not the default", () => {
    localStorage.setItem(METHOD_KEY, "8");

    expect(readMethod()).toBe(8);
    expect(readMethod()).not.toBe(DEFAULT_METHOD);
  });

  it("reads every method the panel offers", () => {
    for (const option of CALCULATION_METHODS) {
      localStorage.setItem(METHOD_KEY, String(option.id));
      expect(readMethod()).toBe(option.id);
    }
  });

  it("ignores a stored value the app no longer offers", () => {
    localStorage.setItem(METHOD_KEY, "7");
    expect(readMethod()).toBe(DEFAULT_METHOD);

    localStorage.setItem(METHOD_KEY, "gulf");
    expect(readMethod()).toBe(DEFAULT_METHOD);
  });

  it("survives storage that throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage disabled");
    });

    expect(readMethod()).toBe(DEFAULT_METHOD);
  });
});
