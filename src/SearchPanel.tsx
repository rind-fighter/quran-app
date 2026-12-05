import type { FormEvent } from "react";
import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import type { VerseSearch } from "./useVerseSearch";

interface Props {
  state: VerseSearch;
  onOpen: (surah: number, surahName: string, ayah: number) => void;
  onClose: () => void;
}

/** Whole-Quran search panel; results open at the matched ayah. */
export default function SearchPanel({ state, onOpen, onClose }: Props) {
  const { t, locale } = useLocale();

  function submit(event: FormEvent) {
    event.preventDefault();
    void state.search(state.query);
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{t("search.title")}</h2>
        <button
          onClick={() => {
            state.clear();
            onClose();
          }}
        >
          {t("panel.close")}
        </button>
      </div>

      <form className="hero-search panel-search" onSubmit={submit}>
        <span className="hero-search-icon" aria-hidden="true">
          ⌕
        </span>
        <input
          type="search"
          value={state.query}
          onChange={(event) => state.setQuery(event.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.aria")}
        />
        <button type="submit" className="pill-btn">
          {t("search.submit")}
        </button>
      </form>

      {state.loading && <p className="muted">{t("search.loading")}</p>}
      {state.error && <p className="error">{t(state.error)}</p>}

      {!state.loading && !state.error && (
        <>
          <p className="muted">
            {state.hasSearched
              ? state.results.length === 1
                ? t("search.resultOne")
                : state.truncated
                  ? t("search.resultsMore", { count: state.results.length })
                  : t("search.results", { count: state.results.length })
              : t("search.idle")}
          </p>
          <ul className="search-results">
            {state.results.map((hit) => (
              <li key={hit.globalNumber}>
                <button
                  onClick={() =>
                    onOpen(hit.surah, hit.surahName, hit.numberInSurah)
                  }
                >
                  <span className="bookmark-ref">
                    {hit.surahName} {formatDigits(hit.surah, locale)}:
                    {formatDigits(hit.numberInSurah, locale)}
                  </span>
                  <span className="search-arabic">{hit.arabic}</span>
                  <span className="search-translation" dir="ltr">
                    {hit.translation}
                  </span>
                  {hit.translationUrdu && (
                    <span
                      className="search-translation urdu"
                      dir="rtl"
                      lang="ur"
                    >
                      {hit.translationUrdu}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
