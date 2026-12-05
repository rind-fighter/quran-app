import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useBookmarks, type Bookmark } from "./useBookmarks";

const STORAGE_KEY = "quran_bookmarks";

function makeBookmark(overrides: Partial<Omit<Bookmark, "savedAt">> = {}) {
  const { savedAt: _ignored, ...rest } = baseBookmark;
  void _ignored;
  return { ...rest, ...overrides };
}

const baseBookmark: Bookmark = {
  surah: 1,
  surahName: "Al-Faatiha",
  numberInSurah: 1,
  globalNumber: 1,
  arabic: "بِسْمِ ٱللَّهِ",
  translation: "In the name of Allah",
  savedAt: 0,
};

function storedBookmarks(): Bookmark[] {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe("useBookmarks", () => {
  it("starts empty", () => {
    const { result } = renderHook(() => useBookmarks());
    expect(result.current.bookmarks).toEqual([]);
    expect(result.current.isBookmarked(1)).toBe(false);
  });

  it("adds a bookmark and persists it", () => {
    const { result } = renderHook(() => useBookmarks());

    act(() => {
      result.current.toggleBookmark(makeBookmark());
    });

    expect(result.current.bookmarks).toHaveLength(1);
    expect(result.current.isBookmarked(1)).toBe(true);
    expect(result.current.bookmarks[0].savedAt).toBeGreaterThan(0);

    const stored = storedBookmarks();
    expect(stored).toHaveLength(1);
    expect(stored[0].globalNumber).toBe(1);
  });

  it("toggles the same verse back off", () => {
    const { result } = renderHook(() => useBookmarks());

    act(() => {
      result.current.toggleBookmark(makeBookmark());
    });
    act(() => {
      result.current.toggleBookmark(makeBookmark());
    });

    expect(result.current.bookmarks).toEqual([]);
    expect(storedBookmarks()).toEqual([]);
  });

  it("keeps entries sorted by their position in the Quran", () => {
    const { result } = renderHook(() => useBookmarks());

    act(() => {
      result.current.toggleBookmark(makeBookmark({ globalNumber: 100 }));
    });
    act(() => {
      result.current.toggleBookmark(makeBookmark({ globalNumber: 7 }));
    });

    expect(result.current.bookmarks.map((b) => b.globalNumber)).toEqual([
      7, 100,
    ]);
  });

  it("restores bookmarks after a reload", () => {
    const { result: first } = renderHook(() => useBookmarks());

    act(() => {
      first.current.toggleBookmark(makeBookmark());
    });

    // A fresh hook instance behaves like a page reload
    const { result: second } = renderHook(() => useBookmarks());
    expect(second.current.bookmarks).toHaveLength(1);
    expect(second.current.isBookmarked(1)).toBe(true);
  });

  it("removes a bookmark by its global number", () => {
    const { result } = renderHook(() => useBookmarks());

    act(() => {
      result.current.toggleBookmark(makeBookmark());
    });
    act(() => {
      result.current.removeBookmark(1);
    });

    expect(result.current.bookmarks).toEqual([]);
    expect(storedBookmarks()).toEqual([]);
  });

  it("handles corrupt stored data without crashing", () => {
    localStorage.setItem(STORAGE_KEY, "not json");
    const { result } = renderHook(() => useBookmarks());
    expect(result.current.bookmarks).toEqual([]);
  });
});
