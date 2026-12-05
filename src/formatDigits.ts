const ARABIC_INDIC = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const URDU_INDIC = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

function convert(value: number | string, digits: string[]): string {
  return String(value).replace(/[0-9]/g, (digit) => digits[Number(digit)]);
}

export function toArabicIndic(value: number | string): string {
  return convert(value, ARABIC_INDIC);
}

export function toUrduIndic(value: number | string): string {
  return convert(value, URDU_INDIC);
}

/**
 * Localizes Western digits for the right-to-left UI. Quran references keep
 * their numeric meaning, but Arabic and Urdu readers expect their own digits.
 */
export function formatDigits(value: number | string, locale: string): string {
  if (locale === "ar") return toArabicIndic(value);
  if (locale === "ur") return toUrduIndic(value);
  return String(value);
}
