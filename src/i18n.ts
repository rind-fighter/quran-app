import { useSyncExternalStore } from "react";
import { ar } from "./locales/ar";
import { en, type MessageKey } from "./locales/en";
import { ur } from "./locales/ur";

export type { MessageKey };

/**
 * UI language for the app chrome only. Quran text, translations, tafsir and the
 * dua dataset are always shown in their own language, never re-translated here.
 */
export type Locale = "en" | "ar" | "ur";

export const LOCALE_KEY = "quran_locale";

type Vars = Record<string, string | number>;

const PRAYER_NAME_KEYS = {
  Fajr: "prayer.fajr",
  Dhuhr: "prayer.dhuhr",
  Asr: "prayer.asr",
  Maghrib: "prayer.maghrib",
  Isha: "prayer.isha",
} as const satisfies Record<string, MessageKey>;

/** API prayer names ("Fajr", ...) to a localized label, or back to the name. */
export function prayerLabel(
  name: string,
  t: (key: MessageKey) => string
): string {
  const key = PRAYER_NAME_KEYS[name as keyof typeof PRAYER_NAME_KEYS];
  return key ? t(key) : name;
}

/** Every interface key, for parity checks between locales. */
export const MESSAGE_KEYS = Object.keys(en) as MessageKey[];
/** Arabic and Urdu keys, for parity checks against the English source. */
export const MESSAGE_KEYS_AR = Object.keys(ar) as MessageKey[];
export const MESSAGE_KEYS_UR = Object.keys(ur) as MessageKey[];

const dictionaries: Record<Locale, Record<MessageKey, string>> = {
  en,
  ar,
  ur,
};

export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: Vars
): string {
  let text = dictionaries[locale]?.[key] ?? en[key] ?? key;
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in vars ? String(vars[name]) : match
    );
  }
  return text;
}

export function localeDirection(locale: Locale): "ltr" | "rtl" {
  return locale === "en" ? "ltr" : "rtl";
}

function readLocale(): Locale {
  try {
    const stored = localStorage.getItem(LOCALE_KEY);
    return stored === "ar" || stored === "ur" ? stored : "en";
  } catch {
    return "en";
  }
}

let current: Locale = readLocale();
const listeners = new Set<() => void>();

/** Current UI locale for code that runs outside React (push, prefetch). */
export function getLocale(): Locale {
  return current;
}

/**
 * Mirrors the choice onto <html>. The page always flows right-to-left because
 * it is a mushaf reader; the locale only changes the interface language.
 */
export function applyLocale(locale: Locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.documentElement.dir = "rtl";
}

applyLocale(current);

export function setLocale(locale: Locale) {
  current = locale;
  try {
    localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // Ignore storage failures.
  }
  applyLocale(locale);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLocale() {
  const locale = useSyncExternalStore(
    subscribe,
    () => current,
    () => current
  );

  return {
    locale,
    dir: localeDirection(locale),
    setLocale,
    t: (key: MessageKey, vars?: Vars) => translate(locale, key, vars),
  };
}
