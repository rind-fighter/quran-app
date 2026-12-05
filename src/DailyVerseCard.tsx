import { useEffect, useRef, useState } from "react";
import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import type { SurahMeta } from "./quranApi";
import { useDailyAyah } from "./useDailyAyah";
import { renderVerseImage } from "./verseCardImage";
import { formatVerseText, writeClipboard } from "./verseText";

interface Props {
  surahs: SurahMeta[];
  onOpenSurah: (surah: number, name: string, ayah?: number) => void;
}

/**
 * A single curated verse for the day. The verse can be copied, shared or
 * opened in the reader; if it cannot load (first visit offline) the card is
 * omitted rather than leaving an empty quote frame on the dashboard.
 */
export default function DailyVerseCard({ surahs, onOpenSurah }: Props) {
  const { t, locale } = useLocale();
  const state = useDailyAyah();
  const [copied, setCopied] = useState(false);
  const [imageState, setImageState] = useState<"idle" | "working" | "saved">(
    "idle"
  );
  const copyTimer = useRef<number | null>(null);
  const imageTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      if (imageTimer.current) window.clearTimeout(imageTimer.current);
    },
    []
  );

  if (state.status !== "ready") return null;

  const { reference, ayah } = state;
  // Urdu readers get the Urdu rendering on its own; the English line only
  // stays when no Urdu translation exists for this verse.
  const showEnglish = locale !== "ur" || !ayah.translationUrdu;
  const meta = surahs.find((surah) => surah.number === reference.surah);
  const name =
    locale !== "en" && meta
      ? meta.name
      : (meta?.englishName ?? `Surah ${reference.surah}`);
  const shareText = formatVerseText({
    arabic: ayah.arabic,
    translation: ayah.translation,
    translationUrdu: ayah.translationUrdu,
    surah: reference.surah,
    numberInSurah: reference.ayah,
  });

  async function copyVerse() {
    if (!(await writeClipboard(shareText))) return;
    setCopied(true);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
  }

  async function shareVerse() {
    if (navigator.share) {
      try {
        await navigator.share({ text: shareText });
      } catch {
        // The share sheet was dismissed.
      }
      return;
    }
    await copyVerse();
  }

  async function shareImage() {
    if (imageState === "working") return;
    setImageState("working");
    try {
      const blob = await renderVerseImage({
        arabic: ayah.arabic,
        translation: ayah.translation,
        translationUrdu: ayah.translationUrdu,
        surahName: name,
        surahNumber: reference.surah,
        ayahNumber: reference.ayah,
      });
      const filename = `quran-${reference.surah}-${reference.ayah}.png`;
      const file = new File([blob], filename, { type: "image/png" });
      const data: ShareData = {
        files: [file],
        text: t("dash.verseOfDay"),
      };

      if (navigator.canShare?.(data) && navigator.share) {
        await navigator.share(data);
        setImageState("idle");
        return;
      }

      // No file sharing (most desktop browsers): save the PNG instead.
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setImageState("saved");
      if (imageTimer.current) window.clearTimeout(imageTimer.current);
      imageTimer.current = window.setTimeout(() => setImageState("idle"), 2500);
    } catch {
      // The share sheet was dismissed or the canvas could not be drawn.
      setImageState("idle");
    }
  }

  return (
    <article className="dash-card dash-verse">
      <span className="dash-inspiration-badge" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        >
          <path d="M12 7.5c1.6-1.4 3.7-2.2 6-2.2V17c-2.3 0-4.4.8-6 2.2-1.6-1.4-3.7-2.2-6-2.2V5.3c2.3 0 4.4.8 6 2.2Z" />
          <path d="M12 7.5V19" />
        </svg>
      </span>
      <span className="dash-inspiration-kicker">{t("dash.verseOfDay")}</span>
      <span className="dash-inspiration-label">{t("dash.verseLabel")}</span>
      <span className="dash-verse-mark" aria-hidden="true">
        ۞
      </span>
      <span className="dash-verse-arabic" lang="ar" dir="rtl">
        {ayah.arabic}
      </span>
      {showEnglish && (
        <span className="dash-verse-translation" dir="ltr">
          {ayah.translation}
        </span>
      )}
      {ayah.translationUrdu && (
        <span className="dash-verse-urdu" lang="ur" dir="rtl">
          {ayah.translationUrdu}
        </span>
      )}
      <div className="dash-verse-foot">
        <span className="dash-verse-ref">
          {name} · {formatDigits(reference.surah, locale)}:
          {formatDigits(reference.ayah, locale)}
        </span>
        <div className="dash-verse-actions">
          <button
            type="button"
            className="dash-verse-action"
            onClick={copyVerse}
            aria-label={t("ayah.copyTitle")}
            title={t("ayah.copyTitle")}
          >
            <span aria-hidden="true">{copied ? "✓" : "⧉"}</span>
            {copied ? t("dash.copied") : t("dash.copyVerse")}
          </button>
          <button
            type="button"
            className="dash-verse-action"
            onClick={shareVerse}
            aria-label={t("ayah.shareTitle")}
            title={t("ayah.shareTitle")}
          >
            <span aria-hidden="true">↗</span>
            {t("dash.shareVerse")}
          </button>
          <button
            type="button"
            className="dash-verse-action"
            onClick={shareImage}
            disabled={imageState === "working"}
            aria-label={t("dash.shareImage")}
            title={t("dash.shareImage")}
          >
            <span aria-hidden="true">
              {imageState === "working" ? "…" : "▧"}
            </span>
            {imageState === "working"
              ? t("dash.imageWorking")
              : imageState === "saved"
                ? t("dash.imageSaved")
                : t("dash.shareImage")}
          </button>
          <button
            type="button"
            className="dash-verse-open"
            onClick={() => onOpenSurah(reference.surah, name, reference.ayah)}
          >
            {t("dash.openVerse")} <span aria-hidden="true">‹</span>
          </button>
        </div>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? t("ayah.copied") : ""}
      </span>
    </article>
  );
}
