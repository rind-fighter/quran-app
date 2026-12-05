import { useCallback, useEffect, useState } from "react";
import { readSetting, writeSetting } from "./storage";
import { useStorageEvent } from "./useStorageEvent";

export type Theme = "sand" | "dark" | "ocean" | "clay" | "forest";

/** Palette preview values mirror the matching tokens in index.css. */
export const THEMES: Array<{
  id: Theme;
  bg: string;
  surface: string;
  accent: string;
  text: string;
  dark: boolean;
}> = [
  {
    id: "sand",
    bg: "#f6efe3",
    surface: "#ece2d0",
    accent: "#8a5a2b",
    text: "#2a2118",
    dark: false,
  },
  {
    id: "dark",
    bg: "#0b0b0b",
    surface: "#1a1a1a",
    accent: "#d7b45e",
    text: "#ededed",
    dark: true,
  },
  {
    id: "ocean",
    bg: "#04121a",
    surface: "#0d2a37",
    accent: "#7fd0d9",
    text: "#e6f2f5",
    dark: true,
  },
  {
    id: "clay",
    bg: "#170e0a",
    surface: "#2d1b13",
    accent: "#e0a06b",
    text: "#f4e8df",
    dark: true,
  },
  {
    id: "forest",
    bg: "#08130e",
    surface: "#12261b",
    accent: "#d2b46a",
    text: "#e6efe8",
    dark: true,
  },
];

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((item) => item.id === value);
}

export function isDarkTheme(theme: Theme): boolean {
  return THEMES.find((item) => item.id === theme)?.dark ?? true;
}

const THEME_KEY = "quran_theme";
const SIZE_KEY = "quran_arabic_size";
export const MIN_ARABIC_SIZE = 1.2;
export const MAX_ARABIC_SIZE = 3.4;
const MIN_SIZE = MIN_ARABIC_SIZE;
const MAX_SIZE = MAX_ARABIC_SIZE;
const SIZE_STEP = 0.2;
export const DEFAULT_ARABIC_SIZE = 1.9;

function parseStoredTheme(): Theme {
  const stored = readSetting(THEME_KEY);
  if (isTheme(stored)) return stored;
  // Retired palettes map onto the closest surviving one.
  const retired: Record<string, Theme> = {
    light: "sand",
    sepia: "sand",
    rose: "sand",
    midnight: "ocean",
  };
  if (stored && stored in retired) return retired[stored];
  // The Quran reading experience is designed dark first.
  return "dark";
}

function parseStoredSize(): number {
  const stored = Number(readSetting(SIZE_KEY));
  return Number.isFinite(stored) && stored >= MIN_SIZE && stored <= MAX_SIZE
    ? stored
    : DEFAULT_ARABIC_SIZE;
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(parseStoredTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    // Keep the browser chrome (status bar, tab strip) on the page's own colour.
    const meta = document.querySelector('meta[name="theme-color"]');
    const palette = THEMES.find((item) => item.id === theme);
    if (meta && palette) meta.setAttribute("content", palette.bg);
    writeSetting(THEME_KEY, theme);
  }, [theme]);

  useStorageEvent(THEME_KEY, () => setTheme(parseStoredTheme()));

  const toggleTheme = useCallback(() => {
    setTheme((current) => (isDarkTheme(current) ? "sand" : "dark"));
  }, []);

  return { theme, setTheme, toggleTheme };
}

export type ReadingStyle =
  "classic" | "comfort" | "focus" | "traditional" | "compact" | "spacious";
export const READING_STYLES: Array<{
  id: ReadingStyle;
  label: string;
  hint: string;
  /** Standard reader page width in px, mirrored from index.css for the Display tooltip */
  width: number;
  /** Arabic line height, mirrored from index.css for the Display tooltip */
  leading: number;
}> = [
  {
    id: "classic",
    label: "Classic",
    hint: "Balanced spacing, translation shown",
    width: 1000,
    leading: 2.05,
  },
  {
    id: "comfort",
    label: "Comfort",
    hint: "Roomier lines, serif translation",
    width: 1000,
    leading: 2.35,
  },
  {
    id: "focus",
    label: "Focus",
    hint: "Reduced distraction, translation hidden",
    width: 1000,
    leading: 2.2,
  },
  {
    id: "traditional",
    label: "Traditional",
    hint: "Classic serif fonts, traditional leading",
    width: 1000,
    leading: 2.1,
  },
  {
    id: "compact",
    label: "Compact",
    hint: "Tighter spacing, more ayahs visible",
    width: 1000,
    leading: 1.75,
  },
  {
    id: "spacious",
    label: "Spacious",
    hint: "Wider spacing, relaxed leading",
    width: 1000,
    leading: 2.55,
  },
];

const READING_STYLE_KEY = "quran_reading_style";

export function isReadingStyle(value: unknown): value is ReadingStyle {
  return (
    value === "classic" ||
    value === "comfort" ||
    value === "focus" ||
    value === "traditional" ||
    value === "compact" ||
    value === "spacious"
  );
}

/** Reading presets: line spacing, column width and translation treatment */
export function useReadingStyle() {
  const [style, setStyle] = useState<ReadingStyle>(() => {
    const stored = readSetting(READING_STYLE_KEY);
    return isReadingStyle(stored) ? stored : "classic";
  });

  useEffect(() => {
    // Use setAttribute for broader browser compatibility
    document.documentElement.setAttribute("data-reading-style", style);
    writeSetting(READING_STYLE_KEY, style);
  }, [style]);

  useStorageEvent(READING_STYLE_KEY, (value) => {
    if (isReadingStyle(value)) setStyle(value);
  });

  return { style, setStyle };
}

export type BorderStyle =
  | "classic"
  | "ornate"
  | "double"
  | "minimal"
  | "royal"
  | "inset"
  | "soft"
  | "goldline"
  | "insetline"
  | "halo";

export const BORDER_STYLES: BorderStyle[] = [
  "classic",
  "ornate",
  "double",
  "minimal",
  "royal",
  "inset",
  "soft",
  "goldline",
  "insetline",
  "halo",
];

const BORDER_KEY = "quran_border_style";

export function isBorderStyle(value: unknown): value is BorderStyle {
  return BORDER_STYLES.includes(value as BorderStyle);
}

/** Frame treatment shared by dashboard cards, the surah header and verse cards */
export function useBorderStyle() {
  const [borderStyle, setBorderStyle] = useState<BorderStyle>(() => {
    const stored = readSetting(BORDER_KEY);
    return isBorderStyle(stored) ? stored : "classic";
  });

  useEffect(() => {
    document.documentElement.dataset.border = borderStyle;
    writeSetting(BORDER_KEY, borderStyle);
  }, [borderStyle]);

  useStorageEvent(BORDER_KEY, (value) => {
    if (isBorderStyle(value)) setBorderStyle(value);
  });

  return { borderStyle, setBorderStyle };
}

export type BackgroundStyle =
  | "plain"
  | "paper"
  | "ornament"
  | "glow"
  | "aurora"
  | "starlight"
  | "mesh"
  | "grain"
  | "linen"
  | "mihrab"
  | "ripple";

export const BACKGROUND_STYLES: BackgroundStyle[] = [
  "plain",
  "paper",
  "ornament",
  "glow",
  "aurora",
  "starlight",
  "mesh",
  "grain",
  "linen",
  "mihrab",
  "ripple",
];

const BACKGROUND_KEY = "quran_background";

export function isBackgroundStyle(value: unknown): value is BackgroundStyle {
  return BACKGROUND_STYLES.includes(value as BackgroundStyle);
}

/** Page backdrop shared by the dashboard and the reader. Patterns are drawn
 * from theme tokens in index.css, so they adapt to every palette. */
export function useBackgroundStyle() {
  const [background, setBackground] = useState<BackgroundStyle>(() => {
    const stored = readSetting(BACKGROUND_KEY);
    return isBackgroundStyle(stored) ? stored : "plain";
  });

  useEffect(() => {
    document.documentElement.dataset.background = background;
    writeSetting(BACKGROUND_KEY, background);
  }, [background]);

  useStorageEvent(BACKGROUND_KEY, (value) => {
    if (isBackgroundStyle(value)) setBackground(value);
  });

  return { background, setBackground };
}

const TRANSLATION_KEY = "quran_show_translation";

/** Shows or hides translations independently of the display preset */
export function useTranslationVisible() {
  const [visible, setVisible] = useState<boolean>(
    () => readSetting(TRANSLATION_KEY) !== "off"
  );

  useEffect(() => {
    document.documentElement.dataset.translation = visible ? "on" : "off";
    writeSetting(TRANSLATION_KEY, visible ? "on" : "off");
  }, [visible]);

  useStorageEvent(TRANSLATION_KEY, (value) => setVisible(value !== "off"));

  const toggle = useCallback(() => setVisible((value) => !value), []);

  return { visible, toggle };
}

export type TranslationLanguage = "en" | "ur" | "both";

export function isTranslationLanguage(
  value: unknown
): value is TranslationLanguage {
  return value === "en" || value === "ur" || value === "both";
}

const TRANSLATION_LANGUAGE_KEY = "quran_translation_language";

/** Which translation(s) appear under each ayah */
export function useTranslationLanguage() {
  const [language, setLanguage] = useState<TranslationLanguage>(() => {
    const stored = readSetting(TRANSLATION_LANGUAGE_KEY);
    // Show the Urdu translation alongside English until the reader chooses.
    return isTranslationLanguage(stored) ? stored : "both";
  });

  useEffect(() => {
    writeSetting(TRANSLATION_LANGUAGE_KEY, language);
  }, [language]);

  useStorageEvent(TRANSLATION_LANGUAGE_KEY, (value) => {
    if (isTranslationLanguage(value)) setLanguage(value);
  });

  return { language, setLanguage };
}

export function useArabicFontSize() {
  const [size, setSize] = useState<number>(parseStoredSize);

  useEffect(() => {
    document.documentElement.style.setProperty("--arabic-size", `${size}rem`);
    writeSetting(SIZE_KEY, String(size));
  }, [size]);

  useStorageEvent(SIZE_KEY, () => setSize(parseStoredSize()));

  const increase = useCallback(
    () =>
      setSize((s) => Math.min(MAX_SIZE, Number((s + SIZE_STEP).toFixed(1)))),
    []
  );
  const decrease = useCallback(
    () =>
      setSize((s) => Math.max(MIN_SIZE, Number((s - SIZE_STEP).toFixed(1)))),
    []
  );

  return { size, increase, decrease };
}
