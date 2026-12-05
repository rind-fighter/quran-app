import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BASMALA,
  fetchSurahAyahs,
  fetchSurahList,
  getAyahAudioUrl,
  hasSeparateBasmala,
  QURAN_CACHE,
  RECITERS,
  surahListUrl,
  surahSourceUrls,
  stripBasmala,
} from "./quranApi";

class FakeCache {
  readonly responses = new Map<string, Response>();

  async match(request: RequestInfo | URL) {
    return this.responses.get(String(request));
  }

  async put(request: RequestInfo | URL, response: Response) {
    this.responses.set(String(request), response);
  }
}

function installOfflineCache(entries: Record<string, unknown>) {
  const cache = new FakeCache();
  for (const [url, body] of Object.entries(entries)) {
    cache.responses.set(
      url,
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
  }
  vi.stubGlobal("caches", {
    open: vi.fn(async (name: string) => {
      expect(name).toBe(QURAN_CACHE);
      return cache;
    }),
  } as unknown as CacheStorage);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("basmala handling", () => {
  it("detaches the merged basmala from a surah's first ayah", () => {
    expect(stripBasmala(2, `${BASMALA} الٓمٓ`)).toBe("الٓمٓ");
    expect(stripBasmala(36, ` ${BASMALA} يسٓ `)).toBe("يسٓ");
  });

  it("leaves Al-Fatiha's basmala as ayah 1", () => {
    expect(stripBasmala(1, BASMALA)).toBe(BASMALA);
  });

  it("leaves At-Tawbah untouched", () => {
    expect(stripBasmala(9, "بَرَآءَةٌ مِّنَ ٱللَّهِ")).toBe("بَرَآءَةٌ مِّنَ ٱللَّهِ");
  });

  it("is a no-op for text that never had it", () => {
    expect(stripBasmala(2, "الٓمٓ")).toBe("الٓمٓ");
  });

  it("marks which surahs carry the basmala separately", () => {
    expect(hasSeparateBasmala(1)).toBe(false);
    expect(hasSeparateBasmala(9)).toBe(false);
    expect(hasSeparateBasmala(2)).toBe(true);
  });
});

describe("ayah audio URLs", () => {
  it("uses the reciter's own slug and bitrate", () => {
    expect(getAyahAudioUrl(1, RECITERS[0])).toBe(
      "https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3"
    );

    const basit = RECITERS.find((r) => r.slug === "ar.abdulbasitmurattal");
    expect(basit?.bitrate).toBe(64);
    expect(getAyahAudioUrl(262, basit!)).toBe(
      "https://cdn.islamic.network/quran/audio/64/ar.abdulbasitmurattal/262.mp3"
    );
  });

  describe("offline Quran API", () => {
    it("loads the surah catalogue from cache while offline", async () => {
      const catalogue = [
        {
          number: 1,
          name: "الفاتحة",
          englishName: "Al-Faatiha",
          englishNameTranslation: "The Opening",
          numberOfAyahs: 7,
          revelationType: "Meccan",
        },
      ];
      installOfflineCache({
        [surahListUrl()]: { code: 200, data: catalogue },
      });

      await expect(fetchSurahList()).resolves.toEqual(catalogue);
    });

    it("loads cached Arabic and translations for a surah while offline", async () => {
      const urls = surahSourceUrls(1);
      installOfflineCache({
        [urls.arabic]: {
          verses: [{ id: 1, verse_key: "1:1", text_uthmani: "بِسْمِ اللَّهِ" }],
        },
        [urls.translations]: {
          code: 200,
          data: [
            { ayahs: [{ numberInSurah: 1, text: "In the name of Allah" }] },
            { ayahs: [{ numberInSurah: 1, text: "اللہ کے نام سے" }] },
          ],
        },
      });

      await expect(fetchSurahAyahs(1)).resolves.toMatchObject([
        {
          numberInSurah: 1,
          globalNumber: 1,
          arabic: "بِسْمِ اللَّهِ",
          translation: "In the name of Allah",
          translationUrdu: "اللہ کے نام سے",
        },
      ]);
    });
  });

  it("keeps every offered reciter on a bitrate the CDN serves", () => {
    for (const reciter of RECITERS) {
      expect([64, 128]).toContain(reciter.bitrate);
      expect(reciter.slug).toMatch(/^ar\.[a-z0-9]+$/);
    }
  });
});
