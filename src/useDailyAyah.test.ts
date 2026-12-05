import { describe, expect, it } from "vitest";
import { DAILY_VERSES, dailyVerseReference } from "./useDailyAyah";

/** The reference for `offset` days after 5 Jan 2026, local time. */
function verseAt(offset: number) {
  return dailyVerseReference(new Date(2026, 0, 5 + offset));
}

function indexOf(reference: { surah: number; ayah: number }) {
  return DAILY_VERSES.findIndex(
    (verse) => verse.surah === reference.surah && verse.ayah === reference.ayah
  );
}

describe("dailyVerseReference", () => {
  it("keeps one verse for the whole local day", () => {
    const morning = dailyVerseReference(new Date(2026, 0, 5, 0, 1));
    const evening = dailyVerseReference(new Date(2026, 0, 5, 23, 59));
    expect(evening).toEqual(morning);
  });

  it("advances by exactly one verse per day", () => {
    for (let offset = 0; offset < DAILY_VERSES.length * 2; offset += 1) {
      const next = indexOf(verseAt(offset + 1));
      expect(next).toBe((indexOf(verseAt(offset)) + 1) % DAILY_VERSES.length);
    }
  });

  it("cycles back to the first verse after the full list", () => {
    expect(verseAt(DAILY_VERSES.length)).toEqual(verseAt(0));
    expect(verseAt(DAILY_VERSES.length * 3)).toEqual(verseAt(0));
  });

  it("visits every curated verse exactly once per cycle", () => {
    const seen = new Set<string>();
    for (let offset = 0; offset < DAILY_VERSES.length; offset += 1) {
      seen.add(JSON.stringify(verseAt(offset)));
    }
    expect(seen.size).toBe(DAILY_VERSES.length);
  });

  it("stays inside the list for dates before the epoch", () => {
    const past = dailyVerseReference(new Date(1969, 11, 31));
    expect(indexOf(past)).toBeGreaterThanOrEqual(0);
    expect(indexOf(past)).toBeLessThan(DAILY_VERSES.length);
  });
});
