import { useCallback, useEffect, useState } from "react";
import { useStorageEvent } from "./useStorageEvent";

export interface LastRead {
  surah: number;
  surahName: string;
  /** Ayah number within the surah */
  ayah: number;
  updatedAt: number;
}

const STORAGE_KEY = "quran_last_read";

function readStored(): LastRead | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.surah !== "number" ||
      typeof parsed?.ayah !== "number" ||
      typeof parsed?.surahName !== "string"
    ) {
      return null;
    }
    return {
      surah: parsed.surah,
      surahName: parsed.surahName,
      ayah: parsed.ayah,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

/** Remembers the last reading position so the reader can resume exactly there */
export function useLastRead() {
  const [lastRead, setLastRead] = useState<LastRead | null>(readStored);

  useEffect(() => {
    try {
      if (lastRead) localStorage.setItem(STORAGE_KEY, JSON.stringify(lastRead));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage may be unavailable; the position still lives in memory.
    }
  }, [lastRead]);

  useStorageEvent(STORAGE_KEY, () => setLastRead(readStored()));

  const setPosition = useCallback(
    (surah: number, surahName: string, ayah: number) => {
      setLastRead((current) => {
        // Ignore no-op moves so scrolling does not rewrite storage constantly
        if (
          current &&
          current.surah === surah &&
          current.ayah === ayah &&
          current.surahName === surahName
        ) {
          return current;
        }
        return { surah, surahName, ayah, updatedAt: Date.now() };
      });
    },
    []
  );

  return { lastRead, setPosition };
}
