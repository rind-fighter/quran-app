import { fetchWithTimeout } from "./http";
import type { MessageKey } from "./i18n";

const BASE = "https://api.quran.com/api/v4";

export interface TafsirSource {
  id: number;
  label: string;
  language: "en" | "ar";
}

export const TAFSIR_SOURCES: TafsirSource[] = [
  { id: 169, label: "Ibn Kathir (English)", language: "en" },
  { id: 16, label: "Al-Muyassar (العربية)", language: "ar" },
  { id: 91, label: "Al-Sa'di (العربية)", language: "ar" },
  { id: 90, label: "Al-Qurtubi (العربية)", language: "ar" },
  { id: 15, label: "Al-Tabari (العربية)", language: "ar" },
];

export const DEFAULT_TAFSIR_ID = TAFSIR_SOURCES[0].id;

export function getTafsirSource(id: number): TafsirSource {
  return TAFSIR_SOURCES.find((source) => source.id === id) ?? TAFSIR_SOURCES[0];
}

const TAFSIR_LABEL_KEYS: Record<number, MessageKey> = {
  169: "tafsir.source.ibnKathir",
  16: "tafsir.source.muyassar",
  91: "tafsir.source.sadi",
  90: "tafsir.source.qurtubi",
  15: "tafsir.source.tabari",
};

/** Localized commentary name; falls back to the published label. */
export function tafsirSourceLabel(
  source: TafsirSource,
  t: (key: MessageKey) => string
): string {
  const key = TAFSIR_LABEL_KEYS[source.id];
  return key ? t(key) : source.label;
}

/** Tafsir keyed by ayah number within the surah */
export type SurahTafsir = Record<number, string>;

const cache = new Map<string, Promise<SurahTafsir>>();

/** Converts the API's HTML commentary into readable plain text */
function toPlainText(html: string): string {
  const withBreaks = html.replace(/<\/(p|h[1-6]|li|div|blockquote)>/gi, "\n");
  const doc = new DOMParser().parseFromString(withBreaks, "text/html");
  return (doc.body.textContent ?? "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function fetchSurahTafsir(
  surahNumber: number,
  tafsirId: number = DEFAULT_TAFSIR_ID,
  options?: { signal?: AbortSignal }
): Promise<SurahTafsir> {
  const cacheKey = `${tafsirId}:${surahNumber}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const request = (async () => {
    const res = await fetchWithTimeout(
      `${BASE}/tafsirs/${tafsirId}/by_chapter/${surahNumber}?per_page=300`,
      options ?? {},
      20_000
    );
    if (!res.ok) {
      throw new Error(`Tafsir request failed (${res.status})`);
    }

    const json = await res.json();
    const entries: Array<{ verse_key: string; text: string }> =
      json.tafsirs ?? [];

    const result: SurahTafsir = {};
    for (const entry of entries) {
      const ayahNumber = Number(entry.verse_key?.split(":")[1]);
      if (Number.isFinite(ayahNumber) && entry.text) {
        result[ayahNumber] = toPlainText(entry.text);
      }
    }
    return result;
  })().catch((error) => {
    // Allow a retry after a failure
    cache.delete(cacheKey);
    throw error;
  });

  cache.set(cacheKey, request);
  return request;
}
