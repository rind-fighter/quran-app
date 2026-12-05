import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import type { Bookmark } from "./useBookmarks";

interface Props {
  bookmarks: Bookmark[];
  onOpen: (surah: number, surahName: string, ayah: number) => void;
  onRemove: (globalNumber: number) => void;
  onClose: () => void;
}

/** Saved verses, opened at the exact ayah. */
export default function BookmarksPanel({
  bookmarks,
  onOpen,
  onRemove,
  onClose,
}: Props) {
  const { t, locale } = useLocale();

  return (
    <section className="panel panel-bookmarks">
      <div className="panel-head">
        <h2>{t("bookmarks.title")}</h2>
        <button className="panel-close" onClick={onClose}>
          {t("panel.close")}
        </button>
      </div>
      {bookmarks.length === 0 ? (
        <div className="empty-panel">{t("bookmarks.empty")}</div>
      ) : (
        <>
          <p className="panel-note">
            <span className="panel-count">
              {formatDigits(bookmarks.length, locale)}
            </span>
            {t("bookmarks.savedLabel")}
          </p>
          <ul className="bookmark-list">
            {bookmarks.map((bookmark) => (
              <li key={bookmark.globalNumber} className="bookmark-item">
                <button
                  className="bookmark-open"
                  onClick={() =>
                    onOpen(
                      bookmark.surah,
                      bookmark.surahName,
                      bookmark.numberInSurah
                    )
                  }
                >
                  <span className="bookmark-top">
                    <span className="bookmark-ref">
                      <span aria-hidden="true">۞</span>
                      {`${bookmark.surahName} ${formatDigits(
                        bookmark.surah,
                        locale
                      )}:${formatDigits(bookmark.numberInSurah, locale)}`}
                    </span>
                  </span>
                  <span className="bookmark-arabic" dir="rtl" lang="ar">
                    {bookmark.arabic}
                  </span>
                  <span className="bookmark-translation" dir="ltr">
                    {bookmark.translation}
                  </span>
                </button>
                <button
                  className="bookmark-remove"
                  onClick={() => onRemove(bookmark.globalNumber)}
                  aria-label={t("bookmarks.remove")}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
