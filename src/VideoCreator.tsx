import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Mp3AudioEncoder } from "./mp3Encoder";
import {
  RECITERS,
  fetchSurahAyahs,
  hasSeparateBasmala,
  type Ayah,
  type Reciter,
  type SurahMeta,
} from "./quranApi";
import { useLocale } from "./i18n";
import {
  BACKGROUND_STYLES,
  BORDER_STYLES,
  type BackgroundStyle,
  type BorderStyle,
  type ReadingStyle,
  type Theme,
  type TranslationLanguage,
} from "./useSettings";
import {
  createSilentAudioUrl,
  drawReaderFrame,
  drawTitleCard,
  fadeSurahTransition,
  getAyahRange,
  getCanvasBackground,
  getRecordingAudioUrl,
  getVideoDimensions,
  type AyahRange,
  type ExportFormat,
  type Layout,
  type Resolution,
  type SelectedSurah,
  type SurahTransition,
  type TextAlignment,
  type TranslationStyle,
  type VideoBackground,
  type VideoStatus,
} from "./videoCanvas";

interface Props {
  surahs: SurahMeta[];
  onClose: () => void;
  readerTheme?: Theme;
  readerBackground?: BackgroundStyle;
  readerBorder?: BorderStyle;
  readerFontSize?: number;
  readerReadingStyle?: ReadingStyle;
  readerTranslationVisible?: boolean;
  readerTranslationLanguage?: TranslationLanguage;
}

export default function VideoCreator({
  surahs,
  onClose,
  readerTheme = "dark",
  readerBackground = "plain",
  readerBorder = "classic",
  readerFontSize = 1.9,
  readerReadingStyle = "classic",
  readerTranslationVisible = true,
  readerTranslationLanguage = "en",
}: Props) {
  const { t, locale } = useLocale();
  const [selectedSurahs, setSelectedSurahs] = useState<number[]>([]);
  const [surahRanges, setSurahRanges] = useState<Record<number, AyahRange>>({});
  const [filter, setFilter] = useState("");
  const [reciterSlug, setReciterSlug] = useState(RECITERS[0].slug);
  const [speed, setSpeed] = useState(1);
  const [layout, setLayout] = useState<Layout>("landscape");
  const [resolution, setResolution] = useState<Resolution>("hd");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("video");
  const [background, setBackground] = useState<VideoBackground>("reader");
  const [videoPattern, setVideoPattern] =
    useState<BackgroundStyle>(readerBackground);
  const [videoBorder, setVideoBorder] = useState<BorderStyle>(readerBorder);
  const [arabicSize, setArabicSize] = useState(() =>
    Math.max(52, Math.round((readerFontSize * 28) / 4) * 4)
  );
  const [translationSize, setTranslationSize] = useState(32);
  const [showTranslation, setShowTranslation] = useState(
    readerTranslationVisible
  );
  const [showReference, setShowReference] = useState(true);
  const [translationLanguage, setTranslationLanguage] =
    useState<TranslationLanguage>(readerTranslationLanguage);
  const [textAlignment, setTextAlignment] = useState<TextAlignment>("center");
  const [translationStyle, setTranslationStyle] =
    useState<TranslationStyle>("sans");
  const [introTitle, setIntroTitle] = useState("");
  const [outroTitle, setOutroTitle] = useState("");
  const [watermarkText, setWatermarkText] = useState("");
  const [transition, setTransition] = useState<SurahTransition>("cut");
  const [status, setStatus] = useState<VideoStatus>("idle");
  const [previewPaused, setPreviewPaused] = useState(false);
  const [previewPosition, setPreviewPosition] = useState(0);
  const [previewTitleCardPlaying, setPreviewTitleCardPlaying] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState("quran-video.webm");
  const [previewData, setPreviewData] = useState<{
    surahNumber: number;
    ayahNumber: number;
    ayah: Ayah;
    pageAyahs: Ayah[];
  } | null>(null);
  const [previewErrorFor, setPreviewErrorFor] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const stopAfterVerseRef = useRef(false);
  const discardRecordingRef = useRef(false);
  const previewStopRef = useRef(false);
  const previewSeekRef = useRef<number | null>(null);
  const previewPausedRef = useRef(false);
  const finishPreviewAudioRef = useRef<
    ((result: "seek" | "stop") => void) | null
  >(null);
  const resumePreviewWaitRef = useRef<(() => void) | null>(null);
  const silenceUrlRef = useRef<string | null>(null);
  const previewTitleCardPlayingRef = useRef(false);
  const surahAyahsRef = useRef(new Map<number, Promise<Ayah[]>>());

  useEffect(() => {
    if (!videoUrl) return;
    return () => URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  useEffect(
    () => () => {
      discardRecordingRef.current = true;
      stopAfterVerseRef.current = true;
      previewStopRef.current = true;
      resumePreviewWaitRef.current?.();
      finishPreviewAudioRef.current?.("stop");
      audioRef.current?.pause();
      if (silenceUrlRef.current) URL.revokeObjectURL(silenceUrlRef.current);
      if (recorderRef.current?.state === "recording")
        recorderRef.current.stop();
      const audioContext = audioContextRef.current;
      if (audioContext && audioContext.state !== "closed") {
        void audioContext.close().catch(() => undefined);
      }
    },
    []
  );

  const filteredSurahs = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase();
    return query
      ? surahs.filter((surah) =>
          `${surah.number} ${surah.name} ${surah.englishName}`
            .toLocaleLowerCase()
            .includes(query)
        )
      : surahs;
  }, [filter, surahs]);

  const loadSurah = useCallback((number: number) => {
    const saved = surahAyahsRef.current.get(number);
    if (saved) return saved;

    const request = fetchSurahAyahs(number).catch((loadError: unknown) => {
      surahAyahsRef.current.delete(number);
      throw loadError;
    });
    surahAyahsRef.current.set(number, request);
    return request;
  }, []);

  const selectedTimeline = useMemo(
    () =>
      selectedSurahs.flatMap((number) => {
        const surah = surahs.find((entry) => entry.number === number);
        if (!surah) return [];
        return [{ surah, ...getAyahRange(surah, surahRanges) }];
      }),
    [selectedSurahs, surahs, surahRanges]
  );
  const previewSurah = selectedTimeline[0]?.surah ?? null;
  const previewAyahNumber = selectedTimeline[0]?.start ?? 1;
  const previewAyah =
    previewData !== null &&
    previewSurah !== null &&
    previewData.surahNumber === previewSurah.number &&
    previewData.ayahNumber === previewAyahNumber
      ? previewData.ayah
      : null;
  const previewLoading =
    previewSurah !== null &&
    previewAyah === null &&
    previewErrorFor !== previewSurah.number;
  const previewError =
    previewSurah !== null && previewErrorFor === previewSurah.number;
  const selectedCount = useMemo(
    () =>
      selectedTimeline.reduce(
        (count, item) => count + item.end - item.start + 1,
        0
      ),
    [selectedTimeline]
  );
  useEffect(() => {
    if (!previewSurah) return;

    let cancelled = false;
    loadSurah(previewSurah.number)
      .then((ayahs) => {
        if (cancelled) return;
        if (ayahs.length === 0) {
          setPreviewErrorFor(previewSurah.number);
          return;
        }
        const firstAyah = ayahs.find(
          (ayah) => ayah.numberInSurah === previewAyahNumber
        );
        if (!firstAyah) {
          setPreviewErrorFor(previewSurah.number);
          return;
        }
        setPreviewData({
          surahNumber: previewSurah.number,
          ayahNumber: previewAyahNumber,
          ayah: firstAyah,
          pageAyahs:
            firstAyah.page === undefined
              ? [firstAyah]
              : ayahs.filter((ayah) => ayah.page === firstAyah.page),
        });
      })
      .catch(() => {
        if (!cancelled) setPreviewErrorFor(previewSurah.number);
      });

    return () => {
      cancelled = true;
    };
  }, [loadSurah, previewAyahNumber, previewSurah]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !previewAyah || !previewSurah) return;
    drawReaderFrame(canvas, previewAyah, previewSurah, {
      layout,
      resolution,
      background,
      arabicSize,
      translationSize,
      showTranslation,
      showReference,
      translationLanguage,
      readerTheme,
      videoPattern,
      videoBorder,
      readingStyle: readerReadingStyle,
      locale,
      textAlignment,
      translationStyle,
      watermarkText,
      pageAyahs: previewData?.pageAyahs,
    });
  }, [
    arabicSize,
    background,
    layout,
    locale,
    previewAyah,
    previewData?.pageAyahs,
    previewSurah,
    resolution,
    videoPattern,
    videoBorder,
    readerReadingStyle,
    readerTheme,
    showReference,
    showTranslation,
    textAlignment,
    translationStyle,
    translationLanguage,
    translationSize,
    watermarkText,
  ]);

  const busy =
    status === "loading" || status === "previewing" || status === "recording";

  function drawVideoFrame(
    canvas: HTMLCanvasElement,
    surah: SurahMeta,
    ayah: Ayah,
    basmala = false,
    pageAyahs?: Ayah[]
  ) {
    drawReaderFrame(canvas, ayah, surah, {
      layout,
      resolution,
      background,
      arabicSize,
      translationSize,
      showTranslation: !basmala && showTranslation,
      showReference: !basmala && showReference,
      translationLanguage,
      readerTheme,
      videoPattern,
      videoBorder,
      readingStyle: readerReadingStyle,
      locale,
      textAlignment,
      translationStyle,
      watermarkText,
      basmala,
      pageAyahs,
    });
  }

  function drawPreviewFrame(
    surah: SurahMeta,
    ayah: Ayah,
    basmala = false,
    pageAyahs?: Ayah[]
  ) {
    const canvas = previewCanvasRef.current;
    if (!canvas) throw new Error(t("video.previewError"));
    drawVideoFrame(canvas, surah, ayah, basmala, pageAyahs);
  }

  async function playRecordingVerse(
    audio: HTMLAudioElement,
    canvas: HTMLCanvasElement,
    surah: SurahMeta,
    ayah: Ayah,
    reciter: Reciter,
    basmala = false,
    pageAyahs?: Ayah[],
    beforePlay?: () => Promise<void>
  ) {
    drawVideoFrame(canvas, surah, ayah, basmala, pageAyahs);
    if (beforePlay) await beforePlay();
    audio.src = getRecordingAudioUrl(basmala ? 1 : ayah.globalNumber, reciter);
    audio.playbackRate = speed;
    await waitForAudio(audio);
  }

  async function startPreviewAudio(
    audio: HTMLAudioElement,
    sourceUrl: string,
    playbackRate = speed
  ): Promise<"ended" | "seek" | "stop"> {
    while (
      previewPausedRef.current &&
      !previewStopRef.current &&
      previewSeekRef.current === null
    ) {
      await new Promise<void>((resolve) => {
        resumePreviewWaitRef.current = resolve;
      });
      resumePreviewWaitRef.current = null;
    }
    if (previewStopRef.current) return "stop";
    if (previewSeekRef.current !== null) return "seek";

    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        window.clearTimeout(timer);
        audio.removeEventListener("ended", onEnded);
        audio.removeEventListener("error", onError);
        audio.removeEventListener("pause", onPause);
        finishPreviewAudioRef.current = null;
      };
      const finish = (result: "ended" | "seek" | "stop") => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };
      const fail = (failure: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(failure);
      };
      const onEnded = () => finish("ended");
      const onError = () =>
        fail(
          new Error("A recitation could not be loaded from the audio source.")
        );
      const onPause = () => {
        if (previewStopRef.current) finish("stop");
        else if (previewSeekRef.current !== null) finish("seek");
      };
      const timer = window.setTimeout(
        () =>
          fail(
            new Error(
              "A recitation took too long to load. Check your connection and try again."
            )
          ),
        120_000
      );
      audio.addEventListener("ended", onEnded, { once: true });
      audio.addEventListener("error", onError, { once: true });
      audio.addEventListener("pause", onPause);
      finishPreviewAudioRef.current = (result) => finish(result);
      audio.playbackRate = playbackRate;
      audio.src = sourceUrl;
      void audio.play().catch((playError: unknown) => {
        fail(
          playError instanceof Error
            ? playError
            : new Error("Audio playback could not start.")
        );
      });
    });
  }

  function seekPreview(position: number) {
    if (previewTitleCardPlayingRef.current) return;
    const nextPosition = Math.max(
      0,
      Math.min(selectedCount - 1, Math.floor(position))
    );
    setPreviewPosition(nextPosition);
    if (status !== "previewing") return;
    previewSeekRef.current = nextPosition;
    previewPausedRef.current = false;
    setPreviewPaused(false);
    resumePreviewWaitRef.current?.();
    finishPreviewAudioRef.current?.("seek");
    audioRef.current?.pause();
  }

  function stopPreview() {
    previewStopRef.current = true;
    previewPausedRef.current = false;
    resumePreviewWaitRef.current?.();
    finishPreviewAudioRef.current?.("stop");
    audioRef.current?.pause();
  }

  function getSilentAudioUrl() {
    if (!silenceUrlRef.current) silenceUrlRef.current = createSilentAudioUrl();
    return silenceUrlRef.current;
  }

  function drawPreviewTitleCard(title: string) {
    const canvas = previewCanvasRef.current;
    if (!canvas) throw new Error(t("video.previewError"));
    drawTitleCard(canvas, title, {
      layout,
      resolution,
      background,
      readerTheme,
      videoPattern,
      videoBorder,
      watermarkText,
      locale,
    });
  }

  async function playPreviewVerse(
    audio: HTMLAudioElement,
    surah: SurahMeta,
    ayah: Ayah,
    reciter: Reciter,
    basmala = false,
    beforePlay?: () => Promise<void>
  ): Promise<"ended" | "seek" | "stop"> {
    const surahAyahs = await loadSurah(surah.number);
    const pageAyahs =
      ayah.page === undefined
        ? [ayah]
        : surahAyahs.filter((entry) => entry.page === ayah.page);
    drawPreviewFrame(surah, ayah, basmala, pageAyahs);
    if (beforePlay) await beforePlay();
    return startPreviewAudio(
      audio,
      getRecordingAudioUrl(basmala ? 1 : ayah.globalNumber, reciter),
      speed
    );
  }

  async function playPreview() {
    if (status === "previewing") {
      const audio = audioRef.current;
      if (!audio) return;
      if (previewPausedRef.current) {
        previewPausedRef.current = false;
        setPreviewPaused(false);
        resumePreviewWaitRef.current?.();
        if (audio.src && !audio.ended) {
          void audio.play().catch((playError: unknown) => {
            setError(
              playError instanceof Error ? playError.message : t("video.error")
            );
            stopPreview();
          });
        }
      } else {
        previewPausedRef.current = true;
        setPreviewPaused(true);
        audio.pause();
      }
      return;
    }

    const audio = audioRef.current;
    const firstItem = selectedTimeline[0];
    if (
      !audio ||
      !firstItem ||
      !previewAyah ||
      status === "recording" ||
      status === "loading"
    )
      return;

    const reciter =
      RECITERS.find((item) => item.slug === reciterSlug) ?? RECITERS[0];
    const beginsWithBasmala =
      firstItem.start === 1 && hasSeparateBasmala(firstItem.surah.number);
    previewStopRef.current = false;
    previewSeekRef.current = null;
    previewPausedRef.current = false;
    discardRecordingRef.current = false;
    setPreviewPaused(false);
    setPreviewPosition(0);
    setProgress({ done: 0, total: selectedCount });
    setError(null);
    setStatus("previewing");
    previewTitleCardPlayingRef.current = false;
    setPreviewTitleCardPlaying(false);
    audio.crossOrigin = "anonymous";

    try {
      let targetPosition = 0;
      let firstBasmalaPlayed = false;
      if (introTitle.trim()) {
        drawPreviewTitleCard(introTitle.trim());
        previewTitleCardPlayingRef.current = true;
        setPreviewTitleCardPlaying(true);
        const introResult = await startPreviewAudio(
          audio,
          getSilentAudioUrl(),
          1
        );
        previewTitleCardPlayingRef.current = false;
        setPreviewTitleCardPlaying(false);
        if (introResult === "stop" || previewStopRef.current) return;
      } else {
        const firstResult = await playPreviewVerse(
          audio,
          firstItem.surah,
          previewAyah,
          reciter,
          beginsWithBasmala
        );
        if (firstResult === "stop" || previewStopRef.current) return;
        firstBasmalaPlayed = beginsWithBasmala && firstResult === "ended";
        targetPosition = beginsWithBasmala ? 0 : 1;
        if (firstResult === "seek" || previewSeekRef.current !== null) {
          targetPosition = previewSeekRef.current ?? 0;
          previewSeekRef.current = null;
        } else {
          setProgress({ done: targetPosition, total: selectedCount });
        }
      }

      while (targetPosition < selectedCount && !previewStopRef.current) {
        if (previewSeekRef.current !== null) {
          targetPosition = previewSeekRef.current;
          previewSeekRef.current = null;
        }
        const rangePosition = targetPosition;
        let selectedItem: SelectedSurah | undefined;
        let selectedItemIndex = 0;
        let itemOffset = 0;
        let remainingPosition = rangePosition;
        for (let index = 0; index < selectedTimeline.length; index += 1) {
          const item = selectedTimeline[index];
          const itemLength = item.end - item.start + 1;
          if (remainingPosition < itemLength) {
            selectedItem = item;
            selectedItemIndex = index;
            itemOffset = remainingPosition;
            break;
          }
          remainingPosition -= itemLength;
        }
        if (!selectedItem) break;
        const ayahNumber = selectedItem.start + itemOffset;
        const ayahs = await loadSurah(selectedItem.surah.number);
        if (previewStopRef.current) break;
        if (previewSeekRef.current !== null) {
          targetPosition = previewSeekRef.current;
          previewSeekRef.current = null;
          continue;
        }
        const ayah = ayahs.find((entry) => entry.numberInSurah === ayahNumber);
        if (!ayah) throw new Error(t("video.error"));

        let needsTransition =
          transition === "fade" &&
          selectedItemIndex > 0 &&
          ayah.numberInSurah === selectedItem.start;
        const transitionColor = getCanvasBackground(background, readerTheme);
        const previewCanvas = previewCanvasRef.current;
        if (needsTransition && previewCanvas) {
          await fadeSurahTransition(previewCanvas, transitionColor, false);
        }

        if (
          selectedItem.start === 1 &&
          ayah.numberInSurah === 1 &&
          hasSeparateBasmala(selectedItem.surah.number)
        ) {
          if (firstBasmalaPlayed) {
            firstBasmalaPlayed = false;
          } else {
            if (needsTransition && previewCanvas) {
              await fadeSurahTransition(previewCanvas, transitionColor, false);
            }
            const basmalaResult = await playPreviewVerse(
              audio,
              selectedItem.surah,
              ayah,
              reciter,
              true,
              needsTransition && previewCanvas
                ? () =>
                    fadeSurahTransition(previewCanvas, transitionColor, true)
                : undefined
            );
            if (basmalaResult === "stop" || previewStopRef.current) break;
            if (basmalaResult === "seek" || previewSeekRef.current !== null) {
              targetPosition = previewSeekRef.current ?? targetPosition;
              previewSeekRef.current = null;
              continue;
            }
            if (needsTransition && previewCanvas) needsTransition = false;
          }
        }

        setPreviewPosition(rangePosition);
        const verseResult = await playPreviewVerse(
          audio,
          selectedItem.surah,
          ayah,
          reciter,
          false,
          needsTransition && previewCanvas
            ? () => fadeSurahTransition(previewCanvas, transitionColor, true)
            : undefined
        );
        if (needsTransition && previewCanvas) needsTransition = false;
        if (verseResult === "stop" || previewStopRef.current) break;
        if (verseResult === "seek" || previewSeekRef.current !== null) {
          targetPosition = previewSeekRef.current ?? targetPosition;
          previewSeekRef.current = null;
          continue;
        }
        targetPosition = rangePosition + 1;
        setProgress({ done: targetPosition, total: selectedCount });
      }
      if (
        !previewStopRef.current &&
        targetPosition >= selectedCount &&
        outroTitle.trim()
      ) {
        drawPreviewTitleCard(outroTitle.trim());
        previewTitleCardPlayingRef.current = true;
        setPreviewTitleCardPlaying(true);
        await startPreviewAudio(audio, getSilentAudioUrl(), 1);
      }
    } catch (previewFailure: unknown) {
      if (!previewStopRef.current) {
        setError(
          previewFailure instanceof Error
            ? previewFailure.message
            : t("video.error")
        );
      }
    } finally {
      previewTitleCardPlayingRef.current = false;
      setPreviewTitleCardPlaying(false);
      previewPausedRef.current = false;
      setPreviewPaused(false);
      setStatus(videoUrl ? "done" : "idle");
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
  }

  function toggleSurah(number: number) {
    setPreviewErrorFor(null);
    setSelectedSurahs((current) =>
      current.includes(number)
        ? current.filter((entry) => entry !== number)
        : [...current, number]
    );
    setVideoUrl(null);
  }

  function updateSurahRange(
    number: number,
    field: keyof AyahRange,
    value: number
  ) {
    const surah = surahs.find((entry) => entry.number === number);
    if (!surah) return;
    const current = getAyahRange(surah, surahRanges);
    const nextValue = Math.max(1, Math.min(surah.numberOfAyahs, value));
    const updated =
      field === "start"
        ? { ...current, start: Math.min(nextValue, current.end) }
        : { ...current, end: Math.max(nextValue, current.start) };
    setSurahRanges((ranges) => ({ ...ranges, [number]: updated }));
  }

  function moveSurah(number: number, direction: -1 | 1) {
    setSelectedSurahs((current) => {
      const index = current.indexOf(number);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length)
        return current;
      const updated = [...current];
      [updated[index], updated[nextIndex]] = [
        updated[nextIndex],
        updated[index],
      ];
      return updated;
    });
  }

  async function waitForAudio(audio: HTMLAudioElement) {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        cleanup();
        reject(
          new Error(
            "A recitation took too long to load. Check your connection and try again."
          )
        );
      }, 120_000);
      const cleanup = () => {
        window.clearTimeout(timer);
        audio.removeEventListener("ended", onEnded);
        audio.removeEventListener("error", onError);
        audio.removeEventListener("pause", onPause);
      };
      const onEnded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(
          new Error("A recitation could not be loaded from the audio source.")
        );
      };
      const onPause = () => {
        if (!discardRecordingRef.current) return;
        cleanup();
        reject(new Error("Video creation was cancelled."));
      };
      audio.addEventListener("ended", onEnded, { once: true });
      audio.addEventListener("error", onError, { once: true });
      audio.addEventListener("pause", onPause);
      void audio.play().catch((playError: unknown) => {
        cleanup();
        reject(
          playError instanceof Error
            ? playError
            : new Error("Audio playback could not start.")
        );
      });
    });
  }

  async function createMp3() {
    if (selectedSurahs.length === 0) return;

    const audio = audioRef.current;
    const selected = selectedTimeline;
    if (selected.length === 0 || !audio) return;

    setError(null);
    setVideoUrl(null);
    setStatus("loading");
    setProgress({ done: 0, total: selectedCount });
    setFileName(
      `quran-${selected.map(({ surah }) => surah.number).join("-")}.mp3`
    );
    stopAfterVerseRef.current = false;
    discardRecordingRef.current = false;

    let processor: ScriptProcessorNode | null = null;
    let silentGain: GainNode | null = null;
    let encoder: Mp3AudioEncoder | null = null;
    const chunks: BlobPart[] = [];
    const addEncodedChunk = (chunk: Uint8Array) => {
      const buffer = new ArrayBuffer(chunk.byteLength);
      new Uint8Array(buffer).set(chunk);
      chunks.push(buffer);
    };

    try {
      const audioContext = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = audioContext;
      await audioContext.resume();
      audio.crossOrigin = "anonymous";
      if (!audioSourceRef.current) {
        const source = audioContext.createMediaElementSource(audio);
        source.connect(audioContext.destination);
        audioSourceRef.current = source;
      }
      processor = audioContext.createScriptProcessor(4096, 2, 2);
      silentGain = audioContext.createGain();
      silentGain.gain.value = 0;
      audioSourceRef.current.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioContext.destination);
      const { Mp3AudioEncoder: Mp3EncoderClass } = await import("./mp3Encoder");
      encoder = new Mp3EncoderClass();
      setStatus("recording");
      let done = 0;

      const appendAyahAudio = async (globalNumber: number) => {
        const leftBlocks: Float32Array[] = [];
        const rightBlocks: Float32Array[] = [];
        if (!processor) throw new Error(t("video.audioUnsupported"));
        processor.onaudioprocess = (event) => {
          if (discardRecordingRef.current) return;
          const input = event.inputBuffer;
          const left = input.getChannelData(0);
          leftBlocks.push(left.slice());
          rightBlocks.push(
            input.numberOfChannels > 1
              ? input.getChannelData(1).slice()
              : left.slice()
          );
        };
        audio.src = getRecordingAudioUrl(
          globalNumber,
          RECITERS.find((item) => item.slug === reciterSlug) ?? RECITERS[0]
        );
        audio.playbackRate = speed;
        audio.load();
        await waitForAudio(audio);
        processor.onaudioprocess = null;
        if (discardRecordingRef.current) return false;

        const sampleCount = leftBlocks.reduce(
          (sum, block) => sum + block.length,
          0
        );
        if (sampleCount === 0) {
          throw new Error(
            "The browser could not capture audio samples for MP3 export."
          );
        }
        const left = new Float32Array(sampleCount);
        const right = new Float32Array(sampleCount);
        let offset = 0;
        for (const block of leftBlocks) {
          left.set(block, offset);
          offset += block.length;
        }
        offset = 0;
        for (const block of rightBlocks) {
          right.set(block, offset);
          offset += block.length;
        }
        const audioBuffer = {
          length: sampleCount,
          numberOfChannels: 2,
          sampleRate: audioContext.sampleRate,
          getChannelData: (channel: number) => (channel === 0 ? left : right),
        };
        const encodedChunks = await encoder!.append(audioBuffer, 1);
        if (discardRecordingRef.current) return false;
        encodedChunks.forEach(addEncodedChunk);
        return true;
      };

      for (const item of selected) {
        const { surah, start, end } = item;
        const ayahs = await loadSurah(surah.number);
        if (discardRecordingRef.current) break;

        for (const ayah of ayahs) {
          if (ayah.numberInSurah < start || ayah.numberInSurah > end) continue;

          if (
            start === 1 &&
            ayah.numberInSurah === 1 &&
            hasSeparateBasmala(surah.number)
          ) {
            const basmalaAdded = await appendAyahAudio(1);
            if (!basmalaAdded) break;
          }

          const ayahAdded = await appendAyahAudio(ayah.globalNumber);
          if (!ayahAdded) break;
          done += 1;
          setProgress({ done, total: selectedCount });
          if (stopAfterVerseRef.current) break;
        }
        if (discardRecordingRef.current || stopAfterVerseRef.current) break;
      }

      if (discardRecordingRef.current) return;
      const finalChunk = encoder.finish();
      if (finalChunk) addEncodedChunk(finalChunk);
      if (chunks.length === 0) throw new Error(t("video.empty"));

      setVideoUrl(
        URL.createObjectURL(new Blob(chunks, { type: "audio/mpeg" }))
      );
      setStatus("done");
    } catch (exportError: unknown) {
      if (processor) processor.onaudioprocess = null;
      if (!discardRecordingRef.current) {
        setStatus("idle");
        setError(
          exportError instanceof Error ? exportError.message : t("video.error")
        );
      }
    } finally {
      if (processor) {
        processor.onaudioprocess = null;
        processor.disconnect();
      }
      silentGain?.disconnect();
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
  }

  async function createVideo() {
    if (exportFormat === "mp3") {
      await createMp3();
      return;
    }

    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (selectedSurahs.length === 0 || !canvas || !audio) return;
    if (!("MediaRecorder" in window) || !canvas.captureStream) {
      setError(t("video.unsupported"));
      return;
    }

    const mimeType = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ].find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      setError(t("video.unsupported"));
      return;
    }

    setError(null);
    setVideoUrl(null);
    setStatus("loading");
    stopAfterVerseRef.current = false;
    discardRecordingRef.current = false;
    const selected = selectedTimeline;
    if (selected.length === 0) {
      setStatus("idle");
      return;
    }
    const total = selectedCount;
    setProgress({ done: 0, total });
    setFileName(
      `quran-${selected.map(({ surah }) => surah.number).join("-")}${resolution === "4k" ? "-4k" : ""}.webm`
    );
    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder | null = null;
    let recorderFailure: string | null = null;
    let audioDestination: MediaStreamAudioDestinationNode | null = null;
    let videoStream: MediaStream | null = null;

    try {
      const audioContext = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = audioContext;
      if (!audioSourceRef.current) {
        const source = audioContext.createMediaElementSource(audio);
        source.connect(audioContext.destination);
        audioSourceRef.current = source;
      }
      await audioContext.resume();
      await document.fonts.load(`${arabicSize}px "Amiri Quran"`);
      if (discardRecordingRef.current) return;
      audio.crossOrigin = "anonymous";
      const reciter =
        RECITERS.find((item) => item.slug === reciterSlug) ?? RECITERS[0];
      audio.playbackRate = speed;
      const firstSurah = selected[0].surah;
      const firstSurahAyahs = await loadSurah(firstSurah.number);
      if (discardRecordingRef.current) return;
      const firstAyah = firstSurahAyahs.find(
        (ayah) => ayah.numberInSurah === selected[0].start
      );
      if (!firstAyah) throw new Error(t("video.error"));
      const needsBasmala =
        selected[0].start === 1 && hasSeparateBasmala(firstSurah.number);
      audio.src = getRecordingAudioUrl(
        needsBasmala ? 1 : firstAyah.globalNumber,
        reciter
      );
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          cleanup();
          reject(new Error(t("video.audioUnsupported")));
        }, 20_000);
        const cleanup = () => {
          window.clearTimeout(timer);
          audio.removeEventListener("canplay", onReady);
          audio.removeEventListener("error", onError);
          audio.removeEventListener("pause", onPause);
        };
        const onReady = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(
            new Error("The recitation could not be prepared for recording.")
          );
        };
        const onPause = () => {
          if (!discardRecordingRef.current) return;
          cleanup();
          reject(new Error("Video creation was cancelled."));
        };
        audio.addEventListener("canplay", onReady, { once: true });
        audio.addEventListener("error", onError, { once: true });
        audio.addEventListener("pause", onPause);
        audio.load();
      });
      if (discardRecordingRef.current) return;

      if (introTitle.trim()) {
        drawTitleCard(canvas, introTitle.trim(), {
          layout,
          resolution,
          background,
          readerTheme,
          watermarkText,
          locale,
          videoPattern,
          videoBorder,
        });
      } else {
        const firstPageAyahs =
          firstAyah.page === undefined
            ? [firstAyah]
            : firstSurahAyahs.filter((ayah) => ayah.page === firstAyah.page);
        drawVideoFrame(
          canvas,
          firstSurah,
          firstAyah,
          needsBasmala,
          firstPageAyahs
        );
      }
      const source = audioSourceRef.current;
      if (!source) throw new Error(t("video.audioUnsupported"));
      audioDestination = audioContext.createMediaStreamDestination();
      source.connect(audioDestination);
      const audioTracks = audioDestination.stream.getAudioTracks();
      if (audioTracks.length === 0) {
        audioDestination.stream.getTracks().forEach((track) => track.stop());
        throw new Error(t("video.audioUnsupported"));
      }
      videoStream = canvas.captureStream(30);
      audioTracks.forEach((track) => videoStream?.addTrack(track));

      const recordingStream = videoStream;
      recorder = new MediaRecorder(recordingStream, {
        mimeType,
        videoBitsPerSecond: resolution === "4k" ? 32_000_000 : 8_000_000,
      });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        recorderFailure = t("video.recorderError");
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        if (discardRecordingRef.current) {
          setStatus("idle");
        } else if (blob.size > 0) {
          setVideoUrl(URL.createObjectURL(blob));
          setStatus("done");
        } else {
          setStatus("idle");
          setError(recorderFailure ?? t("video.empty"));
        }
        recordingStream.getTracks().forEach((track) => track.stop());
        if (audioDestination) source.disconnect(audioDestination);
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      };
      recorder.start(1000);
      setStatus("recording");

      let done = 0;
      if (introTitle.trim()) {
        audio.src = getSilentAudioUrl();
        audio.playbackRate = 1;
        audio.load();
        await waitForAudio(audio);
        if (discardRecordingRef.current) {
          recorder.stop();
          return;
        }
      }
      for (const [itemIndex, item] of selected.entries()) {
        const { surah, start, end } = item;
        let needsTransition = itemIndex > 0 && transition === "fade";
        const ayahs =
          surah.number === firstSurah.number
            ? firstSurahAyahs
            : await loadSurah(surah.number);
        if (discardRecordingRef.current) break;
        for (const ayah of ayahs) {
          if (ayah.numberInSurah < start || ayah.numberInSurah > end) continue;
          if (needsTransition) {
            await fadeSurahTransition(
              canvas,
              getCanvasBackground(background, readerTheme),
              false
            );
          }
          if (
            start === 1 &&
            ayah.numberInSurah === 1 &&
            hasSeparateBasmala(surah.number)
          ) {
            await playRecordingVerse(
              audio,
              canvas,
              surah,
              ayah,
              reciter,
              true,
              undefined,
              needsTransition
                ? () =>
                    fadeSurahTransition(
                      canvas,
                      getCanvasBackground(background, readerTheme),
                      true
                    )
                : undefined
            );
            needsTransition = false;
          }
          const pageAyahs =
            ayah.page === undefined
              ? [ayah]
              : ayahs.filter((entry) => entry.page === ayah.page);
          await playRecordingVerse(
            audio,
            canvas,
            surah,
            ayah,
            reciter,
            false,
            pageAyahs,
            needsTransition
              ? () =>
                  fadeSurahTransition(
                    canvas,
                    getCanvasBackground(background, readerTheme),
                    true
                  )
              : undefined
          );
          needsTransition = false;
          done += 1;
          setProgress({ done, total });
          if (stopAfterVerseRef.current) break;
        }
        if (stopAfterVerseRef.current) break;
      }
      if (
        !discardRecordingRef.current &&
        !stopAfterVerseRef.current &&
        done === total &&
        outroTitle.trim()
      ) {
        drawTitleCard(canvas, outroTitle.trim(), {
          layout,
          resolution,
          background,
          readerTheme,
          watermarkText,
          locale,
          videoPattern,
          videoBorder,
        });
        audio.src = getSilentAudioUrl();
        audio.playbackRate = 1;
        audio.load();
        await waitForAudio(audio);
      }
      recorder.stop();
    } catch (renderError: unknown) {
      const wasRecording = recorder?.state === "recording";
      if (wasRecording) recorder?.stop();
      else setStatus("idle");
      if (!wasRecording) {
        videoStream?.getTracks().forEach((track) => track.stop());
        audioDestination?.stream.getTracks().forEach((track) => track.stop());
        if (audioDestination && audioSourceRef.current) {
          audioSourceRef.current.disconnect(audioDestination);
        }
      }
      if (discardRecordingRef.current) return;
      setError(
        renderError instanceof Error ? renderError.message : t("video.error")
      );
    }
  }

  function closeCreator() {
    discardRecordingRef.current = true;
    stopAfterVerseRef.current = true;
    previewStopRef.current = true;
    resumePreviewWaitRef.current?.();
    finishPreviewAudioRef.current?.("stop");
    audioRef.current?.pause();
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    onClose();
  }

  function finishAfterVerse() {
    stopAfterVerseRef.current = true;
  }

  return (
    <section className="panel video-creator">
      <div className="panel-head">
        <h2>{t("video.title")}</h2>
        <button onClick={closeCreator}>{t("panel.close")}</button>
      </div>
      <p className="muted small">{t("video.intro")}</p>
      {surahs.length === 0 && (
        <p className="video-error">{t("video.noSurahs")}</p>
      )}

      <fieldset className="video-settings-grid" disabled={busy}>
        <legend className="sr-only">{t("video.settings")}</legend>
        <fieldset className="video-surah-picker">
          <legend>
            {t("video.chooseSurahs")} ({selectedSurahs.length})
          </legend>
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t("video.search")}
            aria-label={t("video.search")}
          />
          <div className="video-surah-list">
            {filteredSurahs.map((surah) => (
              <label key={surah.number}>
                <input
                  type="checkbox"
                  checked={selectedSurahs.includes(surah.number)}
                  onChange={() => toggleSurah(surah.number)}
                />
                <span>
                  {surah.number}. {surah.englishName}
                </span>
                <span className="muted">{surah.name}</span>
              </label>
            ))}
          </div>
          {selectedTimeline.length > 0 && (
            <div className="video-selected-surahs">
              <h4>{t("video.selectedOrder")}</h4>
              {selectedTimeline.map(({ surah, start, end }, index) => (
                <div className="video-selected-surah" key={surah.number}>
                  <span className="video-selected-name">
                    {index + 1}. {surah.englishName}
                  </span>
                  <div className="video-order-actions">
                    <button
                      type="button"
                      aria-label={`${t("video.moveUp")} ${surah.englishName}`}
                      disabled={index === 0}
                      onClick={() => moveSurah(surah.number, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`${t("video.moveDown")} ${surah.englishName}`}
                      disabled={index === selectedTimeline.length - 1}
                      onClick={() => moveSurah(surah.number, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label={`${t("video.removeSurah")} ${surah.englishName}`}
                      onClick={() => toggleSurah(surah.number)}
                    >
                      ×
                    </button>
                  </div>
                  <label>
                    {t("video.startAyah")}
                    <input
                      type="number"
                      min="1"
                      max={surah.numberOfAyahs}
                      value={start}
                      aria-label={`${t("video.startAyah")} ${surah.englishName}`}
                      onChange={(event) =>
                        updateSurahRange(
                          surah.number,
                          "start",
                          Number(event.target.value)
                        )
                      }
                    />
                  </label>
                  <label>
                    {t("video.endAyah")}
                    <input
                      type="number"
                      min="1"
                      max={surah.numberOfAyahs}
                      value={end}
                      aria-label={`${t("video.endAyah")} ${surah.englishName}`}
                      onChange={(event) =>
                        updateSurahRange(
                          surah.number,
                          "end",
                          Number(event.target.value)
                        )
                      }
                    />
                  </label>
                </div>
              ))}
            </div>
          )}
          <p className="muted small">
            {t("video.ayahCount", { count: selectedCount })}
          </p>
        </fieldset>

        <div className="video-options">
          <label>
            {t("video.exportFormat")}
            <select
              value={exportFormat}
              onChange={(event) => {
                setExportFormat(event.target.value as ExportFormat);
                setVideoUrl(null);
              }}
            >
              <option value="video">{t("video.exportVideo")}</option>
              <option value="mp3">{t("video.exportMp3")}</option>
            </select>
          </label>
          <label>
            {t("video.reciter")}
            <select
              value={reciterSlug}
              onChange={(event) => setReciterSlug(event.target.value)}
            >
              {RECITERS.map((reciter: Reciter) => (
                <option key={reciter.slug} value={reciter.slug}>
                  {reciter.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("video.speed")}
            <select
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
            >
              {[0.75, 0.9, 1, 1.1, 1.25].map((rate) => (
                <option key={rate} value={rate}>
                  {rate}×
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("video.layout")}
            <select
              value={layout}
              onChange={(event) => setLayout(event.target.value as Layout)}
            >
              <option value="landscape">{t("video.landscape")}</option>
              <option value="portrait">{t("video.portrait")}</option>
            </select>
          </label>
          <label>
            {t("video.resolution")}
            <select
              value={resolution}
              onChange={(event) =>
                setResolution(event.target.value as Resolution)
              }
            >
              <option value="hd">{t("video.hd")}</option>
              <option value="4k">{t("video.4k")}</option>
            </select>
          </label>
          <label>
            {t("video.background")}
            <select
              value={background}
              onChange={(event) =>
                setBackground(event.target.value as VideoBackground)
              }
            >
              <option value="reader">{t("video.bgReader")}</option>
              <option value="night">{t("video.bgNight")}</option>
              <option value="parchment">{t("video.bgParchment")}</option>
              <option value="ocean">{t("video.bgOcean")}</option>
              <option value="forest">{t("video.bgForest")}</option>
              <option value="clay">{t("video.bgClay")}</option>
            </select>
          </label>
          <label>
            {t("video.pattern")}
            <select
              value={videoPattern}
              onChange={(event) =>
                setVideoPattern(event.target.value as BackgroundStyle)
              }
            >
              {BACKGROUND_STYLES.map((style) => (
                <option key={style} value={style}>
                  {t(`background.${style}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("video.frame")}
            <select
              value={videoBorder}
              onChange={(event) =>
                setVideoBorder(event.target.value as BorderStyle)
              }
            >
              {BORDER_STYLES.map((style) => (
                <option key={style} value={style}>
                  {t(`border.${style}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("video.translationLanguage")}
            <select
              value={translationLanguage}
              onChange={(event) =>
                setTranslationLanguage(
                  event.target.value as "en" | "ur" | "both"
                )
              }
            >
              <option value="en">{t("translation.english")}</option>
              <option value="ur">{t("translation.urdu")}</option>
              <option value="both">{t("translation.both")}</option>
            </select>
          </label>
          <label>
            {t("video.textAlignment")}
            <select
              value={textAlignment}
              onChange={(event) =>
                setTextAlignment(event.target.value as TextAlignment)
              }
            >
              <option value="reader">{t("video.alignReader")}</option>
              <option value="center">{t("video.alignCenter")}</option>
              <option value="left">{t("video.alignLeft")}</option>
            </select>
          </label>
          <label>
            {t("video.translationStyle")}
            <select
              value={translationStyle}
              onChange={(event) =>
                setTranslationStyle(event.target.value as TranslationStyle)
              }
            >
              <option value="sans">{t("video.translationSans")}</option>
              <option value="serif">{t("video.translationSerif")}</option>
            </select>
          </label>
          <label>
            {t("video.transition")}
            <select
              value={transition}
              onChange={(event) =>
                setTransition(event.target.value as SurahTransition)
              }
            >
              <option value="cut">{t("video.transitionCut")}</option>
              <option value="fade">{t("video.transitionFade")}</option>
            </select>
          </label>
          <label>
            {t("video.introTitle")}
            <input
              maxLength={70}
              value={introTitle}
              onChange={(event) => setIntroTitle(event.target.value)}
            />
          </label>
          <label>
            {t("video.outroTitle")}
            <input
              maxLength={70}
              value={outroTitle}
              onChange={(event) => setOutroTitle(event.target.value)}
            />
          </label>
          <label>
            {t("video.watermark")}
            <input
              maxLength={32}
              value={watermarkText}
              onChange={(event) => setWatermarkText(event.target.value)}
            />
          </label>
          <label className="video-range">
            {t("video.arabicSize")} ({arabicSize}px)
            <input
              type="range"
              min="52"
              max="104"
              step="4"
              value={arabicSize}
              onChange={(event) => setArabicSize(Number(event.target.value))}
            />
          </label>
          <label className="video-range">
            {t("video.translationSize")} ({translationSize}px)
            <input
              type="range"
              min="20"
              max="48"
              step="2"
              value={translationSize}
              onChange={(event) =>
                setTranslationSize(Number(event.target.value))
              }
            />
          </label>
          <label className="video-check">
            <input
              type="checkbox"
              checked={showTranslation}
              onChange={(event) => setShowTranslation(event.target.checked)}
            />
            {t("video.showTranslation")}
          </label>
          <label className="video-check">
            <input
              type="checkbox"
              checked={showReference}
              onChange={(event) => setShowReference(event.target.checked)}
            />
            {t("video.showReference")}
          </label>
        </div>
      </fieldset>

      <section className="video-preview" aria-label={t("video.preview")}>
        <div className="video-preview-heading">
          <h3>{t("video.preview")}</h3>
          <span className="muted small">
            {getVideoDimensions(layout, resolution).width} ×{" "}
            {getVideoDimensions(layout, resolution).height}
          </span>
        </div>
        <div className="video-preview-frame">
          {previewLoading ? (
            <p className="muted">{t("video.previewLoading")}</p>
          ) : previewError ? (
            <p className="video-error">{t("video.previewError")}</p>
          ) : previewAyah ? (
            <canvas
              className={`video-preview-canvas ${layout}`}
              ref={previewCanvasRef}
              aria-label={t("video.preview")}
            />
          ) : (
            <p className="muted">{t("video.previewPlaceholder")}</p>
          )}
        </div>
        <div className="video-preview-controls">
          <div className="video-actions">
            {status === "previewing" ? (
              <>
                <button className="pill-btn" onClick={() => void playPreview()}>
                  {previewPaused
                    ? t("video.resumePreview")
                    : t("video.pausePreview")}
                </button>
                <button className="pill-btn" onClick={stopPreview}>
                  {t("video.stopPreview")}
                </button>
              </>
            ) : (
              <button
                className="pill-btn"
                disabled={
                  !previewAyah ||
                  selectedCount === 0 ||
                  status === "loading" ||
                  status === "recording"
                }
                onClick={() => void playPreview()}
              >
                {t("video.playPreview")}
              </button>
            )}
          </div>
          <label className="video-preview-seek">
            <span>
              {t("video.seekPreview")} ·{" "}
              {selectedCount ? Math.min(previewPosition + 1, selectedCount) : 0}{" "}
              / {selectedCount}
            </span>
            <input
              type="range"
              min="0"
              max={Math.max(0, selectedCount - 1)}
              step="1"
              value={Math.min(previewPosition, Math.max(0, selectedCount - 1))}
              disabled={
                selectedCount === 0 ||
                status !== "previewing" ||
                previewTitleCardPlaying
              }
              aria-label={t("video.seekPreview")}
              onChange={(event) => seekPreview(Number(event.target.value))}
            />
          </label>
        </div>
      </section>

      <div className="video-actions">
        <button
          className="pill-btn primary"
          disabled={selectedSurahs.length === 0 || busy}
          onClick={() => void createVideo()}
        >
          {status === "loading"
            ? t("video.loading")
            : status === "recording"
              ? t("video.recording")
              : exportFormat === "mp3"
                ? t("video.createMp3")
                : resolution === "4k"
                  ? t("video.create4k")
                  : t("video.create")}
        </button>
        {status === "recording" && (
          <button className="pill-btn" onClick={finishAfterVerse}>
            {t("video.finish")}
          </button>
        )}
        {status === "done" && videoUrl && (
          <a className="pill-btn primary" href={videoUrl} download={fileName}>
            {exportFormat === "mp3"
              ? t("video.downloadMp3")
              : t("video.download")}
          </a>
        )}
        {busy ? (
          <span className="muted small" aria-live="polite">
            {status === "previewing"
              ? t("video.previewProgress", {
                  done: progress.done,
                  total: progress.total,
                })
              : exportFormat === "mp3"
                ? t("video.audioProgress", {
                    done: progress.done,
                    total: progress.total,
                  })
                : t("video.progress", {
                    done: progress.done,
                    total: progress.total,
                  })}
          </span>
        ) : null}
      </div>
      {error && (
        <p className="video-error" role="alert">
          {error}
        </p>
      )}
      <p className="muted small video-note">
        {exportFormat === "mp3" ? t("video.mp3Note") : t("video.note")}
      </p>

      <canvas
        className="video-render-canvas"
        ref={canvasRef}
        aria-hidden="true"
      />
      <audio ref={audioRef} crossOrigin="anonymous" preload="none" />
    </section>
  );
}
