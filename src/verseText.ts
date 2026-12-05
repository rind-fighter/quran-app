/**
 * Plain-text export for a single verse: Arabic, translation and the reference
 * with the translation edition named, so shared text is attributable.
 */
export const TRANSLATION_EDITION = "Saheeh International";

export function formatVerseText(verse: {
  arabic: string;
  translation: string;
  translationUrdu?: string;
  surah: number;
  numberInSurah: number;
}) {
  return [
    verse.arabic,
    verse.translation,
    ...(verse.translationUrdu ? [verse.translationUrdu] : []),
    `— Quran ${verse.surah}:${verse.numberInSurah} · ${TRANSLATION_EDITION}`,
  ].join("\n\n");
}

/**
 * Writes text to the clipboard, falling back to a hidden textarea when the
 * async Clipboard API is unavailable or denied (older browsers, denied
 * permission). Returns whether the copy succeeded.
 */
export async function writeClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy path.
    }
  }

  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  } catch {
    return false;
  }
}
