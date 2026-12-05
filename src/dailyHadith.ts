import { HADITHS, type Hadith } from "./data/hadiths";

/** The hadith for a local calendar day; the list cycles every two weeks. */
export function dailyHadith(now: Date = new Date()): Hadith {
  const midnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const day = Math.floor(midnight / 86400000);
  return HADITHS[((day % HADITHS.length) + HADITHS.length) % HADITHS.length];
}
