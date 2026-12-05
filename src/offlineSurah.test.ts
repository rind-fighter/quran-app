import { beforeEach, describe, expect, it } from "vitest";
import {
  readOfflineSurah,
  readSavedOfflineSurah,
  saveOfflineSurah,
} from "./offlineSurah";
import type { Ayah } from "./quranApi";

const ayahs: Ayah[] = [
  {
    numberInSurah: 1,
    globalNumber: 1,
    arabic: "بِسْمِ ٱللَّهِ",
    translation: "In the name of Allah",
  },
  {
    numberInSurah: 2,
    globalNumber: 2,
    arabic: "ٱلْحَمْدُ لِلَّهِ",
    translation: "All praise is for Allah",
  },
];

describe("offline surah cache", () => {
  beforeEach(() => localStorage.clear());

  it("stores and returns the surah with its translation", () => {
    saveOfflineSurah(1, "Al-Faatiha", ayahs);
    const cached = readOfflineSurah(1);
    expect(cached?.name).toBe("Al-Faatiha");
    expect(cached?.ayahs).toHaveLength(2);
    expect(cached?.ayahs[1].translation).toBe("All praise is for Allah");
  });

  it("only returns a cache for the requested surah", () => {
    saveOfflineSurah(1, "Al-Faatiha", ayahs);
    expect(readOfflineSurah(2)).toBeNull();
  });

  it("replaces the previous surah instead of growing", () => {
    saveOfflineSurah(1, "Al-Faatiha", ayahs);
    saveOfflineSurah(2, "Al-Baqara", [
      {
        numberInSurah: 1,
        globalNumber: 8,
        arabic: "الم",
        translation: "Alif, Lam, Meem",
      },
    ]);
    expect(readOfflineSurah(1)).toBeNull();
    expect(readOfflineSurah(2)?.ayahs).toHaveLength(1);
  });

  it("cleans a merged basmala out of older caches", () => {
    localStorage.setItem(
      "quran_offline_surah",
      JSON.stringify({
        surah: 2,
        name: "Al-Baqara",
        savedAt: 1,
        ayahs: [
          {
            numberInSurah: 1,
            globalNumber: 8,
            arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ الٓمٓ",
            translation: "Alif, Lam, Meem",
          },
        ],
      })
    );
    expect(readOfflineSurah(2)?.ayahs[0].arabic).toBe("الٓمٓ");
  });

  it("only cleans ayah 1 and never edits later verses", () => {
    const merged = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ الٓمٓ";
    localStorage.setItem(
      "quran_offline_surah",
      JSON.stringify({
        surah: 2,
        name: "Al-Baqara",
        savedAt: 1,
        ayahs: [
          {
            numberInSurah: 1,
            globalNumber: 8,
            arabic: merged,
            translation: "x",
          },
          {
            numberInSurah: 2,
            globalNumber: 9,
            arabic: merged,
            translation: "y",
          },
        ],
      })
    );
    const cached = readOfflineSurah(2);
    expect(cached?.ayahs[0].arabic).toBe("الٓمٓ");
    // A later verse that happens to start with the same words is left alone.
    expect(cached?.ayahs[1].arabic).toBe(merged);
  });

  it("ignores corrupt or empty caches", () => {
    localStorage.setItem("quran_offline_surah", "{not json");
    expect(readOfflineSurah(1)).toBeNull();

    localStorage.setItem(
      "quran_offline_surah",
      JSON.stringify({ surah: 1, name: "x", savedAt: 1, ayahs: [] })
    );
    expect(readOfflineSurah(1)).toBeNull();
  });

  it("does not write an empty surah", () => {
    saveOfflineSurah(1, "Al-Faatiha", []);
    expect(localStorage.getItem("quran_offline_surah")).toBeNull();
  });

  it("exposes whichever surah is saved for status displays", () => {
    expect(readSavedOfflineSurah()).toBeNull();
    saveOfflineSurah(2, "Al-Baqara", [
      {
        numberInSurah: 1,
        globalNumber: 8,
        arabic: "الم",
        translation: "Alif, Lam, Meem",
      },
    ]);
    const saved = readSavedOfflineSurah();
    expect(saved?.surah).toBe(2);
    expect(saved?.name).toBe("Al-Baqara");
  });
});
