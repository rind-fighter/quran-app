import { useCallback, useState } from "react";
import type { MessageKey } from "./i18n";
import { loadFullQuran, type SearchHit } from "./quranApi";
import { normalizeSearchText } from "./searchText";

const MAX_RESULTS = 60;

interface IndexedHit {
  hit: SearchHit;
  arabic: string;
  translation: string;
  urdu: string;
}

let indexPromise: Promise<IndexedHit[]> | null = null;

/** Folding 6,236 verses per keystroke is wasteful; do it once per download. */
function getSearchIndex(): Promise<IndexedHit[]> {
  if (!indexPromise) {
    indexPromise = loadFullQuran()
      .then((all) =>
        all.map((hit) => ({
          hit,
          arabic: normalizeSearchText(hit.arabic),
          translation: normalizeSearchText(hit.translation),
          urdu: normalizeSearchText(hit.translationUrdu ?? ""),
        }))
      )
      .catch((error) => {
        indexPromise = null;
        throw error;
      });
  }
  return indexPromise;
}

export type VerseSearch = ReturnType<typeof useVerseSearch>;

export function useVerseSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const search = useCallback(async (rawTerm: string) => {
    // The reader types without tashkeel; the Uthmani text always carries it,
    // so both sides are folded before comparing.
    const needle = normalizeSearchText(rawTerm);
    setHasSearched(true);
    setError(null);

    if (!needle) {
      setResults([]);
      return;
    }

    setLoading(true);
    try {
      const index = await getSearchIndex();
      const matches: SearchHit[] = [];
      for (const entry of index) {
        if (
          entry.arabic.includes(needle) ||
          entry.translation.includes(needle) ||
          entry.urdu.includes(needle)
        ) {
          matches.push(entry.hit);
          if (matches.length >= MAX_RESULTS) break;
        }
      }
      setResults(matches);
    } catch {
      setError("error.search");
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    setQuery("");
    setResults([]);
    setError(null);
    setHasSearched(false);
  }, []);

  return {
    query,
    setQuery,
    results,
    loading,
    error,
    hasSearched,
    truncated: results.length === MAX_RESULTS,
    search,
    clear,
  };
}
