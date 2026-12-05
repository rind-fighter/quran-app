import { describe, expect, it } from "vitest";
import { dailyHadith } from "./dailyHadith";
import { HADITHS } from "./data/hadiths";

describe("dailyHadith", () => {
  it("keeps one hadith for the whole local day", () => {
    const morning = dailyHadith(new Date(2026, 11, 5, 6, 30));
    const evening = dailyHadith(new Date(2026, 11, 5, 23, 45));
    expect(evening).toBe(morning);
  });

  it("moves to the next hadith on the following day", () => {
    const today = dailyHadith(new Date(2026, 11, 5));
    const tomorrow = dailyHadith(new Date(2026, 11, 6));
    const next = HADITHS[(HADITHS.indexOf(today) + 1) % HADITHS.length];
    expect(tomorrow).toBe(next);
  });

  it("gives every hadith Arabic, Urdu and English text with a source", () => {
    for (const hadith of HADITHS) {
      expect(hadith.arabic.trim().length).toBeGreaterThan(0);
      expect(hadith.urdu.trim().length).toBeGreaterThan(0);
      expect(hadith.english.trim().length).toBeGreaterThan(0);
      expect(hadith.source.trim().length).toBeGreaterThan(0);
    }
  });
});
