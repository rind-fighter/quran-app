import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "./App.css";
import "./redesign.css";
import AyahCard from "./AyahCard";
import { SURAH_NAMES_UR } from "./data/surahNames.ur";
import BookmarksPanel from "./BookmarksPanel";
import ErrorBoundary from "./ErrorBoundary";
import DuasPanel from "./DuasPanel";
import HomeDashboard from "./HomeDashboard";
import MorePanel from "./MorePanel";
import PlayerBar from "./PlayerBar";
import PrayerTimes from "./PrayerTimes";
import ReaderPager from "./ReaderPager";
import SearchPanel from "./SearchPanel";
// The studio is a large, rarely used screen: keep it out of the initial bundle
// and fetch it when the Video panel is opened.
const VideoCreator = lazy(() => import("./VideoCreator"));
import SurahHeader from "./SurahHeader";
import SurahLibrary from "./SurahLibrary";
import {
  readDailyGoal,
  readGoalProgress,
  recordAyahRead,
  saveDailyGoal,
} from "./dailyGoal";
import { prayerLabel, useLocale, type Locale, type MessageKey } from "./i18n";
import {
  BASMALA,
  RECITERS,
  fetchJuzStarts,
  fetchSurahAyahs,
  fetchSurahList,
  getAyahAudioUrl,
  hasSeparateBasmala,
  type Ayah,
  type JuzStart,
  type Reciter,
  type SurahMeta,
} from "./quranApi";
import { readOfflineSurah, saveOfflineSurah } from "./offlineSurah";
import { UPDATE_READY_EVENT, applyUpdate } from "./pwa";
import { nextQueueIndex, type RepeatMode } from "./playback";
import {
  buildAyahMarkers,
  buildPlaybackQueue,
  type PlaybackAyah,
} from "./playbackQueue";
import { readSetting, writeSetting } from "./storage";
import {
  DEFAULT_TAFSIR_ID,
  TAFSIR_SOURCES,
  fetchSurahTafsir,
  getTafsirSource,
  tafsirSourceLabel,
  type SurahTafsir,
} from "./tafsirApi";
import { formatDigits } from "./formatDigits";
import { useBookmarks } from "./useBookmarks";
import { useLastRead } from "./useLastRead";
import { usePrayerAlerts } from "./usePrayerAlerts";
import { useRecentSurahs } from "./useRecentSurahs";
import {
  isDarkTheme,
  useArabicFontSize,
  useBackgroundStyle,
  useBorderStyle,
  useReadingStyle,
  useTheme,
  useTranslationLanguage,
  useTranslationVisible,
} from "./useSettings";
import { useVerseSearch } from "./useVerseSearch";
import { formatVerseText, writeClipboard } from "./verseText";

type Panel =
  "none" | "bookmarks" | "search" | "prayer" | "duas" | "more" | "video";

type DeepLink = { surah: number; ayah?: number } | { panel: Panel } | null;

const HASH_PANELS = new Set<Panel>([
  "bookmarks",
  "search",
  "prayer",
  "duas",
  "more",
  "video",
]);

/** `#/s/2/255` opens a verse; `#/prayer` opens a panel. */
function parseHash(hash: string): DeepLink {
  const value = hash.replace(/^#\/?/, "");
  if (HASH_PANELS.has(value as Panel)) return { panel: value as Panel };

  const match = /^s(?:urah)?\/(\d+)(?:\/(\d+))?$/.exec(value);
  if (!match) return null;
  const surah = Number(match[1]);
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;
  const ayah = match[2] ? Number(match[2]) : undefined;
  if (ayah !== undefined && (!Number.isInteger(ayah) || ayah < 1)) return null;
  return { surah, ayah };
}

function surahHash(surah: number, ayah: number): string {
  return `#/s/${surah}/${ayah}`;
}

export default function App() {
  const [surahs, setSurahs] = useState<SurahMeta[]>([]);
  const [surahsError, setSurahsError] = useState<MessageKey | null>(null);

  const [selected, setSelected] = useState<SurahMeta | null>(null);
  const [ayahs, setAyahs] = useState<Ayah[]>([]);
  const [readerPage, setReaderPage] = useState<number | null>(null);
  const [ayahsLoading, setAyahsLoading] = useState(false);
  const [ayahsError, setAyahsError] = useState<MessageKey | null>(null);
  const [offlineCopy, setOfflineCopy] = useState(false);
  // Target verse for a jump (bookmark, search, resume). A ref, not state: the
  // scroll must survive the commit and must not re-render the whole reader.
  const pendingAyahRef = useRef<number | null>(null);

  const [reciter, setReciter] = useState<Reciter>(() => {
    const stored = readSetting("quran_reciter");
    return RECITERS.find((item) => item.slug === stored) ?? RECITERS[0];
  });
  const [queue, setQueue] = useState<PlaybackAyah[]>([]);
  const [index, setIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>(() => {
    const stored = readSetting("quran_repeat");
    return stored === "one" || stored === "all" ? stored : "off";
  });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playerBarRef = useRef<HTMLDivElement | null>(null);
  const copyTimer = useRef<number | null>(null);
  // MediaSession handlers are registered once but must run the latest skip,
  // which also moves the mushaf page.
  const skipRef = useRef<(delta: number) => void>(() => {});
  // Whether audio should keep playing across a track-URL change. Changing the
  // reciter swaps the URL of the same ayah, which must not start playback.
  const playingRef = useRef(false);
  const lastTrackRef = useRef<string | null>(null);

  const [rate, setRate] = useState(1);
  // Minutes until playback stops; 0 disables the timer.
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [audioError, setAudioError] = useState<MessageKey | null>(null);
  const [dailyGoal, setDailyGoalState] = useState(readDailyGoal);
  const [goalProgress, setGoalProgress] = useState(readGoalProgress);
  const setDailyGoal = useCallback((goal: number) => {
    setDailyGoalState(goal);
    saveDailyGoal(goal);
  }, []);
  // Every ayah that scrolls into view counts once for today's goal.
  const recordRead = useCallback((globalNumber: number) => {
    setGoalProgress((current) => {
      const total = recordAyahRead(globalNumber);
      return total === current ? current : total;
    });
  }, []);
  const [panel, setPanel] = useState<Panel>("none");
  const [updateReady, setUpdateReady] = useState(false);

  const [juzStarts, setJuzStarts] = useState<JuzStart[]>([]);
  const [juzLoading, setJuzLoading] = useState(false);
  const [juzFailed, setJuzFailed] = useState(false);
  const [copiedAyah, setCopiedAyah] = useState<number | null>(null);

  const [showTafsir, setShowTafsir] = useState(false);
  const [tafsirId, setTafsirId] = useState<number>(() => {
    const stored = Number(readSetting("quran_tafsir_id"));
    return TAFSIR_SOURCES.some((source) => source.id === stored)
      ? stored
      : DEFAULT_TAFSIR_ID;
  });
  const [tafsir, setTafsir] = useState<SurahTafsir | null>(null);
  const [tafsirError, setTafsirError] = useState<MessageKey | null>(null);
  const [expandedTafsir, setExpandedTafsir] = useState<Set<number>>(new Set());

  const { bookmarks, toggleBookmark, isBookmarked, removeBookmark } =
    useBookmarks();
  const searchState = useVerseSearch();
  const { theme, setTheme, toggleTheme } = useTheme();
  const { borderStyle, setBorderStyle } = useBorderStyle();
  const { background, setBackground } = useBackgroundStyle();
  const fontSize = useArabicFontSize();
  const readingStyle = useReadingStyle();
  const translation = useTranslationVisible();
  const translationLang = useTranslationLanguage();
  const { lastRead, setPosition } = useLastRead();
  const { recent, record } = useRecentSurahs();
  const alerts = usePrayerAlerts();
  const { locale, setLocale, t } = useLocale();

  const requestId = useRef(0);
  const restoredHashRef = useRef(false);
  const deepLinkHandlerRef = useRef<(link: DeepLink) => void>(() => {});
  const surahNumber = selected?.number ?? null;

  // The topbar is part of the interface, so it follows the UI language while
  // the reader itself keeps showing the Arabic calligraphy.
  const selectedDisplayName = selected
    ? locale === "ur"
      ? (SURAH_NAMES_UR[selected.number] ?? selected.englishName)
      : selected.englishName
    : "";

  useEffect(() => {
    writeSetting("quran_repeat", repeat);
  }, [repeat]);

  // The chosen reciter survives reloads so playback does not silently switch
  // back to the default voice.
  useEffect(() => {
    writeSetting("quran_reciter", reciter.slug);
  }, [reciter.slug]);

  const current = index !== null ? (queue[index] ?? null) : null;
  const trackSrc = current
    ? getAyahAudioUrl(current.basmala ? 1 : current.globalNumber, reciter)
    : null;
  const currentGlobal = current?.globalNumber ?? null;
  const playerOpen = Boolean(trackSrc);

  // The player bar is fixed to the bottom, so the page navigator docks above
  // it. Its height changes when the bar wraps on narrow screens, hence the
  // measurement instead of a hard-coded offset.
  useEffect(() => {
    const bar = playerBarRef.current;
    const root = document.documentElement;
    if (!bar) {
      root.style.removeProperty("--player-height");
      return;
    }

    const measure = () => {
      root.style.setProperty("--player-height", `${bar.offsetHeight}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--player-height");
    };
  }, [playerOpen]);

  const readerJuz = (() => {
    if (!selected) return null;
    let juz: number | null = null;
    for (const start of juzStarts) {
      if (
        start.surah < selected.number ||
        (start.surah === selected.number && start.numberInSurah === 1)
      ) {
        juz = start.juz;
      }
    }
    return juz;
  })();

  // Mushaf metadata for the loaded surah, shown in the reader header.
  const firstAyahInfo = ayahs[0];
  const lastAyahInfo = ayahs[ayahs.length - 1];
  const surahJuzFrom = firstAyahInfo?.juz ?? readerJuz;
  const surahJuzTo = lastAyahInfo?.juz ?? surahJuzFrom;
  const surahPageFrom = firstAyahInfo?.page;
  const surahPageTo = lastAyahInfo?.page;
  const surahSajdaCount = ayahs.filter((ayah) => ayah.sajda).length;

  const ayahMarkers = buildAyahMarkers(ayahs);

  // Long surahs are split at real mushaf page boundaries. Page numbers come
  // from the loaded verse metadata, so the reader, player and header agree.
  const readerPages = useMemo(() => {
    const pages: Array<{ page: number; ayahs: Ayah[] }> = [];
    for (const ayah of ayahs) {
      const page = ayah.page ?? pages[pages.length - 1]?.page ?? 1;
      const last = pages[pages.length - 1];
      if (last && last.page === page) last.ayahs.push(ayah);
      else pages.push({ page, ayahs: [ayah] });
    }
    return pages;
  }, [ayahs]);
  const readerPageIndex = Math.max(
    0,
    readerPages.findIndex((entry) => entry.page === readerPage)
  );
  const activeReaderPage = readerPages[readerPageIndex];
  const shownAyahs = activeReaderPage?.ayahs ?? ayahs;
  const paginated = readerPages.length > 1;
  const ayahMarkerByGlobal = new Map(
    ayahs.map((ayah, index) => [ayah.globalNumber, ayahMarkers[index]])
  );

  useEffect(() => {
    fetchSurahList()
      .then((list) => {
        setSurahs(list);
        // A deep link restored before the list arrived has a placeholder meta
        // (0 verses, "Surah 2"); replace it with the real record.
        setSelected((current) => {
          if (!current || current.numberOfAyahs > 0) return current;
          return (
            list.find((surah) => surah.number === current.number) ?? current
          );
        });
      })
      .catch(() => setSurahsError("error.surahsLoad"));
  }, []);

  // A link (or a reload) can carry a surah, verse or panel in the hash.
  useEffect(() => {
    deepLinkHandlerRef.current = (link) => {
      if (!link) return;
      if ("panel" in link) {
        setPanel(link.panel);
        return;
      }
      const name =
        surahs.find((surah) => surah.number === link.surah)?.englishName ??
        `${t("reader.surahLabel")} ${link.surah}`;
      void openSurah(link.surah, name, link.ayah, { history: false });
    };
  });

  useEffect(() => {
    if (restoredHashRef.current) return;
    const link = parseHash(window.location.hash);
    if (!link) return;
    if ("panel" in link) {
      restoredHashRef.current = true;
      deepLinkHandlerRef.current(link);
      return;
    }
    // Wait for the surah metadata so the header shows the real verse count.
    if (surahs.length === 0) return;
    restoredHashRef.current = true;
    deepLinkHandlerRef.current(link);
  }, [surahs]);

  useEffect(() => {
    const onPopState = () =>
      deepLinkHandlerRef.current(parseHash(window.location.hash));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // A new service worker is installed: offer the reload instead of swapping
  // assets underneath an open reader.
  useEffect(() => {
    const onReady = () => setUpdateReady(true);
    window.addEventListener(UPDATE_READY_EVENT, onReady);
    return () => window.removeEventListener(UPDATE_READY_EVENT, onReady);
  }, []);

  const loadJuz = useCallback(() => {
    setJuzLoading(true);
    setJuzFailed(false);
    fetchJuzStarts()
      .then(setJuzStarts)
      .catch(() => setJuzFailed(true))
      .finally(() => setJuzLoading(false));
  }, []);

  // Load and play whenever the resolved track URL changes. A new ayah always
  // plays; a new URL for the same ayah (a reciter change) keeps the previous
  // play/pause state instead of starting audio on its own.
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !trackSrc || !current) {
      lastTrackRef.current = null;
      return;
    }

    const wasPlaying = playingRef.current;
    const trackKey = current.basmala ? "basmala" : `${current.globalNumber}`;
    const trackChanged = lastTrackRef.current !== trackKey;
    lastTrackRef.current = trackKey;

    el.src = trackSrc;
    setAudioError(null);
    if (trackChanged || wasPlaying) {
      void el.play().catch(() => {
        playingRef.current = false;
        setIsPlaying(false);
      });
    }
  }, [trackSrc, current, reciter.slug]);

  // The speed choice must survive ayah changes, which reset the media element
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate, trackSrc]);

  useEffect(() => {
    if (sleepMinutes <= 0) return;
    const timer = window.setTimeout(() => {
      audioRef.current?.pause();
      setIsPlaying(false);
      setSleepMinutes(0);
    }, sleepMinutes * 60_000);
    return () => window.clearTimeout(timer);
  }, [sleepMinutes]);

  // On phones the stacked sidebar pushes panels below the fold, so a tap on
  // "Bookmarks" would otherwise appear to do nothing.
  useEffect(() => {
    if (panel === "none") return;
    if (!window.matchMedia("(max-width: 980px)").matches) return;
    document
      .querySelector(".content")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [panel]);

  useEffect(() => {
    const target = pendingAyahRef.current;
    if (target === null) return;
    const el = document.getElementById(`ayah-${target}`);
    if (!el) return;
    pendingAyahRef.current = null;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [ayahs]);

  // Remember the verse nearest the top of the viewport so reading can resume
  useEffect(() => {
    if (!selected || ayahs.length === 0) return;

    const items = Array.from(
      document.querySelectorAll<HTMLElement>(".ayah[data-ayah]")
    );
    if (items.length === 0) return;

    const visible = new Set<number>();
    const globals = new Map(
      ayahs.map((ayah) => [ayah.numberInSurah, ayah.globalNumber])
    );

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const number = Number((entry.target as HTMLElement).dataset.ayah);
          if (!Number.isFinite(number)) continue;
          if (entry.isIntersecting) {
            visible.add(number);
            const globalNumber = globals.get(number);
            if (globalNumber !== undefined) recordRead(globalNumber);
          } else {
            visible.delete(number);
          }
        }
        if (visible.size > 0) {
          setPosition(
            selected.number,
            selected.englishName,
            Math.min(...visible)
          );
        }
      },
      // Ignore the sticky header and the lower part of the screen
      { rootMargin: "-90px 0px -60% 0px" }
    );

    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [selected, ayahs, readerPage, setPosition, recordRead]);

  // Keep the verse being recited in view; the page itself is changed by the
  // playback handlers so no state update happens inside an effect.
  useEffect(() => {
    if (!currentGlobal) return;
    const el = document.querySelector(".ayah.playing");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [currentGlobal, readerPage]);

  // Lock-screen / headset metadata and transport controls
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata = current
      ? new MediaMetadata({
          title: current.basmala
            ? t("player.basmala")
            : `${t("player.ayah")} ${formatDigits(current.numberInSurah, locale)}`,
          artist: reciter.name,
          album: selected
            ? `${formatDigits(selected.number, locale)}. ${selected.englishName}`
            : "Quran",
        })
      : null;
    session.playbackState = isPlaying ? "playing" : "paused";
  }, [current, reciter, selected, isPlaying, t, locale]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;

    try {
      session.setActionHandler("play", () => void audioRef.current?.play());
      session.setActionHandler("pause", () => audioRef.current?.pause());
      session.setActionHandler("previoustrack", () => skipRef.current(-1));
      session.setActionHandler("nexttrack", () => skipRef.current(1));
    } catch {
      // Some browsers expose mediaSession but reject individual actions.
    }

    return () => {
      session.setActionHandler("play", null);
      session.setActionHandler("pause", null);
      session.setActionHandler("previoustrack", null);
      session.setActionHandler("nexttrack", null);
    };
  }, []);

  // Swipe between ayahs in Arabic-only mode: swipe left for the next ayah,
  // right for the previous one. Works without audio so it is pure navigation.
  useEffect(() => {
    const container = document.querySelector(".content") as HTMLElement | null;
    if (!container) return;

    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onPointerDown = (e: PointerEvent) => {
      if (!document.querySelector(".ayah-list.arabic-only")) return;
      const target = e.target as Element | null;
      if (!target?.closest(".ayah")) return;
      tracking = true;
      startX = e.clientX;
      startY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!tracking) return;
      tracking = false;
      // A drag that selected text is the reader copying an ayah, not a swipe.
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed) return;
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;
      // Ignore taps and vertical scrolling.
      if (Math.abs(deltaX) < 40 || Math.abs(deltaY) > 60) return;

      const items = Array.from(
        document.querySelectorAll<HTMLElement>(".ayah-list.arabic-only .ayah")
      );
      if (items.length === 0) return;

      // Find the ayah nearest the reading position near the top.
      let current = 0;
      let best = Number.POSITIVE_INFINITY;
      items.forEach((item, i) => {
        const distance = Math.abs(item.getBoundingClientRect().top - 140);
        if (distance < best) {
          best = distance;
          current = i;
        }
      });

      const targetIndex = Math.min(
        Math.max(deltaX < 0 ? current + 1 : current - 1, 0),
        items.length - 1
      );
      items[targetIndex]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    };

    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointerup", onPointerUp);
    return () => {
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  // Load the surah's tafsir when it is shown. The request is cached per
  // commentary and surah, so re-running this effect is cheap — and keeping the
  // loading flags out of the deps avoids cancelling each request it starts.
  useEffect(() => {
    if (!showTafsir || !selected) return;

    let cancelled = false;
    const abortController = new AbortController();

    const load = async () => {
      try {
        const data = await fetchSurahTafsir(selected.number, tafsirId, {
          signal: abortController.signal,
        });
        if (!cancelled) setTafsir(data);
      } catch (error) {
        // An abort is the effect cleaning up, not a failure worth showing.
        if (cancelled) return;
        setTafsirError("error.tafsirLoad");
        console.error("Tafsir fetch failed:", error);
      }
    };

    load();
    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [showTafsir, selected, tafsirId]);

  useEffect(() => {
    try {
      localStorage.setItem("quran_tafsir_id", String(tafsirId));
    } catch {
      // Ignore storage failures.
    }
  }, [tafsirId]);

  const tafsirSource = getTafsirSource(tafsirId);

  // Derived rather than stored: the loaders below clear both `tafsir` and
  // `tafsirError` before fetching, so "neither is set" means a load is running.
  const tafsirLoading =
    showTafsir && selected !== null && tafsir === null && tafsirError === null;

  async function openSurah(
    surahNumber: number,
    surahName: string,
    targetAyah?: number,
    options: { history?: boolean } = {}
  ): Promise<Ayah[] | null> {
    const meta: SurahMeta = surahs.find((s) => s.number === surahNumber) ?? {
      number: surahNumber,
      name: "",
      englishName: surahName,
      englishNameTranslation: "",
      numberOfAyahs: 0,
      revelationType: "",
    };

    if (juzStarts.length === 0 && !juzLoading && !juzFailed) loadJuz();
    setSelected(meta);
    setPanel("none");
    window.scrollTo({ top: 0 });
    if (options.history !== false) {
      window.history.pushState(
        null,
        "",
        surahHash(surahNumber, targetAyah ?? 1)
      );
    }
    setAyahsError(null);
    setAyahsLoading(true);
    setAyahs([]);
    setReaderPage(null);
    setOfflineCopy(false);
    setQueue([]);
    setIndex(null);
    setIsPlaying(false);
    setSleepMinutes(0);
    setTafsir(null);
    setTafsirError(null);
    setExpandedTafsir(new Set());
    setPosition(surahNumber, surahName, targetAyah ?? 1);
    record(surahNumber, surahName, targetAyah ?? 1);

    const id = ++requestId.current;
    try {
      const data = await fetchSurahAyahs(surahNumber);
      if (id !== requestId.current) return null;
      setAyahs(data);
      setReaderPage(
        targetAyah
          ? (data.find((ayah) => ayah.numberInSurah === targetAyah)?.page ??
              null)
          : null
      );
      saveOfflineSurah(surahNumber, meta.englishName, data);
      if (targetAyah) pendingAyahRef.current = targetAyah;
      return data;
    } catch {
      if (id !== requestId.current) return null;
      const cached = readOfflineSurah(surahNumber);
      if (cached) {
        setAyahs(cached.ayahs);
        setReaderPage(
          targetAyah
            ? (cached.ayahs.find((ayah) => ayah.numberInSurah === targetAyah)
                ?.page ?? null)
            : null
        );
        setOfflineCopy(true);
        if (targetAyah) pendingAyahRef.current = targetAyah;
        return cached.ayahs;
      } else {
        setAyahsError("error.surahLoad");
      }
    } finally {
      if (id === requestId.current) setAyahsLoading(false);
    }
    return null;
  }

  function handlePlayStateChange(playing: boolean) {
    playingRef.current = playing;
    setIsPlaying(playing);
  }

  function handleAudioError() {
    playingRef.current = false;
    setIsPlaying(false);
    setAudioError("player.error");
  }

  function handleAudioEnded() {
    const next = nextQueueIndex(index, queue.length, repeat);
    if (next === null) {
      if (repeat === "off" && followingSurah) {
        void playFollowingSurah();
        return;
      }
      setIsPlaying(false);
      return;
    }
    if (next === index) {
      // Repeat one: the URL is unchanged, so restart the file.
      const el = audioRef.current;
      if (el) {
        el.currentTime = 0;
        void el.play().catch(() => setIsPlaying(false));
      }
      return;
    }
    const nextItem = queue[next];
    if (nextItem?.page !== undefined) setReaderPage(nextItem.page);
    setIndex(next);
  }

  function skipAyah(delta: number) {
    if (index === null) return;
    const next = Math.min(Math.max(index + delta, 0), queue.length - 1);
    const item = queue[next];
    if (item?.page !== undefined) setReaderPage(item.page);
    setIndex(next);
  }

  useEffect(() => {
    skipRef.current = skipAyah;
  });

  function verseShareText(ayah: Ayah) {
    return formatVerseText({
      arabic: ayah.arabic,
      translation: ayah.translation,
      surah: surahNumber ?? 0,
      numberInSurah: ayah.numberInSurah,
    });
  }

  async function copyVerse(ayah: Ayah) {
    const copied = await writeClipboard(verseShareText(ayah));
    if (!copied) return;
    setCopiedAyah(ayah.numberInSurah);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedAyah(null), 2000);
  }

  async function shareVerse(ayah: Ayah) {
    if (navigator.share) {
      try {
        await navigator.share({ text: verseShareText(ayah) });
      } catch {
        // The share sheet was dismissed.
      }
      return;
    }
    await copyVerse(ayah);
  }

  function playAyah(ayah: Ayah) {
    const el = audioRef.current;
    const isCurrentTrack =
      current !== null && current.globalNumber === ayah.globalNumber;

    if (isCurrentTrack && el) {
      if (el.paused) void el.play();
      else el.pause();
      return;
    }

    const playbackQueue = buildPlaybackQueue(ayahs, surahNumber);
    const nextIndex = playbackQueue.findIndex(
      (a) => a.globalNumber === ayah.globalNumber
    );
    if (nextIndex < 0) return;

    setQueue(playbackQueue);
    setIndex(nextIndex);
    if (ayah.page !== undefined) setReaderPage(ayah.page);
  }

  function playSurah() {
    if (ayahs.length === 0) return;

    const el = audioRef.current;
    if (index === 0 && el) {
      if (el.paused) {
        // Paused on (or finished) the first track: the URL does not change, so
        // the trackSrc effect will not run and playback has to resume here.
        void el.play().catch(() => setIsPlaying(false));
      } else {
        el.pause();
      }
      return;
    }

    setQueue(buildPlaybackQueue(ayahs, surahNumber));
    setIndex(0);
  }

  async function playFollowingSurah() {
    if (!followingSurah) {
      setIsPlaying(false);
      return;
    }
    const data = await openSurah(
      followingSurah.number,
      followingSurah.englishName,
      undefined,
      { history: false }
    );
    if (!data || data.length === 0) return;
    setQueue(buildPlaybackQueue(data, followingSurah.number));
    setIndex(0);
  }

  function stopPlayback() {
    audioRef.current?.pause();
    setQueue([]);
    setIndex(null);
    setIsPlaying(false);
    setSleepMinutes(0);
  }

  function toggleTafsirExpanded(globalNumber: number) {
    setExpandedTafsir((previous) => {
      const next = new Set(previous);
      if (next.has(globalNumber)) next.delete(globalNumber);
      else next.add(globalNumber);
      return next;
    });
  }

  function bookmarkAyah(ayah: Ayah) {
    if (!selected) return;
    toggleBookmark({
      surah: selected.number,
      surahName: selected.englishName,
      numberInSurah: ayah.numberInSurah,
      globalNumber: ayah.globalNumber,
      arabic: ayah.arabic,
      translation: ayah.translation,
    });
  }

  const surahPosition = selected
    ? surahs.findIndex((surah) => surah.number === selected.number)
    : -1;
  const previousSurah = surahPosition > 0 ? surahs[surahPosition - 1] : null;
  const followingSurah =
    surahPosition >= 0 && surahPosition < surahs.length - 1
      ? surahs[surahPosition + 1]
      : null;

  const changeReaderPage = useCallback(
    (index: number) => {
      const target =
        readerPages[Math.min(Math.max(index, 0), readerPages.length - 1)];
      if (!target) return;
      setReaderPage(target.page);
      const firstAyah = target.ayahs[0]?.numberInSurah;
      if (firstAyah !== undefined && surahNumber !== null) {
        window.history.replaceState(
          null,
          "",
          surahHash(surahNumber, firstAyah)
        );
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [readerPages, surahNumber]
  );

  // PageUp/PageDown follow the page controls without stealing browser keys
  // such as Alt+Left, which navigates back.
  useEffect(() => {
    if (!paginated) return;

    function handlePageKeys(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }

      const next = event.key === "PageDown";
      const previous = event.key === "PageUp";
      if (!next && !previous) return;

      event.preventDefault();
      changeReaderPage(readerPageIndex + (next ? 1 : -1));
    }

    window.addEventListener("keydown", handlePageKeys);
    return () => window.removeEventListener("keydown", handlePageKeys);
  }, [paginated, readerPageIndex, changeReaderPage]);

  function goHome() {
    setSleepMinutes(0);
    setSelected(null);
    setPanel("none");
    window.history.pushState(null, "", window.location.pathname);
  }

  return (
    <div className="app" data-player={playerOpen ? "open" : "closed"}>
      <header className="topbar">
        <div className="topbar-left">
          <button
            className="brand"
            onClick={goHome}
            aria-label={t("home.allSurahs")}
          >
            <span className="brand-mark" aria-hidden="true">
              ۞
            </span>
            <h1>{t("app.title")}</h1>
          </button>
          {selected && (
            <button className="current-surah" onClick={goHome}>
              <span dir="auto">
                {formatDigits(selected.number, locale)}. {selectedDisplayName}
              </span>
              <span aria-hidden="true">⌄</span>
            </button>
          )}
        </div>

        {selected && (
          <p className="topbar-page" dir="auto">
            {t("reader.page", {
              surah: selectedDisplayName,
              count: formatDigits(selected.numberOfAyahs, locale),
            })}
          </p>
        )}

        <div className="topbar-actions">
          <button
            className={panel === "prayer" ? "nav-btn active" : "nav-btn"}
            onClick={() => setPanel(panel === "prayer" ? "none" : "prayer")}
          >
            {t("nav.prayer")}
          </button>
          <button
            className={panel === "bookmarks" ? "nav-btn active" : "nav-btn"}
            onClick={() =>
              setPanel(panel === "bookmarks" ? "none" : "bookmarks")
            }
          >
            {t("nav.bookmarks")} ({bookmarks.length})
          </button>
          <button
            className={panel === "duas" ? "nav-btn active" : "nav-btn"}
            onClick={() => setPanel(panel === "duas" ? "none" : "duas")}
          >
            {t("nav.duas")}
          </button>
          <button
            className={
              panel === "video"
                ? "nav-btn video-nav active"
                : "nav-btn video-nav"
            }
            onClick={() => setPanel(panel === "video" ? "none" : "video")}
          >
            {t("nav.video")}
          </button>
          <button
            className={panel === "more" ? "nav-btn active" : "nav-btn"}
            onClick={() => setPanel(panel === "more" ? "none" : "more")}
          >
            {t("nav.more")}
          </button>
          <button
            className="icon-toggle"
            onClick={() => setPanel(panel === "search" ? "none" : "search")}
            aria-label={t("search.title")}
            title={t("search.title")}
          >
            ⌕
          </button>
          <label className="locale-select">
            <span className="sr-only">{t("nav.language")}</span>
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              aria-label={t("nav.language")}
            >
              <option value="en">English</option>
              <option value="ur">اردو</option>
              <option value="ar">العربية</option>
            </select>
          </label>
          <button
            className="icon-toggle"
            onClick={toggleTheme}
            aria-label={
              isDarkTheme(theme) ? t("theme.toLight") : t("theme.toDark")
            }
            title={isDarkTheme(theme) ? t("theme.toLight") : t("theme.toDark")}
          >
            {isDarkTheme(theme) ? "☀" : "☾"}
          </button>
        </div>
      </header>

      <div className="layout">
        <main className="content">
          {panel === "video" && (
            <Suspense
              fallback={
                <p className="muted video-loading">{t("video.opening")}</p>
              }
            >
              <ErrorBoundary>
                <VideoCreator
                  surahs={surahs}
                  onClose={() => setPanel("none")}
                  readerTheme={theme}
                  readerBackground={background}
                  readerBorder={borderStyle}
                  readerFontSize={fontSize.size}
                  readerReadingStyle={readingStyle.style}
                  readerTranslationVisible={translation.visible}
                  readerTranslationLanguage={translationLang.language}
                />
              </ErrorBoundary>
            </Suspense>
          )}

          {panel === "prayer" && (
            <PrayerTimes onClose={() => setPanel("none")} alerts={alerts} />
          )}

          {panel === "duas" && <DuasPanel onClose={() => setPanel("none")} />}

          {panel === "more" && (
            <MorePanel
              onClose={() => setPanel("none")}
              theme={theme}
              setTheme={setTheme}
            />
          )}

          {panel === "bookmarks" && (
            <BookmarksPanel
              bookmarks={bookmarks}
              onOpen={openSurah}
              onRemove={removeBookmark}
              onClose={() => setPanel("none")}
            />
          )}
          {panel === "search" && (
            <SearchPanel
              state={searchState}
              onOpen={openSurah}
              onClose={() => setPanel("none")}
            />
          )}
          {panel === "none" && (
            <>
              {!selected && !ayahsLoading && (
                <div className="home">
                  <section className="hero">
                    <p className="hero-calligraphy" dir="rtl" lang="ar">
                      ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ
                    </p>
                  </section>

                  <HomeDashboard
                    lastRead={lastRead}
                    surahs={surahs}
                    recent={recent}
                    bookmarks={bookmarks.length}
                    onOpenSurah={openSurah}
                    onOpenPanel={(next) => setPanel(next)}
                    dailyGoal={dailyGoal}
                    setDailyGoal={setDailyGoal}
                    goalProgress={goalProgress}
                    theme={theme}
                    setTheme={setTheme}
                    borderStyle={borderStyle}
                    setBorderStyle={setBorderStyle}
                    background={background}
                    setBackground={setBackground}
                  />

                  <SurahLibrary
                    surahs={surahs}
                    surahsError={surahsError}
                    juzStarts={juzStarts}
                    juzLoading={juzLoading}
                    juzFailed={juzFailed}
                    onLoadJuz={loadJuz}
                    onOpenSurah={openSurah}
                  />
                </div>
              )}

              {selected && (
                <SurahHeader
                  selected={selected}
                  juzFrom={surahJuzFrom}
                  juzTo={surahJuzTo}
                  pageFrom={surahPageFrom}
                  pageTo={surahPageTo}
                  sajdaCount={surahSajdaCount}
                  offlineCopy={offlineCopy}
                  ayahCount={ayahs.length}
                  surahPlaying={current !== null && isPlaying}
                  onPlaySurah={playSurah}
                  translationVisible={translation.visible}
                  onToggleTranslation={translation.toggle}
                  translationLanguage={translationLang.language}
                  onTranslationLanguageChange={translationLang.setLanguage}
                  showTafsir={showTafsir}
                  onToggleTafsir={() => setShowTafsir((value) => !value)}
                  tafsirId={tafsirId}
                  onTafsirChange={(id) => {
                    setTafsirId(id);
                    setTafsir(null);
                    setTafsirError(null);
                    setExpandedTafsir(new Set());
                  }}
                  theme={theme}
                  onThemeChange={setTheme}
                  borderStyle={borderStyle}
                  onBorderChange={setBorderStyle}
                  background={background}
                  onBackgroundChange={setBackground}
                  fontSize={fontSize}
                  readingStyle={readingStyle.style}
                  onReadingStyleChange={readingStyle.setStyle}
                  reciter={reciter}
                  onReciterChange={setReciter}
                />
              )}

              {ayahsLoading && <p className="muted">{t("surah.loading")}</p>}
              {ayahsError && <p className="error">{t(ayahsError)}</p>}

              <ReaderPager
                sticky
                selected={selected}
                pages={readerPages}
                pageIndex={readerPageIndex}
                onChange={changeReaderPage}
              />

              {selected &&
                hasSeparateBasmala(selected.number) &&
                ayahs.length > 0 &&
                (!paginated || readerPageIndex === 0) && (
                  <p
                    className={
                      translation.visible ? "basmala" : "basmala mushaf"
                    }
                    dir="rtl"
                    lang="ar"
                  >
                    {BASMALA}
                  </p>
                )}

              <ul
                key={`${selected?.number ?? 0}-${activeReaderPage?.page ?? "surah"}`}
                data-page-footer={
                  activeReaderPage
                    ? t("reader.pageFooter", {
                        page: formatDigits(activeReaderPage.page, locale),
                        juz: formatDigits(
                          activeReaderPage.ayahs[0]?.juz ?? 0,
                          locale
                        ),
                      })
                    : undefined
                }
                className={`${
                  translation.visible ? "ayah-list" : "ayah-list arabic-only"
                }${selected?.number === 1 ? " surah-fatiha" : ""}`}
              >
                {shownAyahs.map((ayah) => (
                  <AyahCard
                    key={ayah.globalNumber}
                    ayah={ayah}
                    surahNumber={surahNumber ?? 0}
                    marker={ayahMarkerByGlobal.get(ayah.globalNumber)}
                    showArabicMarkers={!translation.visible}
                    isCurrent={current?.globalNumber === ayah.globalNumber}
                    isPlaying={isPlaying}
                    bookmarked={isBookmarked(ayah.globalNumber)}
                    translationLanguage={translationLang.language}
                    tafsir={{
                      visible: showTafsir,
                      text: tafsir?.[ayah.numberInSurah],
                      loading: tafsirLoading,
                      error: tafsirError,
                      sourceLabel: tafsirSourceLabel(tafsirSource, t),
                      language: tafsirSource.language,
                      expanded: expandedTafsir.has(ayah.globalNumber),
                      onToggle: () => toggleTafsirExpanded(ayah.globalNumber),
                    }}
                    playAyah={() => playAyah(ayah)}
                    bookmarkAyah={() => bookmarkAyah(ayah)}
                    copyAyah={() => void copyVerse(ayah)}
                    shareAyah={() => void shareVerse(ayah)}
                  />
                ))}
              </ul>

              <ReaderPager
                sticky={false}
                selected={selected}
                pages={readerPages}
                pageIndex={readerPageIndex}
                onChange={changeReaderPage}
              />

              {selected && (
                <nav className="surah-nav" aria-label={t("reader.surahNav")}>
                  <button
                    className="pill-btn"
                    disabled={!previousSurah}
                    onClick={() =>
                      previousSurah &&
                      openSurah(previousSurah.number, previousSurah.englishName)
                    }
                  >
                    <span className="nav-arrow" aria-hidden="true">
                      ←
                    </span>{" "}
                    {t("reader.prevSurah")}
                    {previousSurah
                      ? ` · ${locale === "ur" ? (SURAH_NAMES_UR[previousSurah.number] ?? previousSurah.englishName) : previousSurah.englishName}`
                      : ""}
                  </button>
                  <button
                    className="pill-btn"
                    disabled={!followingSurah}
                    onClick={() =>
                      followingSurah &&
                      openSurah(
                        followingSurah.number,
                        followingSurah.englishName
                      )
                    }
                  >
                    {t("reader.nextSurah")}
                    {followingSurah
                      ? ` · ${locale === "ur" ? (SURAH_NAMES_UR[followingSurah.number] ?? followingSurah.englishName) : followingSurah.englishName}`
                      : ""}{" "}
                    <span className="nav-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                </nav>
              )}
            </>
          )}
        </main>
      </div>

      {updateReady && (
        <div className="update-banner" role="status">
          <span>{t("update.ready")}</span>
          <button
            className="pill-btn primary"
            onClick={() => void applyUpdate()}
          >
            {t("update.reload")}
          </button>
          <button onClick={() => setUpdateReady(false)}>
            {t("update.later")}
          </button>
        </div>
      )}

      {alerts.activeAlert && (
        <div className="alert-banner" role="status">
          <div>
            <strong>{prayerLabel(alerts.activeAlert.prayer, t)}</strong>
            <span className="alert-time"> — {alerts.activeAlert.time}</span>
            <p className="muted small">{t("alert.time")}</p>
          </div>
          <button onClick={alerts.dismissAlert}>{t("alert.dismiss")}</button>
        </div>
      )}

      {copiedAyah !== null && (
        <div className="verse-toast" role="status">
          <span className="verse-toast-icon" aria-hidden="true">
            ✓
          </span>
          <span>
            {t("ayah.copied")}{" "}
            {surahNumber !== null && (
              <span className="verse-toast-ref">
                {formatDigits(surahNumber, locale)}:
                {formatDigits(copiedAyah, locale)}
              </span>
            )}
          </span>
        </div>
      )}

      <nav className="mobile-nav" aria-label={t("nav.mobileAria")}>
        <button
          type="button"
          className={panel === "prayer" ? "active" : undefined}
          aria-current={panel === "prayer" ? "page" : undefined}
          onClick={() => setPanel(panel === "prayer" ? "none" : "prayer")}
        >
          <span className="mobile-nav-icon" aria-hidden="true">
            ☾
          </span>
          {t("nav.prayerShort")}
        </button>
        <button
          type="button"
          className={panel === "duas" ? "active" : undefined}
          aria-current={panel === "duas" ? "page" : undefined}
          onClick={() => setPanel(panel === "duas" ? "none" : "duas")}
        >
          <span className="mobile-nav-icon" aria-hidden="true">
            ۞
          </span>
          {t("nav.duasShort")}
        </button>
        <button
          type="button"
          className={panel === "bookmarks" ? "active" : undefined}
          aria-current={panel === "bookmarks" ? "page" : undefined}
          onClick={() =>
            setPanel(panel === "bookmarks" ? "none" : "bookmarks")
          }
        >
          <span className="mobile-nav-icon" aria-hidden="true">
            ★
          </span>
          {t("nav.bookmarksShort")}
        </button>
        <button
          type="button"
          className={panel === "more" ? "active" : undefined}
          aria-current={panel === "more" ? "page" : undefined}
          onClick={() => setPanel(panel === "more" ? "none" : "more")}
        >
          <span className="mobile-nav-icon" aria-hidden="true">
            ⋯
          </span>
          {t("nav.moreShort")}
        </button>
      </nav>

      {trackSrc && current && (
        <PlayerBar
          barRef={playerBarRef}
          audioRef={audioRef}
          ayah={current}
          surahName={selected?.englishName ?? null}
          index={index}
          queueLength={queue.length}
          isPlaying={isPlaying}
          repeat={repeat}
          rate={rate}
          sleepMinutes={sleepMinutes}
          error={audioError}
          onPlayStateChange={handlePlayStateChange}
          onAudioError={handleAudioError}
          onEnded={handleAudioEnded}
          onSkip={skipAyah}
          onRepeatChange={setRepeat}
          onRateChange={setRate}
          onSleepChange={setSleepMinutes}
          onStop={stopPlayback}
        />
      )}
    </div>
  );
}
