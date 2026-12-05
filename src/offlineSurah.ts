import { stripBasmala, type Ayah } from "./quranApi";

const KEY = "quran_offline_surah";

export interface OfflineSurah {
  surah: number;
  name: string;
  savedAt: number;
  ayahs: Ayah[];
}

/**
 * Keeps exactly one surah (Arabic + translation) in local storage. Opening a
 * new surah replaces it, which keeps well inside the usual storage quota.
 * Failures (private mode, quota) are non-fatal: the reader simply stays
 * network-only.
 */
export function saveOfflineSurah(
  surah: number,
  name: string,
  ayahs: Ayah[]
): void {
  if (ayahs.length === 0) return;

  const payload: OfflineSurah = {
    surah,
    name,
    savedAt: Date.now(),
    ayahs,
  };

  try {
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Ignore storage failures.
    }
  }
}

function parseCached(raw: string): OfflineSurah | null {
  const parsed = JSON.parse(raw) as Partial<OfflineSurah>;
  if (
    typeof parsed.surah !== "number" ||
    !Array.isArray(parsed.ayahs) ||
    parsed.ayahs.length === 0
  ) {
    return null;
  }

  const surahNumber = parsed.surah;
  const ayahs = parsed.ayahs
    .filter(
      (ayah): ayah is Ayah =>
        typeof ayah?.numberInSurah === "number" &&
        typeof ayah?.globalNumber === "number" &&
        typeof ayah?.arabic === "string" &&
        typeof ayah?.translation === "string"
    )
    // Caches written before the source fix still carry the merged basmala on
    // ayah 1. Only that verse is cleaned so no other text can ever be edited.
    .map((ayah) =>
      ayah.numberInSurah === 1
        ? { ...ayah, arabic: stripBasmala(surahNumber, ayah.arabic) }
        : ayah
    );
  if (ayahs.length === 0) return null;

  return {
    surah: surahNumber,
    name: typeof parsed.name === "string" ? parsed.name : "",
    savedAt:
      typeof parsed.savedAt === "number" && Number.isFinite(parsed.savedAt)
        ? parsed.savedAt
        : 0,
    ayahs,
  };
}

/** Returns the cached copy only when it belongs to the requested surah. */
export function readOfflineSurah(surah: number): OfflineSurah | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const cached = parseCached(raw);
    return cached?.surah === surah ? cached : null;
  } catch {
    return null;
  }
}

/** Returns whichever surah is saved, for status displays (no surah filter). */
export function readSavedOfflineSurah(): OfflineSurah | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseCached(raw) : null;
  } catch {
    return null;
  }
}
