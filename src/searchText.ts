/** Arabic tashkeel and Quranic annotation marks. */
const HARAKAT =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g;

/**
 * Loose matching for both scripts: Arabic diacritics, alef/ya/ta-marbuta
 * variants and Latin apostrophes are folded before comparing. Without this a
 * typed `الله` never matches the fully vowelled Uthmani text (`ٱللَّهِ`).
 */
export function normalizeSearchText(value: string): string {
  return (
    value
      .toLowerCase()
      // Fold transliteration marks (Al-ḥamdu, li-llāhi) to plain Latin so a
      // keyboard without diacritics still matches the dataset.
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(HARAKAT, "")
      // Tatweel is a stretched connector, not a letter.
      .replace(/\u0640/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      // Hyphens split transliterations (al-ḥamdu, li-llāhi) but not a search box.
      .replace(/[’'`´‘ʻʾʿʼ-]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}
