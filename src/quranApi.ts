import { fetchWithTimeout } from "./http";

const BASE = "https://api.alquran.cloud/v1";
export const QURAN_CACHE = "quran-data-v1";
/**
 * Arabic text comes from Quran.com's Uthmani mushaf, which keeps every ayah in
 * its printed order (the AlQuran Cloud `quran-uthmani` edition wrongly prefixes
 * the basmala to ayah 1 of every surah). Translations, juz data and audio stay
 * on AlQuran Cloud.
 */
const QURAN_COM = "https://api.quran.com/api/v4";
const AUDIO_CDN = "https://cdn.islamic.network/quran/audio";

/** Basmala as printed above the first ayah (not part of the ayah itself) */
export const BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";

/** Al-Fatiha counts the basmala as ayah 1; At-Tawbah has none at all. */
export function hasSeparateBasmala(surahNumber: number): boolean {
  return surahNumber !== 1 && surahNumber !== 9;
}

/** Removes the basmala when an edition merges it into a surah's first ayah. */
export function stripBasmala(surahNumber: number, text: string): string {
  const trimmed = text.trim();
  if (!hasSeparateBasmala(surahNumber)) return trimmed;
  return trimmed.startsWith(BASMALA)
    ? trimmed.slice(BASMALA.length).trim()
    : trimmed;
}

export interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
}

export type SajdaType = "recommended" | "obligatory";

export interface Ayah {
  /** Ayah number within the surah */
  numberInSurah: number;
  /** Global ayah number 1..6236, used for audio URLs */
  globalNumber: number;
  arabic: string;
  translation: string;
  /** Urdu translation (Jalandhry); older offline caches may not have it */
  translationUrdu?: string;
  /** Juz this verse belongs to, for the reading meta line */
  juz?: number;
  /** Printed mushaf page number */
  page?: number;
  /** Hizb quarter 1..240; four quarters make one hizb */
  hizbQuarter?: number;
  /** Section (ruku) number within the Quran, 1..558 */
  ruku?: number;
  /** Prostration marker; absent when the verse is not a sajda */
  sajda?: SajdaType;
}

export interface SajdaVerse {
  surah: number;
  numberInSurah: number;
  type: SajdaType;
}

/** Translation editions fetched together for each surah */
const TRANSLATION_EDITIONS = "en.sahih,ur.jalandhry";

/**
 * The exact requests the reader makes for one surah. Exported so the offline
 * prefetch fills the very cache keys the reader will later look up; if this
 * ever drifts, downloads would be silent no-ops.
 */
export function surahSourceUrls(surahNumber: number) {
  return {
    arabic: `${QURAN_COM}/quran/verses/uthmani?chapter_number=${surahNumber}`,
    translations: `${BASE}/surah/${surahNumber}/editions/${TRANSLATION_EDITIONS}`,
  };
}

export function surahListUrl() {
  return `${BASE}/surah`;
}

export interface SearchHit {
  surah: number;
  surahName: string;
  numberInSurah: number;
  globalNumber: number;
  arabic: string;
  translation: string;
  translationUrdu?: string;
}

export interface JuzStart {
  juz: number;
  surah: number;
  numberInSurah: number;
}

export interface Reciter {
  name: string;
  slug: string;
  /**
   * The CDN hosts each reciter at one bitrate only: 128 kbps for most, but a
   * number of reciters exist at 64 kbps and return 403 at any other rate.
   */
  bitrate: 64 | 128;
}

/**
 * Every entry uses a reciter identifier published by the AlQuran Cloud audio
 * edition list and a bitrate the CDN actually serves; the previous list mixed
 * in identifiers the CDN does not know (so those reciters were silent).
 */
export const RECITERS: Reciter[] = [
  { name: "Mishary Alafasy", slug: "ar.alafasy", bitrate: 128 },
  {
    name: "Abdul Basit (Murattal)",
    slug: "ar.abdulbasitmurattal",
    bitrate: 64,
  },
  { name: "Mahmoud Khalil Al-Husary", slug: "ar.husary", bitrate: 128 },
  { name: "Muhammad Al-Minshawi", slug: "ar.minshawi", bitrate: 128 },
  { name: "Abdurrahman As-Sudais", slug: "ar.abdurrahmaansudais", bitrate: 64 },
  { name: "Abu Bakr Ash-Shaatree", slug: "ar.shaatree", bitrate: 128 },
  { name: "Maher Al Muaiqly", slug: "ar.mahermuaiqly", bitrate: 128 },
  { name: "Ali Al-Hudhaify", slug: "ar.hudhaify", bitrate: 128 },
  { name: "Husary (Mujawwad)", slug: "ar.husarymujawwad", bitrate: 128 },
  { name: "Muhammad Ayyoub", slug: "ar.muhammadayyoub", bitrate: 128 },
  { name: "Ahmed Al-Ajmi", slug: "ar.ahmedajamy", bitrate: 128 },
  { name: "Saood Ash-Shuraym", slug: "ar.saoodshuraym", bitrate: 64 },
];

export function getAyahAudioUrl(
  globalNumber: number,
  reciter: Pick<Reciter, "slug" | "bitrate">
) {
  return `${AUDIO_CDN}/${reciter.bitrate}/${reciter.slug}/${globalNumber}.mp3`;
}

async function getCachedResponse(url: string): Promise<Response | undefined> {
  if (typeof caches === "undefined") return undefined;
  try {
    const cache = await caches.open(QURAN_CACHE);
    return (await cache.match(url)) ?? undefined;
  } catch {
    return undefined;
  }
}

async function fetchQuranResponse(url: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetchWithTimeout(url);
  } catch (networkError) {
    const cached = await getCachedResponse(url);
    if (cached) return cached;
    throw networkError;
  }

  if (!response.ok) {
    const cached = await getCachedResponse(url);
    if (cached) return cached;
    throw new Error(`Request failed (${response.status}): ${url}`);
  }

  // While the service worker controls the page it already stores this exact
  // request in the same cache; writing it here again would duplicate every
  // response. The page-side copy remains as a fallback where no worker runs.
  const workerControlsPage =
    typeof navigator !== "undefined" &&
    Boolean(navigator.serviceWorker?.controller);
  if (!workerControlsPage && typeof caches !== "undefined") {
    try {
      const cache = await caches.open(QURAN_CACHE);
      await cache.put(url, response.clone());
    } catch {
      // Cache storage is optional; the response remains usable online.
    }
  }
  return response;
}

async function getJson(url: string) {
  const res = await fetchQuranResponse(url);
  const json = await res.json();
  if (json.code !== 200) {
    throw new Error(json.status || `Unexpected response from ${url}`);
  }
  return json.data;
}

interface QuranComVerse {
  /** Global ayah number 1..6236, matching the audio CDN numbering */
  id: number;
  /** "surah:ayah", e.g. "2:255" */
  verse_key: string;
  text_uthmani: string;
}

/** Loads Uthmani verses from Quran.com; omit `surahNumber` for the whole Quran. */
async function fetchQuranComVerses(
  surahNumber?: number
): Promise<QuranComVerse[]> {
  const url = surahNumber
    ? surahSourceUrls(surahNumber).arabic
    : `${QURAN_COM}/quran/verses/uthmani`;
  const res = await fetchQuranResponse(url);
  const json = await res.json();
  const verses = json?.verses;
  if (!Array.isArray(verses) || verses.length === 0) {
    throw new Error(`Unexpected response from ${url}`);
  }
  return verses as QuranComVerse[];
}

/** AlQuran Cloud copy of the mushaf, cleaned of its merged basmala. */
async function fetchFallbackVerses(
  surahNumber?: number
): Promise<QuranComVerse[]> {
  if (surahNumber) {
    const edition = await getJson(
      `${BASE}/surah/${surahNumber}/editions/quran-uthmani`
    );
    return (edition[0].ayahs as FallbackAyah[]).map((ayah) => ({
      id: ayah.number,
      verse_key: `${surahNumber}:${ayah.numberInSurah}`,
      text_uthmani: stripBasmala(surahNumber, ayah.text),
    }));
  }

  const quran = (await getJson(
    `${BASE}/quran/quran-uthmani`
  )) as FullQuranEdition;
  return quran.surahs.flatMap((surah) =>
    surah.ayahs.map((ayah) => ({
      id: ayah.number,
      verse_key: `${surah.number}:${ayah.numberInSurah}`,
      text_uthmani: stripBasmala(surah.number, ayah.text),
    }))
  );
}

/** Quran.com first, with the AlQuran Cloud mushaf as a fallback. */
async function fetchUthmaniVerses(
  surahNumber?: number
): Promise<QuranComVerse[]> {
  try {
    return await fetchQuranComVerses(surahNumber);
  } catch {
    return fetchFallbackVerses(surahNumber);
  }
}

function parseVerseKey(
  verseKey: string
): { surah: number; ayah: number } | null {
  const [surah, ayah] = verseKey.split(":").map(Number);
  if (!Number.isFinite(surah) || !Number.isFinite(ayah)) return null;
  return { surah, ayah };
}

export async function fetchSurahList(): Promise<SurahMeta[]> {
  const data = await getJson(surahListUrl());
  return (data as SurahMeta[])
    .map((s) => ({
      number: s.number,
      name: s.name,
      englishName: s.englishName,
      englishNameTranslation: s.englishNameTranslation,
      numberOfAyahs: s.numberOfAyahs,
      revelationType: s.revelationType,
    }))
    .sort((a, b) => a.number - b.number);
}

/**
 * The 30 juz boundaries come from the API's own meta endpoint, so the starts
 * are the published Mushaf references rather than a hand-typed table.
 */
export async function fetchJuzStarts(): Promise<JuzStart[]> {
  const data = await getJson(`${BASE}/meta`);
  const references = (
    data as { juzs?: { references?: Array<{ surah: number; ayah: number }> } }
  ).juzs?.references;

  if (!Array.isArray(references) || references.length === 0) {
    throw new Error("Unexpected juz metadata");
  }

  return references.map((reference, index) => ({
    juz: index + 1,
    surah: reference.surah,
    numberInSurah: reference.ayah,
  }));
}

interface FallbackAyah {
  number: number;
  numberInSurah: number;
  text: string;
}

type EditionSajda = boolean | { recommended?: boolean; obligatory?: boolean };

type EditionAyah = {
  numberInSurah: number;
  text: string;
  juz?: number;
  page?: number;
  hizbQuarter?: number;
  ruku?: number;
  sajda?: EditionSajda;
};

function indexEdition(edition: { ayahs?: EditionAyah[] } | undefined) {
  return new Map<number, EditionAyah>(
    (edition?.ayahs ?? []).map((ayah) => [ayah.numberInSurah, ayah])
  );
}

function readSajda(value: EditionSajda | undefined): SajdaType | undefined {
  if (!value || typeof value !== "object") return undefined;
  if (value.obligatory) return "obligatory";
  if (value.recommended) return "recommended";
  return undefined;
}

/**
 * The 15 prostration verses, used by the library's sajda filter.
 * Sourced from the same AlQuran Cloud metadata as the reader.
 */
export async function fetchSajdaVerses(): Promise<SajdaVerse[]> {
  const data = (await getJson(`${BASE}/sajda`)) as {
    ayahs?: Array<{
      numberInSurah: number;
      surah?: { number: number };
      sajda?: EditionSajda;
    }>;
  };
  if (!Array.isArray(data.ayahs)) {
    throw new Error("Unexpected sajda response");
  }

  return data.ayahs
    .map((ayah): SajdaVerse | null => {
      const type = readSajda(ayah.sajda);
      if (!type || !ayah.surah) return null;
      return {
        surah: ayah.surah.number,
        numberInSurah: ayah.numberInSurah,
        type,
      };
    })
    .filter((verse): verse is SajdaVerse => verse !== null)
    .sort((a, b) => a.surah - b.surah || a.numberInSurah - b.numberInSurah);
}

export interface SingleAyah {
  globalNumber: number;
  arabic: string;
  translation: string;
  translationUrdu: string;
}

/**
 * One verse, for surfaces that do not need a whole surah (the daily verse).
 * Uses the same editions and cache as the reader, so it stays available offline
 * once that reference has been read.
 */
export async function fetchSingleAyah(
  surah: number,
  ayah: number
): Promise<SingleAyah> {
  const data = (await getJson(
    `${BASE}/ayah/${surah}:${ayah}/editions/quran-uthmani,en.sahih,ur.jalandhry`
  )) as Array<{ number: number; text?: string }>;

  const arabic = data?.[0];
  const english = data?.[1];
  const urdu = data?.[2];
  if (!arabic?.text || !english?.text) {
    throw new Error("Unexpected ayah response");
  }

  return {
    globalNumber: arabic.number,
    arabic: stripBasmala(surah, arabic.text),
    translation: english.text,
    translationUrdu: urdu?.text ?? "",
  };
}

export async function fetchSurahAyahs(surahNumber: number): Promise<Ayah[]> {
  const [verses, editions] = await Promise.all([
    fetchUthmaniVerses(surahNumber),
    getJson(surahSourceUrls(surahNumber).translations) as Promise<
      Array<{ ayahs?: EditionAyah[] }>
    >,
  ]);

  const english = indexEdition(editions[0]);
  const urdu = indexEdition(editions[1]);

  return verses
    .map((verse): Ayah | null => {
      const parsed = parseVerseKey(verse.verse_key);
      if (!parsed || parsed.surah !== surahNumber) return null;
      const englishAyah = english.get(parsed.ayah);
      return {
        numberInSurah: parsed.ayah,
        globalNumber: verse.id,
        arabic: verse.text_uthmani.replace(/^\uFEFF/, "").trim(),
        translation: englishAyah?.text ?? "",
        translationUrdu: urdu.get(parsed.ayah)?.text ?? "",
        juz: englishAyah?.juz,
        page: englishAyah?.page,
        hizbQuarter: englishAyah?.hizbQuarter,
        ruku: englishAyah?.ruku,
        sajda: readSajda(englishAyah?.sajda),
      };
    })
    .filter((ayah): ayah is Ayah => ayah !== null)
    .sort((a, b) => a.numberInSurah - b.numberInSurah);
}

interface FullQuranEdition {
  surahs: Array<{
    number: number;
    englishName: string;
    ayahs: Array<{
      number: number;
      numberInSurah: number;
      text: string;
    }>;
  }>;
}

/**
 * Loads the entire Quran (Arabic + English) once, then caches it in memory.
 * Used by the global verse search.
 */
let fullQuranPromise: Promise<SearchHit[]> | null = null;

export function loadFullQuran(): Promise<SearchHit[]> {
  if (!fullQuranPromise) {
    fullQuranPromise = Promise.all([
      fetchUthmaniVerses(),
      getJson(`${BASE}/quran/en.sahih`),
      getJson(`${BASE}/quran/ur.jalandhry`),
    ])
      .then(([verses, englishData, urduData]) => {
        const english = englishData as FullQuranEdition;
        const urdu = urduData as FullQuranEdition;
        const surahNames = new Map(
          english.surahs.map((surah) => [surah.number, surah.englishName])
        );
        const translations = new Map<number, string>();
        english.surahs.forEach((surah) =>
          surah.ayahs.forEach((ayah) =>
            translations.set(ayah.number, ayah.text)
          )
        );
        const urduTranslations = new Map<number, string>();
        urdu.surahs.forEach((surah) =>
          surah.ayahs.forEach((ayah) =>
            urduTranslations.set(ayah.number, ayah.text)
          )
        );

        const hits: SearchHit[] = [];
        verses.forEach((verse) => {
          const parsed = parseVerseKey(verse.verse_key);
          if (!parsed) return;
          hits.push({
            surah: parsed.surah,
            surahName: surahNames.get(parsed.surah) ?? `Surah ${parsed.surah}`,
            numberInSurah: parsed.ayah,
            globalNumber: verse.id,
            arabic: verse.text_uthmani.replace(/^\uFEFF/, "").trim(),
            translation: translations.get(verse.id) ?? "",
            translationUrdu: urduTranslations.get(verse.id) ?? "",
          });
        });

        return hits.sort((a, b) => a.globalNumber - b.globalNumber);
      })
      .catch((error) => {
        // Allow a retry after a failed load
        fullQuranPromise = null;
        throw error;
      });
  }
  return fullQuranPromise;
}
