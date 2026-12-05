import { useEffect, useState } from "react";
import { fetchSingleAyah, type SingleAyah } from "./quranApi";

interface VerseReference {
  surah: number;
  ayah: number;
}

/**
 * A short, self-contained verse for each day. Kept short so the card stays a
 * reflection rather than a second reader, and deliberately chosen from across
 * the Quran so consecutive days do not repeat a theme.
 */
export const DAILY_VERSES: readonly VerseReference[] = [
  { surah: 94, ayah: 5 },
  { surah: 2, ayah: 152 },
  { surah: 3, ayah: 139 },
  { surah: 36, ayah: 82 },
  { surah: 21, ayah: 107 },
  { surah: 40, ayah: 60 },
  { surah: 65, ayah: 3 },
  { surah: 55, ayah: 13 },
  { surah: 2, ayah: 186 },
  { surah: 29, ayah: 69 },
  { surah: 13, ayah: 28 },
  { surah: 103, ayah: 3 },
  { surah: 39, ayah: 53 },
  { surah: 16, ayah: 97 },
];

/** The verse for a local calendar day; the list cycles every two weeks. */
export function dailyVerseReference(now: Date = new Date()): VerseReference {
  const midnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const day = Math.floor(midnight / 86400000);
  return DAILY_VERSES[
    ((day % DAILY_VERSES.length) + DAILY_VERSES.length) % DAILY_VERSES.length
  ];
}

export type DailyAyahState =
  | { status: "loading"; reference: VerseReference }
  | { status: "error"; reference: VerseReference }
  | { status: "ready"; reference: VerseReference; ayah: SingleAyah };

/** Fetches today's verse once; the card simply disappears if it cannot load. */
export function useDailyAyah(): DailyAyahState {
  const [state, setState] = useState<DailyAyahState>(() => ({
    status: "loading",
    reference: dailyVerseReference(),
  }));

  useEffect(() => {
    const reference = dailyVerseReference();
    let cancelled = false;

    fetchSingleAyah(reference.surah, reference.ayah)
      .then((ayah) => {
        if (!cancelled) setState({ status: "ready", reference, ayah });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error", reference });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
