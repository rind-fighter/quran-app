import { useCallback, useEffect, useState } from "react";
import { useStorageEvent } from "./useStorageEvent";

export interface RecentSurah {
  surah: number;
  surahName: string;
  /** Ayah that was last open in that surah */
  ayah: number;
  openedAt: number;
}

const STORAGE_KEY = "quran_recent_surahs";
/** Kept short: the dashboard strip only has room for a few chips. */
export const RECENT_LIMIT = 4;

function readStored(): RecentSurah[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<number>();
    const recent: RecentSurah[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const surah = Number(record.surah);
      const ayah = Number(record.ayah);
      const surahName =
        typeof record.surahName === "string" ? record.surahName.trim() : "";
      if (!Number.isInteger(surah) || surah < 1 || surah > 114) continue;
      if (!Number.isInteger(ayah) || ayah < 1) continue;
      if (!surahName || seen.has(surah)) continue;
      seen.add(surah);
      recent.push({
        surah,
        surahName,
        ayah,
        openedAt: typeof record.openedAt === "number" ? record.openedAt : 0,
      });
    }

    return recent
      .sort((a, b) => b.openedAt - a.openedAt)
      .slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

/** Remembers the surahs the reader opened most recently */
export function useRecentSurahs() {
  const [recent, setRecent] = useState<RecentSurah[]>(readStored);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
    } catch {
      // Storage may be unavailable; the list still lives in memory.
    }
  }, [recent]);

  useStorageEvent(STORAGE_KEY, () => setRecent(readStored()));

  const record = useCallback(
    (surah: number, surahName: string, ayah: number) => {
      setRecent((current) =>
        [
          { surah, surahName, ayah, openedAt: Date.now() },
          // One chip per surah, newest first
          ...current.filter((item) => item.surah !== surah),
        ].slice(0, RECENT_LIMIT)
      );
    },
    []
  );

  return { recent, record };
}
