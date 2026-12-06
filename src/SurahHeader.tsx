import { useRef } from "react";
import { assetUrl } from "./assetUrl";
import { SURAH_NAMES_UR } from "./data/surahNames.ur";
import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import { RECITERS, type Reciter, type SurahMeta } from "./quranApi";
import { TAFSIR_SOURCES, tafsirSourceLabel } from "./tafsirApi";
import {
  BACKGROUND_STYLES,
  BORDER_STYLES,
  READING_STYLES,
  THEMES,
  isBackgroundStyle,
  isDarkTheme,
  isReadingStyle,
  type BackgroundStyle,
  type BorderStyle,
  type ReadingStyle,
  type Theme,
  type TranslationLanguage,
} from "./useSettings";

interface Props {
  selected: SurahMeta;
  juzFrom: number | null;
  juzTo: number | null;
  pageFrom?: number;
  pageTo?: number;
  sajdaCount: number;
  offlineCopy: boolean;
  ayahCount: number;
  /** True while this surah is the one being recited. */
  surahPlaying: boolean;
  onPlaySurah: () => void;
  translationVisible: boolean;
  onToggleTranslation: () => void;
  translationLanguage: TranslationLanguage;
  onTranslationLanguageChange: (language: TranslationLanguage) => void;
  showTafsir: boolean;
  onToggleTafsir: () => void;
  tafsirId: number;
  onTafsirChange: (id: number) => void;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  borderStyle: BorderStyle;
  onBorderChange: (border: BorderStyle) => void;
  background: BackgroundStyle;
  onBackgroundChange: (background: BackgroundStyle) => void;
  fontSize: { increase: () => void; decrease: () => void };
  readingStyle: ReadingStyle;
  onReadingStyleChange: (style: ReadingStyle) => void;
  reciter: Reciter;
  onReciterChange: (reciter: Reciter) => void;
}

/**
 * The reader's masthead: surah identity, mushaf metadata and every reading
 * control (translation, tafsir, theme, frame, type size, reciter).
 */
export default function SurahHeader({
  selected,
  juzFrom,
  juzTo,
  pageFrom,
  pageTo,
  sajdaCount,
  offlineCopy,
  ayahCount,
  surahPlaying,
  onPlaySurah,
  translationVisible,
  onToggleTranslation,
  translationLanguage,
  onTranslationLanguageChange,
  showTafsir,
  onToggleTafsir,
  tafsirId,
  onTafsirChange,
  theme,
  onThemeChange,
  borderStyle,
  onBorderChange,
  background,
  onBackgroundChange,
  fontSize,
  readingStyle,
  onReadingStyleChange,
  reciter,
  onReciterChange,
}: Props) {
  const { t, locale } = useLocale();
  const themeMenuRef = useRef<HTMLDetailsElement>(null);
  const activeReadingStyle = READING_STYLES.find(
    (preset) => preset.id === readingStyle
  );

  const displayName =
    locale === "en"
      ? selected.englishName
      : locale === "ur"
        ? (SURAH_NAMES_UR[selected.number] ?? selected.englishName)
        : selected.name;

  const closeThemeMenu = () => {
    if (themeMenuRef.current) themeMenuRef.current.open = false;
  };

  return (
    <div
      className={translationVisible ? "surah-header" : "surah-header mushaf"}
    >
      <div className="surah-head-calligraphy">
        <span className="surah-head-number" aria-hidden="true">
          {formatDigits(selected.number, locale)}
        </span>
        <p className="surah-head-arabic" dir="rtl" lang="ar">
          {selected.name}
        </p>
      </div>

      <div className="surah-head-main">
        <h2 dir={locale === "en" ? "ltr" : "rtl"}>
          {formatDigits(selected.number, locale)}. {t("reader.surahLabel")}{" "}
          {displayName}{" "}
          {locale === "en" && (
            <span className="surah-head-translation">
              {selected.englishNameTranslation}
            </span>
          )}
        </h2>
        <div className="surah-head-meta">
          <span className="surah-chip" dir="auto">
            {t("reader.ayahCount", {
              count: formatDigits(selected.numberOfAyahs, locale),
            })}
          </span>
          <span className="surah-chip" dir="auto">
            {selected.revelationType?.toLowerCase() === "medinan"
              ? t("place.medina")
              : t("place.mecca")}
          </span>
          {juzFrom !== null && (
            <span className="surah-chip surah-head-juz" dir="auto">
              {juzTo !== null && juzTo !== juzFrom
                ? t("juz.range", {
                    from: formatDigits(juzFrom, locale),
                    to: formatDigits(juzTo, locale),
                  })
                : t("juz.label", { number: formatDigits(juzFrom, locale) })}
            </span>
          )}
          {pageFrom !== undefined && pageTo !== undefined && (
            <span className="surah-chip surah-head-juz" dir="auto">
              {pageFrom === pageTo
                ? t("reader.singlePage", {
                    number: formatDigits(pageFrom, locale),
                  })
                : t("reader.pageRange", {
                    from: formatDigits(pageFrom, locale),
                    to: formatDigits(pageTo, locale),
                  })}
            </span>
          )}
          {sajdaCount > 0 && (
            <span className="surah-chip surah-head-juz" dir="auto">
              {t("reader.sajda", {
                count: formatDigits(sajdaCount, locale),
              })}
            </span>
          )}
        </div>
        {offlineCopy && (
          <p className="offline-note">⤓ {t("reader.offlineCopy")}</p>
        )}
      </div>

      <div className="surah-head-actions">
        <button
          className="pill-btn"
          onClick={onPlaySurah}
          disabled={ayahCount === 0}
        >
          ▶ {surahPlaying ? t("reader.pauseSurah") : t("reader.listen")}
        </button>
        <button
          className={showTafsir ? "pill-btn active" : "pill-btn"}
          onClick={onToggleTafsir}
          title={t("reader.tafsirTitle")}
        >
          ⓘ {t("reader.info")}
        </button>
        <div
          className="segmented"
          role="group"
          aria-label={t("reader.translationTitle")}
        >
          <button
            className={translationVisible ? "" : "active"}
            aria-pressed={!translationVisible}
            onClick={() => {
              if (translationVisible) onToggleTranslation();
            }}
          >
            {t("reader.arabic")}
          </button>
          <button
            className={translationVisible ? "active" : ""}
            aria-pressed={translationVisible}
            onClick={() => {
              if (!translationVisible) onToggleTranslation();
            }}
          >
            {t("reader.translation")}
          </button>
        </div>
        {translationVisible && (
          <label className="translation-lang">
            <span className="sr-only">{t("reader.translationLanguage")}</span>
            <select
              value={translationLanguage}
              onChange={(e) => {
                const next = e.target.value;
                if (next === "en" || next === "ur" || next === "both") {
                  onTranslationLanguageChange(next);
                }
              }}
              aria-label={t("reader.translationLanguage")}
              title={t("reader.translationLanguage")}
            >
              <option value="en">{t("translation.english")}</option>
              <option value="ur">{t("translation.urdu")}</option>
              <option value="both">{t("translation.both")}</option>
            </select>
          </label>
        )}
        <details className="reader-theme" ref={themeMenuRef}>
          <summary>
            <img
              className="reader-theme-icon"
              src={assetUrl("images/card-look.jpg")}
              alt=""
              aria-hidden="true"
            />
            {t("theme.title")}
          </summary>
          <div className="reader-theme-menu">
            <div
              className="theme-mode"
              role="group"
              aria-label={t("theme.mode")}
            >
              <button
                type="button"
                className={isDarkTheme(theme) ? "active" : ""}
                onClick={() => onThemeChange("dark")}
                aria-pressed={isDarkTheme(theme)}
              >
                <span aria-hidden="true">☾</span> {t("theme.darkMode")}
              </button>
              <button
                type="button"
                className={!isDarkTheme(theme) ? "active" : ""}
                onClick={() => onThemeChange("sand")}
                aria-pressed={!isDarkTheme(theme)}
              >
                <span aria-hidden="true">☀</span> {t("theme.lightMode")}
              </button>
            </div>
            <p className="reader-menu-label">{t("theme.title")}</p>
            <div
              className="theme-grid reader-theme-grid"
              role="group"
              aria-label={t("theme.title")}
            >
              {THEMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={
                    item.id === theme ? "theme-option active" : "theme-option"
                  }
                  onClick={() => {
                    onThemeChange(item.id);
                    closeThemeMenu();
                  }}
                  aria-pressed={item.id === theme}
                >
                  <span
                    className="theme-swatch"
                    style={{ background: item.bg, borderColor: item.accent }}
                    aria-hidden="true"
                  >
                    <span
                      style={{ background: item.accent }}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="theme-name">
                    {t(`theme.name.${item.id}`)}
                  </span>
                </button>
              ))}
            </div>
            <div className="reader-frame">
              <span className="reader-frame-label">{t("border.title")}</span>
              <div
                className="reader-frame-options"
                role="group"
                aria-label={t("border.aria")}
              >
                {BORDER_STYLES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={id === borderStyle ? "active" : ""}
                    onClick={() => {
                      onBorderChange(id);
                      closeThemeMenu();
                    }}
                    aria-pressed={id === borderStyle}
                  >
                    <span
                      className={`frame-sample frame-${id}`}
                      aria-hidden="true"
                    >
                      <span className="frame-sample-line" />
                      <span className="frame-sample-dot" />
                    </span>
                    <span className="look-option-name">
                      {t(`border.${id}`)}
                    </span>
                    {id === borderStyle && (
                      <span className="look-check" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </details>
      </div>

      <details className="reader-settings">
        <summary>
          <span aria-hidden="true">⚙</span> {t("reader.settings")}
        </summary>
        <div className="reader-controls">
          {showTafsir && (
            <label className="tafsir-source">
              <span>{t("reader.commentary")}</span>
              <select
                value={tafsirId}
                onChange={(e) => onTafsirChange(Number(e.target.value))}
              >
                {TAFSIR_SOURCES.map((source) => (
                  <option key={source.id} value={source.id}>
                    {tafsirSourceLabel(source, t)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="reader-field">
            <span className="reader-field-label">{t("reader.arabicSize")}</span>
            <div
              className="font-controls"
              role="group"
              aria-label={t("reader.arabicSize")}
            >
              <button
                onClick={fontSize.decrease}
                aria-label={t("reader.arabicSmaller")}
                title={t("reader.arabicSmaller")}
              >
                A−
              </button>
              <button
                onClick={fontSize.increase}
                aria-label={t("reader.arabicLarger")}
                title={t("reader.arabicLarger")}
              >
                A+
              </button>
            </div>
          </div>

          <label className="reading-style">
            <span>{t("reader.display")}</span>
            <select
              value={readingStyle}
              onChange={(e) => {
                const next = e.target.value;
                if (isReadingStyle(next)) onReadingStyleChange(next);
              }}
              title={
                activeReadingStyle
                  ? `${activeReadingStyle.hint} · ${activeReadingStyle.width}px column · ${activeReadingStyle.leading} leading`
                  : undefined
              }
              aria-label={t("reader.displayAria")}
            >
              {READING_STYLES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="reading-style">
            <span>{t("background.title")}</span>
            <select
              value={background}
              onChange={(e) => {
                const next = e.target.value;
                if (isBackgroundStyle(next)) onBackgroundChange(next);
              }}
              title={t("background.hint")}
              aria-label={t("background.aria")}
            >
              {BACKGROUND_STYLES.map((id) => (
                <option key={id} value={id}>
                  {t(`background.${id}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="reciter">
            <span>{t("reader.reciter")}</span>
            <select
              value={reciter.slug}
              onChange={(e) => {
                const next =
                  RECITERS.find((r) => r.slug === e.target.value) ??
                  RECITERS[0];
                onReciterChange(next);
              }}
            >
              {RECITERS.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>
    </div>
  );
}
