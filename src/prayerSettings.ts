import {
  CALCULATION_METHODS,
  LATITUDE_RULES,
  NO_OFFSETS,
  OFFSET_PRAYERS,
  clampOffset,
  type OffsetPrayer,
  type PrayerOffsets,
} from "./prayerApi";

/** Everything that decides the numbers shown, kept in one object */
export interface CalcSettings {
  method: number;
  school: number;
  latitudeRule: number;
  offsets: PrayerOffsets;
}

export const SCHOOL_KEY = "quran_prayer_school";
export const LATITUDE_KEY = "quran_prayer_latitude";
export const OFFSETS_KEY = "quran_prayer_offsets";
export const METHOD_KEY = "quran_prayer_method";

/** The method the user last picked; falls back to the first listed one. */
export function readMethod(): number {
  try {
    const stored = Number(localStorage.getItem(METHOD_KEY));
    return CALCULATION_METHODS.some((option) => option.id === stored)
      ? stored
      : CALCULATION_METHODS[0].id;
  } catch {
    return CALCULATION_METHODS[0].id;
  }
}

export function readSchool(): number {
  try {
    return localStorage.getItem(SCHOOL_KEY) === "1" ? 1 : 0;
  } catch {
    return 0;
  }
}

export function readOffsets(): PrayerOffsets {
  const result = { ...NO_OFFSETS };
  try {
    const raw = localStorage.getItem(OFFSETS_KEY);
    if (!raw) return result;
    const parsed = JSON.parse(raw) as Partial<Record<OffsetPrayer, number>>;
    for (const name of OFFSET_PRAYERS) {
      const value = Number(parsed[name]);
      result[name] = Number.isFinite(value) ? clampOffset(value) : 0;
    }
  } catch {
    return result;
  }
  return result;
}

export function readLatitudeRule(): number {
  try {
    const stored = Number(localStorage.getItem(LATITUDE_KEY));
    return LATITUDE_RULES.some((rule) => rule.id === stored) ? stored : 3;
  } catch {
    return 3;
  }
}
