import { useCallback, useEffect, useState } from "react";
import { useStorageEvent } from "./useStorageEvent";

export interface Bookmark {
  surah: number;
  surahName: string;
  numberInSurah: number;
  globalNumber: number;
  arabic: string;
  translation: string;
  savedAt: number;
}

const STORAGE_KEY = "quran_bookmarks";

function readStored(): Bookmark[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(readStored);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // Storage may be unavailable (private mode / quota); bookmarks stay in memory.
    }
  }, [bookmarks]);

  useStorageEvent(STORAGE_KEY, () => setBookmarks(readStored()));

  const toggleBookmark = useCallback((bookmark: Omit<Bookmark, "savedAt">) => {
    setBookmarks((current) => {
      const exists = current.some(
        (b) => b.globalNumber === bookmark.globalNumber
      );
      if (exists) {
        return current.filter((b) => b.globalNumber !== bookmark.globalNumber);
      }
      return [...current, { ...bookmark, savedAt: Date.now() }].sort(
        (a, b) => a.globalNumber - b.globalNumber
      );
    });
  }, []);

  const isBookmarked = useCallback(
    (globalNumber: number) =>
      bookmarks.some((b) => b.globalNumber === globalNumber),
    [bookmarks]
  );

  const removeBookmark = useCallback((globalNumber: number) => {
    setBookmarks((current) =>
      current.filter((b) => b.globalNumber !== globalNumber)
    );
  }, []);

  return { bookmarks, toggleBookmark, isBookmarked, removeBookmark };
}
