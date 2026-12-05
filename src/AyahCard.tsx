import { formatDigits, toArabicIndic } from "./formatDigits";
import { useLocale, type MessageKey } from "./i18n";
import type { Ayah } from "./quranApi";
import type { TranslationLanguage } from "./useSettings";

export interface AyahMarker {
  hizbChanged: boolean;
  hizb: number | null;
  rukuChanged: boolean;
  ruku: number;
}

export interface AyahTafsirState {
  /** Commentary is switched on for the reader. */
  visible: boolean;
  /** Commentary for this verse, when loaded. */
  text?: string;
  loading: boolean;
  error: MessageKey | null;
  sourceLabel: string;
  language: "en" | "ar";
  expanded: boolean;
  onToggle: () => void;
}

interface Props {
  ayah: Ayah;
  surahNumber: number;
  /** Hizb/ruku change marker for the Arabic-only layout. */
  marker?: AyahMarker;
  /** True in the Arabic-only layout, where markers are shown. */
  showArabicMarkers: boolean;
  isCurrent: boolean;
  isPlaying: boolean;
  bookmarked: boolean;
  translationLanguage: TranslationLanguage;
  tafsir: AyahTafsirState;
  playAyah: () => void;
  bookmarkAyah: () => void;
  copyAyah: () => void;
  shareAyah: () => void;
}

/** One verse: reference, actions, Arabic text, translations and tafsir. */
export default function AyahCard({
  ayah,
  surahNumber,
  marker,
  showArabicMarkers,
  isCurrent,
  isPlaying,
  bookmarked,
  translationLanguage,
  tafsir,
  playAyah,
  bookmarkAyah,
  copyAyah,
  shareAyah,
}: Props) {
  const { t, locale } = useLocale();

  return (
    <>
      {showArabicMarkers &&
        marker &&
        (marker.hizbChanged || marker.rukuChanged) && (
          <li className="mushaf-marker">
            {marker.hizbChanged && (
              <span>
                {t("mushaf.hizb", { number: toArabicIndic(marker.hizb ?? 0) })}
              </span>
            )}
            {marker.hizbChanged && marker.rukuChanged && (
              <span aria-hidden="true">·</span>
            )}
            {marker.rukuChanged && (
              <span>
                {t("mushaf.ruku", { number: toArabicIndic(marker.ruku) })}
              </span>
            )}
          </li>
        )}
      <li
        id={`ayah-${ayah.numberInSurah}`}
        data-ayah={ayah.numberInSurah}
        className={`ayah${isCurrent ? " playing" : ""}`}
      >
        <div className="ayah-head">
          <span className="ayah-ref">
            {formatDigits(surahNumber, locale)}:
            {formatDigits(ayah.numberInSurah, locale)}
          </span>
          {ayah.juz !== undefined && ayah.page !== undefined && (
            <span className="ayah-meta">
              {t("ayah.juzPage", {
                juz: formatDigits(ayah.juz, locale),
                page: formatDigits(ayah.page, locale),
              })}
            </span>
          )}
          {ayah.sajda && (
            <span
              className={`ayah-sajda ${ayah.sajda}`}
              title={t(
                ayah.sajda === "obligatory"
                  ? "ayah.sajdaObligatory"
                  : "ayah.sajdaRecommended"
              )}
            >
              ۩ {t("ayah.sajda")}
            </span>
          )}
          <button
            className="icon-btn"
            onClick={playAyah}
            aria-label={t("ayah.playAria", { number: ayah.numberInSurah })}
            title={t("ayah.playTitle")}
          >
            {isCurrent && isPlaying ? "❚❚" : "▶"}
          </button>
          <button
            className={`icon-btn star${bookmarked ? " on" : ""}`}
            onClick={bookmarkAyah}
            aria-label={t("ayah.bookmarkAria", { number: ayah.numberInSurah })}
            title={t("ayah.bookmarkTitle")}
          >
            {bookmarked ? "★" : "☆"}
          </button>
          <button
            className="icon-btn"
            onClick={copyAyah}
            aria-label={t("ayah.copyAria", { number: ayah.numberInSurah })}
            title={t("ayah.copyTitle")}
          >
            ⧉
          </button>
          <button
            className="icon-btn"
            onClick={shareAyah}
            aria-label={t("ayah.shareAria", { number: ayah.numberInSurah })}
            title={t("ayah.shareTitle")}
          >
            ↗
          </button>
        </div>

        <p className="arabic" dir="rtl" lang="ar">
          {ayah.arabic}
          <span
            className={`ayah-end${isCurrent && isPlaying ? " playing" : ""}`}
            aria-hidden="true"
          >
            {`۝${toArabicIndic(ayah.numberInSurah)}`}
          </span>{" "}
        </p>
        {translationLanguage !== "ur" && (
          <p className="translation" dir="ltr">
            {ayah.translation}
          </p>
        )}
        {translationLanguage !== "en" && ayah.translationUrdu && (
          <p className="translation urdu" dir="rtl" lang="ur">
            {ayah.translationUrdu}
          </p>
        )}

        {tafsir.visible && (
          <div className="tafsir">
            <div className="tafsir-head">
              <span className="tafsir-label">{t("reader.tafsir")}</span>
              <span className="tafsir-source-name">{tafsir.sourceLabel}</span>
            </div>
            {tafsir.loading && (
              <p className="muted small">{t("tafsir.loading")}</p>
            )}
            {tafsir.error && <p className="error small">{t(tafsir.error)}</p>}
            {tafsir.text && (
              <>
                <p
                  className={
                    tafsir.expanded ? "tafsir-text expanded" : "tafsir-text"
                  }
                  dir={tafsir.language === "ar" ? "rtl" : "ltr"}
                  lang={tafsir.language}
                >
                  {tafsir.text}
                </p>
                <button className="link-btn" onClick={tafsir.onToggle}>
                  {tafsir.expanded
                    ? t("tafsir.showLess")
                    : t("tafsir.readMore")}
                </button>
              </>
            )}
          </div>
        )}
      </li>
    </>
  );
}
