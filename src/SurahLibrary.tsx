import { useState } from "react";
import { SURAH_NAMES_UR } from "./data/surahNames.ur";
import { formatDigits } from "./formatDigits";
import { useLocale, type MessageKey } from "./i18n";
import {
  fetchSajdaVerses,
  type JuzStart,
  type SajdaVerse,
  type SurahMeta,
} from "./quranApi";

interface Props {
  surahs: SurahMeta[];
  surahsError: MessageKey | null;
  juzStarts: JuzStart[];
  juzLoading: boolean;
  juzFailed: boolean;
  onLoadJuz: () => void;
  onOpenSurah: (
    surahNumber: number,
    surahName: string,
    targetAyah?: number
  ) => void;
}

/** Surah and juz browser beneath the dashboard. */
export default function SurahLibrary({
  surahs,
  surahsError,
  juzStarts,
  juzLoading,
  juzFailed,
  onLoadJuz,
  onOpenSurah,
}: Props) {
  const { t, locale } = useLocale();
  const [tab, setTab] = useState<"surah" | "juz">("surah");
  const [filter, setFilter] = useState("");
  const [sajdaOnly, setSajdaOnly] = useState(false);
  const [sajdaVerses, setSajdaVerses] = useState<SajdaVerse[]>([]);
  const [sajdaLoading, setSajdaLoading] = useState(false);
  const [sajdaError, setSajdaError] = useState(false);

  const sajdaFirstAyah = new Map<number, number>();
  sajdaVerses.forEach((verse) => {
    if (!sajdaFirstAyah.has(verse.surah)) {
      sajdaFirstAyah.set(verse.surah, verse.numberInSurah);
    }
  });

  function toggleSajdaOnly() {
    const next = !sajdaOnly;
    setSajdaOnly(next);
    if (!next || sajdaVerses.length > 0 || sajdaLoading) return;

    setSajdaLoading(true);
    setSajdaError(false);
    fetchSajdaVerses()
      .then(setSajdaVerses)
      .catch(() => setSajdaError(true))
      .finally(() => setSajdaLoading(false));
  }

  function openJuzTab() {
    setTab("juz");
    if (juzStarts.length === 0 && !juzLoading && !juzFailed) onLoadJuz();
  }

  const query = filter.trim().toLowerCase();
  const filteredSurahs = surahs
    .filter((surah) => {
      if (!query) return true;
      return (
        surah.englishName.toLowerCase().includes(query) ||
        surah.name.includes(filter.trim()) ||
        (SURAH_NAMES_UR[surah.number]?.includes(filter.trim()) ?? false) ||
        String(surah.number) === query
      );
    })
    .filter((surah) => !sajdaOnly || sajdaFirstAyah.has(surah.number));

  return (
    <section className="library" id="library">
      <header className="library-head">
        <div className="library-heading">
          <p className="dash-eyebrow">{t("dash.library")}</p>
          <h2>{t("home.quran")}</h2>
        </div>
        <div className="library-count">
          <strong>{formatDigits(surahs.length, locale)}</strong>
          <span>{t("dash.surahsLabel")}</span>
        </div>
      </header>

      <div className="library-tabs" role="tablist" aria-label={t("home.quran")}>
        <button
          role="tab"
          aria-selected={tab === "surah"}
          className={tab === "surah" ? "active" : ""}
          onClick={() => setTab("surah")}
        >
          {t("home.surahTab")}
        </button>
        <button
          role="tab"
          aria-selected={tab === "juz"}
          className={tab === "juz" ? "active" : ""}
          onClick={openJuzTab}
        >
          {t("home.juzTab")}
        </button>
      </div>

      {tab === "surah" && (
        <>
          <div className="library-tools">
            <div className="library-search">
              <span className="library-search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                className="surah-filter"
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t("sidebar.filter")}
                aria-label={t("sidebar.filterAria")}
                dir={locale === "en" ? "ltr" : "rtl"}
              />
            </div>
            <button
              type="button"
              className={sajdaOnly ? "filter-chip active" : "filter-chip"}
              onClick={toggleSajdaOnly}
              aria-pressed={sajdaOnly}
            >
              <span aria-hidden="true">۩</span> {t("home.sajdaFilter")}
            </button>
            <span className="library-sort">
              {t("home.sortAscending")} <span aria-hidden="true">↑</span>
            </span>
          </div>

          {surahsError && <p className="error">{t(surahsError)}</p>}
          {sajdaOnly && sajdaLoading && (
            <p className="muted small">{t("sajda.loading")}</p>
          )}
          {sajdaOnly && sajdaError && (
            <p className="error">{t("sajda.error")}</p>
          )}

          {surahs.length > 0 && filteredSurahs.length === 0 && !surahsError && (
            <p className="library-empty">{t("library.noResults")}</p>
          )}

          <div className="surah-grid">
            {filteredSurahs.map((surah) => {
              const displayName =
                locale === "ur"
                  ? (SURAH_NAMES_UR[surah.number] ?? surah.englishName)
                  : locale === "ar"
                    ? surah.name
                    : surah.englishName;
              const displayMeaning =
                locale === "en" ? surah.englishNameTranslation : null;
              const ayahCount =
                surah.numberOfAyahs === 1
                  ? t("surah.ayahOne")
                  : t("surah.ayahs", {
                      count: formatDigits(surah.numberOfAyahs, locale),
                    });
              return (
                <button
                  key={surah.number}
                  className="surah-card"
                  aria-label={`${displayName} — ${ayahCount}`}
                  onClick={() =>
                    onOpenSurah(
                      surah.number,
                      surah.englishName,
                      sajdaOnly ? sajdaFirstAyah.get(surah.number) : undefined
                    )
                  }
                >
                  <span className="surah-card-top">
                    <span className="surah-card-index">
                      {formatDigits(surah.number, locale)}
                    </span>
                    <span className="surah-card-arabic" dir="rtl" lang="ar">
                      {surah.name}
                    </span>
                  </span>
                  <span className="surah-card-body">
                    <span
                      className="surah-card-name"
                      dir={locale === "en" ? undefined : "auto"}
                    >
                      {displayName}
                    </span>
                    {displayMeaning && (
                      <span className="surah-card-sub">{displayMeaning}</span>
                    )}
                  </span>
                  <span className="surah-card-foot">
                    <span className="surah-card-count">{ayahCount}</span>
                    <span className="surah-card-place">
                      {surah.revelationType?.toLowerCase() === "medinan"
                        ? t("place.medina")
                        : t("place.mecca")}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === "juz" && (
        <>
          {juzLoading && <p className="muted">{t("juz.loading")}</p>}

          {juzFailed && !juzLoading && (
            <div className="juz-error">
              <p className="error">{t("juz.error")}</p>
              <button className="pill-btn" onClick={onLoadJuz}>
                {t("prayer.tryAgain")}
              </button>
            </div>
          )}

          <div className="surah-grid juz-grid">
            {juzStarts.map((start) => {
              const meta = surahs.find((surah) => surah.number === start.surah);
              return (
                <button
                  key={start.juz}
                  className="surah-card juz-card"
                  aria-label={t("juz.aria", { number: start.juz })}
                  onClick={() =>
                    onOpenSurah(
                      start.surah,
                      meta?.englishName ??
                        `${t("reader.surahLabel")} ${formatDigits(
                          start.surah,
                          locale
                        )}`,
                      start.numberInSurah
                    )
                  }
                >
                  <span className="surah-card-top">
                    <span className="surah-card-index">
                      {formatDigits(start.juz, locale)}
                    </span>
                    {meta && (
                      <span className="surah-card-arabic" dir="rtl" lang="ar">
                        {meta.name}
                      </span>
                    )}
                  </span>
                  <span className="surah-card-body">
                    <span className="surah-card-name">
                      {t("juz.label", {
                        number: formatDigits(start.juz, locale),
                      })}
                    </span>
                    <span className="surah-card-sub">
                      {t("juz.startRef", {
                        surah: meta?.englishName ?? "",
                        surahNumber: formatDigits(start.surah, locale),
                        ayah: formatDigits(start.numberInSurah, locale),
                      })}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
