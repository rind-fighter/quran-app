import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RECENT_LIMIT, useRecentSurahs } from "./useRecentSurahs";

const STORAGE_KEY = "quran_recent_surahs";

function stored(): { surah: number }[] {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe("useRecentSurahs", () => {
  it("starts empty", () => {
    const { result } = renderHook(() => useRecentSurahs());
    expect(result.current.recent).toEqual([]);
  });

  it("records a surah and persists it", () => {
    const { result } = renderHook(() => useRecentSurahs());

    act(() => {
      result.current.record(36, "Yaseen", 12);
    });

    expect(result.current.recent).toEqual([
      {
        surah: 36,
        surahName: "Yaseen",
        ayah: 12,
        openedAt: expect.any(Number),
      },
    ]);
    expect(stored()).toHaveLength(1);
  });

  it("moves a reopened surah to the front with its latest ayah", () => {
    const { result } = renderHook(() => useRecentSurahs());

    act(() => {
      result.current.record(36, "Yaseen", 12);
    });
    act(() => {
      result.current.record(2, "Al-Baqara", 255);
    });
    act(() => {
      result.current.record(36, "Yaseen", 40);
    });

    expect(result.current.recent.map((item) => item.surah)).toEqual([36, 2]);
    expect(result.current.recent[0].ayah).toBe(40);
  });

  it("caps the list at the limit", () => {
    const { result } = renderHook(() => useRecentSurahs());

    for (let surah = 1; surah <= RECENT_LIMIT + 2; surah += 1) {
      act(() => {
        result.current.record(surah, `Surah ${surah}`, 1);
      });
    }

    expect(result.current.recent).toHaveLength(RECENT_LIMIT);
    expect(result.current.recent[0].surah).toBe(RECENT_LIMIT + 2);
  });

  it("restores the list after a reload", () => {
    const { result: first } = renderHook(() => useRecentSurahs());

    act(() => {
      first.current.record(18, "Al-Kahf", 10);
    });

    const { result: second } = renderHook(() => useRecentSurahs());
    expect(second.current.recent).toHaveLength(1);
    expect(second.current.recent[0].surahName).toBe("Al-Kahf");
  });

  it("ignores corrupt or out-of-range stored entries", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { surah: 0, surahName: "Nope", ayah: 1 },
        { surah: 36, surahName: "Yaseen", ayah: 0 },
        { surah: 18, surahName: "  ", ayah: 1 },
        { surah: 2, surahName: "Al-Baqara", ayah: 255 },
      ])
    );

    const { result } = renderHook(() => useRecentSurahs());
    expect(result.current.recent.map((item) => item.surah)).toEqual([2]);

    localStorage.setItem(STORAGE_KEY, "not json");
    const { result: broken } = renderHook(() => useRecentSurahs());
    expect(broken.current.recent).toEqual([]);
  });
});
