import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isReadingStyle,
  READING_STYLES,
  THEMES,
  useReadingStyle,
  useTheme,
} from "./useSettings";

const STORAGE_KEY = "quran_reading_style";

function rootStyleAttr() {
  return document.documentElement.getAttribute("data-reading-style");
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-reading-style");
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-reading-style");
  document.querySelector('meta[name="theme-color"]')?.remove();
  document.documentElement.removeAttribute("data-theme");
});

describe("isReadingStyle", () => {
  it("accepts every preset the Display control offers", () => {
    for (const option of READING_STYLES) {
      expect(isReadingStyle(option.id)).toBe(true);
    }
  });

  it("accepts compact even though it is not the default", () => {
    // The select renders every READING_STYLES entry; a preset missing from the
    // type/validator silently stops applying when picked.
    expect(isReadingStyle("compact")).toBe(true);
  });

  it("rejects values the control never produces", () => {
    expect(isReadingStyle("nope")).toBe(false);
    expect(isReadingStyle("")).toBe(false);
    expect(isReadingStyle(null)).toBe(false);
    expect(isReadingStyle(undefined)).toBe(false);
  });
});

describe("useReadingStyle", () => {
  it("defaults to classic and publishes it on the root element", () => {
    const { result } = renderHook(() => useReadingStyle());

    expect(result.current.style).toBe("classic");
    expect(rootStyleAttr()).toBe("classic");
  });

  it("applies and persists a newly chosen preset", () => {
    const { result } = renderHook(() => useReadingStyle());

    act(() => {
      result.current.setStyle("spacious");
    });

    expect(result.current.style).toBe("spacious");
    expect(rootStyleAttr()).toBe("spacious");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("spacious");
  });

  it("restores a saved preset after a reload", () => {
    localStorage.setItem(STORAGE_KEY, "compact");

    const { result } = renderHook(() => useReadingStyle());

    expect(result.current.style).toBe("compact");
    expect(rootStyleAttr()).toBe("compact");
  });

  it("falls back to classic when the saved value is unknown", () => {
    localStorage.setItem(STORAGE_KEY, "retired-style");

    const { result } = renderHook(() => useReadingStyle());

    expect(result.current.style).toBe("classic");
    expect(rootStyleAttr()).toBe("classic");
  });
});

describe("useTheme", () => {
  function themeColor() {
    return document
      .querySelector('meta[name="theme-color"]')
      ?.getAttribute("content");
  }

  beforeEach(() => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = "#0b0b0b";
    document.head.append(meta);
  });

  it("keeps the browser chrome colour in sync with the palette", () => {
    const { result } = renderHook(() => useTheme());

    const sand = THEMES.find((item) => item.id === "sand");
    act(() => {
      result.current.setTheme("sand");
    });

    expect(themeColor()).toBe(sand?.bg);
  });
});
