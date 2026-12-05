import { useEffect, useMemo, useState } from "react";
import { urduEntryTitle } from "./data/duaEntryTitles.ur";
import { urduNoteText } from "./data/duaNoteLabels.ur";
import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import {
  chapterTitle,
  countEntries,
  filterChapters,
  loadDuas,
  searchDuas,
  type DuaCatalogue,
  type DuaChapter,
  type DuaEntry,
  type DuaPlaceholder,
} from "./duas";

interface Props {
  onClose: () => void;
}

/**
 * Renders dataset text verbatim, replacing {{key}} placeholders with a fill-in
 * blank so khutbah-style duas (istikharah, janazah) still read correctly.
 */
function DuaText({
  text,
  placeholders,
}: {
  text: string;
  placeholders?: DuaPlaceholder[];
}) {
  if (!placeholders?.length) return <>{text}</>;

  return (
    <>
      {text.split(/(\{\{[^}]+\}\})/g).map((part, index) => {
        const match = /^\{\{([^}]+)\}\}$/.exec(part);
        if (!match) return part;
        const instruction = placeholders.find(
          (p) => p.key === match[1]
        )?.instruction;
        return (
          <span
            key={`${match[1]}-${index}`}
            className="dua-blank"
            title={instruction ? urduNoteText(instruction) : undefined}
          >
            …
          </span>
        );
      })}
    </>
  );
}

function DuaBlocks({
  entry,
  repeatLabel,
}: {
  entry: DuaEntry;
  repeatLabel: (times: number) => string;
}) {
  return (
    <>
      {entry.blocks.map((block, index) => {
        if (block.kind === "dua") {
          return (
            <div className="dua-text-block" key={index}>
              <p className="dua-arabic" dir="rtl" lang="ar">
                <DuaText
                  text={block.arabic}
                  placeholders={block.placeholders}
                />
              </p>
              {block.transliteration && (
                <p className="dua-transliteration" dir="ltr">
                  {block.transliteration}
                </p>
              )}
              {block.translation && (
                <p className="dua-translation" dir="ltr">
                  {block.translation}
                </p>
              )}
              {block.placeholders?.length ? (
                <ul className="dua-placeholder-notes">
                  {[
                    ...new Set(block.placeholders.map((p) => p.instruction)),
                  ].map((instruction) => (
                    <li key={instruction}>{urduNoteText(instruction)}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        }

        if (block.kind === "repeat") {
          return (
            <p className="dua-repeat" key={index}>
              {repeatLabel(block.times)}
            </p>
          );
        }

        if (block.kind === "note-label") {
          if (!block.label && !block.condition) return null;
          return (
            <div className="dua-variant" key={index}>
              {block.label && <h4>{urduNoteText(block.label)}</h4>}
              {block.condition && (
                <p className="muted small">{urduNoteText(block.condition)}</p>
              )}
            </div>
          );
        }

        return (
          <div className={`dua-note dua-note-${block.kind}`} key={index}>
            {block.arabic && (
              <p className="dua-note-arabic" dir="rtl" lang="ar">
                {block.arabic}
              </p>
            )}
            {block.text && <p className="dua-note-text">{block.text}</p>}
          </div>
        );
      })}
    </>
  );
}

export default function DuasPanel({ onClose }: Props) {
  const { t, locale } = useLocale();
  const [catalogue, setCatalogue] = useState<DuaCatalogue | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [focusEntryId, setFocusEntryId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadDuas()
      .then((data) => {
        if (!cancelled) setCatalogue(data);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A search result may point at an entry further down a long chapter.
  useEffect(() => {
    if (!focusEntryId) return;
    document
      .getElementById(`dua-entry-${focusEntryId}`)
      ?.scrollIntoView({ block: "start" });
  }, [focusEntryId, chapterId]);

  const chapters = useMemo(
    () => (catalogue ? filterChapters(catalogue, query) : []),
    [catalogue, query]
  );
  const hits = useMemo(
    () => (catalogue ? searchDuas(catalogue, query) : []),
    [catalogue, query]
  );

  const chapter: DuaChapter | null = catalogue
    ? (catalogue.chapters.find((c) => c.id === chapterId) ?? null)
    : null;

  return (
    <section className="panel duas-panel">
      <div className="panel-head">
        <h2>{t("duas.title")}</h2>
        <button onClick={onClose}>{t("panel.close")}</button>
      </div>

      {loadError && <p className="error">{t("duas.error")}</p>}

      {!catalogue && !loadError && <p className="muted">{t("duas.loading")}</p>}

      {catalogue && (
        <div className={`duas-layout${chapter ? " has-selection" : ""}`}>
          <aside className="duas-toc" aria-label={t("duas.chaptersAria")}>
            <input
              className="surah-filter"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("duas.search")}
              aria-label={t("duas.searchAria")}
            />

            <p className="muted small duas-count">
              {t("duas.summary", {
                chapters: formatDigits(catalogue.chapters.length, locale),
                duas: formatDigits(countEntries(catalogue), locale),
                source: catalogue.source.collection,
              })}
            </p>

            {query.trim() ? (
              hits.length === 0 ? (
                <p className="empty-panel">
                  {t("duas.noMatch", { query: query.trim() })}
                </p>
              ) : (
                <ul className="duas-list">
                  {hits.map((hit) => (
                    <li key={hit.entry.id}>
                      <button
                        className="duas-chapter"
                        onClick={() => {
                          setChapterId(hit.chapter.id);
                          setFocusEntryId(hit.entry.id);
                        }}
                      >
                        <span className="duas-chapter-title" dir="auto">
                          {urduEntryTitle(hit.entry.title)}
                        </span>
                        <span className="muted small">
                          {formatDigits(hit.chapter.number, locale)}.{" "}
                          {chapterTitle(hit.chapter)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <ul className="duas-list">
                {chapters.map((item) => (
                  <li key={item.id}>
                    <button
                      className={`duas-chapter${chapterId === item.id ? " active" : ""}`}
                      aria-current={chapterId === item.id}
                      onClick={() => {
                        setChapterId(item.id);
                        setFocusEntryId(null);
                      }}
                    >
                      <span className="duas-chapter-title" dir="auto">
                        <span className="duas-chapter-number">
                          {formatDigits(item.number, locale)}
                        </span>
                        {chapterTitle(item)}
                      </span>
                      <span className="muted small">
                        {item.entries.length === 1
                          ? t("duas.one")
                          : t("duas.many", {
                              count: formatDigits(item.entries.length, locale),
                            })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <div className="duas-detail">
            {!chapter ? (
              <div className="empty-panel">{t("duas.choose")}</div>
            ) : (
              <>
                <div className="duas-detail-head">
                  <button
                    className="duas-back"
                    onClick={() => setChapterId(null)}
                  >
                    {t("duas.back")}
                  </button>
                  <div className="duas-detail-heading">
                    <p className="duas-detail-eyebrow" dir="ltr">
                      {formatDigits(chapter.number, locale)} /{" "}
                      {formatDigits(catalogue.chapters.length, locale)}
                    </p>
                    <h3 dir="auto">
                      <span className="duas-detail-number">
                        {formatDigits(chapter.number, locale)}
                      </span>
                      {chapterTitle(chapter)}
                    </h3>
                  </div>
                </div>

                <ol className="dua-entry-list">
                  {chapter.entries.map((entry) => (
                    <li
                      className={`dua-entry${focusEntryId === entry.id ? " focused" : ""}`}
                      id={`dua-entry-${entry.id}`}
                      key={entry.id}
                    >
                      <div className="dua-entry-head">
                        <h4 dir="auto">{urduEntryTitle(entry.title)}</h4>
                        {entry.reference && (
                          <span className="dua-reference">
                            {catalogue.source.collection} {entry.reference}
                          </span>
                        )}
                      </div>
                      <DuaBlocks
                        entry={entry}
                        repeatLabel={(times) =>
                          t("duas.repeat", {
                            times: formatDigits(times, locale),
                          })
                        }
                      />
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </div>
      )}

      <footer className="dua-source">
        <p>
          {catalogue
            ? t("duas.source", {
                collection: catalogue.source.collection,
                version: catalogue.source.version,
                licence: catalogue.source.licence,
              })
            : null}{" "}
          <a
            href={catalogue?.source.url ?? "https://opendua.org"}
            target="_blank"
            rel="noreferrer"
          >
            OpenDua
          </a>
        </p>
        {catalogue && <p className="dua-extra-note">{t("duas.extraNote")}</p>}
      </footer>
    </section>
  );
}
