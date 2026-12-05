import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import type { Ayah, SurahMeta } from "./quranApi";

export interface ReaderPage {
  page: number;
  ayahs: Ayah[];
}

interface Props {
  /** Docked above the player bar rather than sitting under the verses. */
  sticky: boolean;
  selected: SurahMeta | null;
  pages: ReaderPage[];
  pageIndex: number;
  onChange: (index: number) => void;
}

/**
 * Mushaf page navigation for a surah that spans several printed pages.
 * Renders nothing when the surah fits on one page.
 */
export default function ReaderPager({
  sticky,
  selected,
  pages,
  pageIndex,
  onChange,
}: Props) {
  const { t, locale } = useLocale();
  const active = pages[pageIndex];
  if (pages.length <= 1 || !active) return null;

  return (
    <nav
      className={sticky ? "reader-pager reader-pager-sticky" : "reader-pager"}
      aria-label={t("reader.pageNavAria")}
    >
      {selected && (
        <span className="pager-surah">
          <span className="pager-surah-head">
            <span className="pager-surah-name" dir="rtl" lang="ar">
              {selected.name}
            </span>
            <span className="pager-surah-number">
              {formatDigits(selected.number, locale)}
            </span>
          </span>
          <span className="pager-chips">
            <span className="pager-chip" dir="auto">
              {selected.revelationType?.toLowerCase() === "medinan"
                ? t("place.medina")
                : t("place.mecca")}
            </span>
            <span className="pager-chip" dir="auto">
              {t("reader.ayahCount", {
                count: formatDigits(selected.numberOfAyahs, locale),
              })}
            </span>
          </span>
        </span>
      )}
      <button
        type="button"
        className="pager-btn pager-edge"
        onClick={() => onChange(0)}
        disabled={pageIndex === 0}
        aria-label={t("reader.firstPage")}
        title={t("reader.firstPage")}
      >
        <span aria-hidden="true">«</span>
      </button>
      <button
        type="button"
        className="pager-btn"
        onClick={() => onChange(pageIndex - 1)}
        disabled={pageIndex === 0}
        aria-label={t("reader.prevPage")}
        title={`${t("reader.prevPage")} (PageUp)`}
      >
        <span aria-hidden="true">‹</span>{" "}
        <span className="pager-text">{t("reader.prevPage")}</span>
      </button>
      <label className="pager-jump">
        <span className="pager-status">
          <span className="pager-mushaf">
            {t("reader.mushafPage", {
              page: formatDigits(active.page, locale),
            })}
          </span>
          <span>
            {t("reader.pageStatus", {
              current: formatDigits(pageIndex + 1, locale),
              total: formatDigits(pages.length, locale),
            })}
          </span>
        </span>
        <select
          value={active.page}
          onChange={(e) => {
            const next = pages.findIndex(
              (entry) => entry.page === Number(e.target.value)
            );
            if (next >= 0) onChange(next);
          }}
          aria-label={t("reader.pageSelectAria")}
        >
          {pages.map((entry) => (
            <option key={entry.page} value={entry.page}>
              {t("reader.pageOption", {
                page: formatDigits(entry.page, locale),
                count: formatDigits(entry.ayahs.length, locale),
              })}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="pager-btn"
        onClick={() => onChange(pageIndex + 1)}
        disabled={pageIndex >= pages.length - 1}
        aria-label={t("reader.nextPage")}
        title={`${t("reader.nextPage")} (PageDown)`}
      >
        <span className="pager-text">{t("reader.nextPage")}</span>{" "}
        <span aria-hidden="true">›</span>
      </button>
      <button
        type="button"
        className="pager-btn pager-edge"
        onClick={() => onChange(pages.length - 1)}
        disabled={pageIndex >= pages.length - 1}
        aria-label={t("reader.lastPage")}
        title={t("reader.lastPage")}
      >
        <span aria-hidden="true">»</span>
      </button>
      {sticky && (
        <span className="pager-hint">
          <span>{t("reader.pageKeyHint")}</span>
          <kbd>PageUp</kbd>
          <kbd>PageDown</kbd>
        </span>
      )}
      <span className="pager-track" aria-hidden="true">
        <span style={{ width: `${((pageIndex + 1) / pages.length) * 100}%` }} />
      </span>
    </nav>
  );
}
