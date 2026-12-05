import { BASMALA, type Ayah, type Reciter, type SurahMeta } from "./quranApi";
import { translate, type Locale } from "./i18n";
import { formatDigits, toArabicIndic } from "./formatDigits";
import {
  READING_STYLES,
  THEMES,
  type BackgroundStyle,
  type BorderStyle,
  type ReadingStyle,
  type Theme,
  type TranslationLanguage,
} from "./useSettings";

export type Layout = "landscape" | "portrait";
export type Resolution = "hd" | "4k";
export type ExportFormat = "video" | "mp3";
export type VideoBackground =
  "reader" | "night" | "parchment" | "ocean" | "forest" | "clay";
export type VideoStatus =
  "idle" | "loading" | "previewing" | "recording" | "done";
export type TextAlignment = "reader" | "center" | "left";
export type TranslationStyle = "sans" | "serif";
export type SurahTransition = "cut" | "fade";
export type AyahRange = { start: number; end: number };
export type SelectedSurah = { surah: SurahMeta; start: number; end: number };

export const VIDEO_THEME: Record<Exclude<VideoBackground, "reader">, Theme> = {
  night: "dark",
  parchment: "sand",
  ocean: "ocean",
  forest: "forest",
  clay: "clay",
};

export const READER_COLORS: Record<
  Theme,
  { surface: string; border: string; muted: string; highlight: string }
> = {
  sand: {
    surface: "#fdf8ef",
    border: "#ddcfb8",
    muted: "#6f6353",
    highlight: "#f7ecd9",
  },
  dark: {
    surface: "#0f0f0f",
    border: "#262626",
    muted: "#919191",
    highlight: "#2a2413",
  },
  ocean: {
    surface: "#071c26",
    border: "#17404f",
    muted: "#8ba9b4",
    highlight: "#0f2f3c",
  },
  clay: {
    surface: "#20140e",
    border: "#432a1e",
    muted: "#b39a89",
    highlight: "#341f15",
  },
  forest: {
    surface: "#0c1a13",
    border: "#1e3a2a",
    muted: "#90a89a",
    highlight: "#24351f",
  },
};

export function getVideoDimensions(layout: Layout, resolution: Resolution) {
  const scale = resolution === "4k" ? 2 : 1;
  const width = (layout === "landscape" ? 1920 : 1080) * scale;
  const height = (layout === "landscape" ? 1080 : 1920) * scale;
  return { width, height };
}

export function getAyahRange(
  surah: SurahMeta,
  ranges: Record<number, AyahRange>
): AyahRange {
  return ranges[surah.number] ?? { start: 1, end: surah.numberOfAyahs };
}

export function createSilentAudioUrl(): string {
  const sampleRate = 8_000;
  // Intro and outro title cards hold for this long (see README).
  const seconds = 3;
  const dataLength = sampleRate * seconds;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataLength, true);
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

export function getCanvasBackground(
  background: VideoBackground,
  readerTheme: Theme
) {
  const theme = background === "reader" ? readerTheme : VIDEO_THEME[background];
  return THEMES.find((entry) => entry.id === theme)?.bg ?? "#0b0b0b";
}

export async function fadeSurahTransition(
  canvas: HTMLCanvasElement,
  color: string,
  fadeIn: boolean
) {
  const context = canvas.getContext("2d");
  if (!context)
    throw new Error("This browser could not prepare the video canvas.");
  const alphas = fadeIn ? [0.72, 0.45, 0.2, 0] : [0.2, 0.45, 0.72, 1];
  for (const alpha of alphas) {
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 40));
  }
  context.globalAlpha = 1;
}

export function getRecordingAudioUrl(
  globalNumber: number,
  reciter: Pick<Reciter, "slug" | "bitrate">
): string {
  return `/audio/${reciter.bitrate}/${reciter.slug}/${globalNumber}.mp3`;
}

export function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text.trim()) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawBackgroundPattern(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: BackgroundStyle,
  accent: string
) {
  context.save();
  context.strokeStyle = accent;
  context.fillStyle = accent;
  context.globalAlpha = 0.11;

  if (style === "paper") {
    const gap = 22;
    for (let y = gap / 2; y < height; y += gap) {
      for (let x = gap / 2; x < width; x += gap) {
        context.beginPath();
        context.arc(x, y, 1, 0, Math.PI * 2);
        context.fill();
      }
    }
  } else if (style === "starlight") {
    for (let y = 0; y < height; y += 150) {
      for (let x = 0; x < width; x += 190) {
        for (const [starX, starY, size] of [
          [14, 22, 1.1],
          [96, 74, 0.9],
          [158, 38, 0.8],
        ]) {
          context.beginPath();
          context.arc(x + starX, y + starY, size, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
  } else if (style === "ornament") {
    const gap = 26;
    context.lineWidth = 1;
    for (let offset = -height; offset < width; offset += gap * 2) {
      context.beginPath();
      context.moveTo(offset, 0);
      context.lineTo(offset + height, height);
      context.moveTo(offset + gap, 0);
      context.lineTo(offset - height + gap, height);
      context.stroke();
    }
  } else if (style === "glow" || style === "aurora" || style === "mesh") {
    const glow = context.createRadialGradient(
      width * (style === "mesh" ? 0.16 : 0.5),
      height * (style === "aurora" ? 0.12 : 0),
      0,
      width * 0.5,
      height * 0.28,
      Math.max(width, height) * 0.8
    );
    glow.addColorStop(0, accent);
    glow.addColorStop(1, "transparent");
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    if (style === "aurora") {
      context.globalAlpha = 0.06;
      context.beginPath();
      context.ellipse(
        width * 0.8,
        height * 0.22,
        width * 0.4,
        height * 0.22,
        -0.3,
        0,
        Math.PI * 2
      );
      context.fill();
    }
  }

  context.restore();
}

export function drawWatermark(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  margin: number,
  contentWidth: number,
  text: string,
  color: string,
  locale: Locale,
  rightEdge = width,
  bottomEdge = height
) {
  if (!text.trim()) return;
  context.globalAlpha = 0.68;
  context.fillStyle = color;
  context.font = `${Math.max(18, Math.min(width, height) * 0.022)}px system-ui, sans-serif`;
  context.direction = locale === "en" ? "ltr" : "rtl";
  context.textAlign = locale === "en" ? "right" : "left";
  context.fillText(
    text.trim(),
    locale === "en" ? rightEdge - margin : margin,
    bottomEdge - bottomEdge * 0.045,
    contentWidth
  );
  context.globalAlpha = 1;
}

export function drawTitleCard(
  canvas: HTMLCanvasElement,
  title: string,
  options: {
    layout: Layout;
    resolution: Resolution;
    background: VideoBackground;
    readerTheme: Theme;
    videoPattern: BackgroundStyle;
    videoBorder: BorderStyle;
    watermarkText: string;
    locale: Locale;
  }
) {
  const context = canvas.getContext("2d");
  if (!context)
    throw new Error("This browser could not prepare the video canvas.");
  const { width, height } = getVideoDimensions(
    options.layout,
    options.resolution
  );
  const theme =
    options.background === "reader"
      ? options.readerTheme
      : VIDEO_THEME[options.background];
  const tokens = THEMES.find((entry) => entry.id === theme);
  if (!tokens) throw new Error("The selected video theme is unavailable.");
  const colors = { ...tokens, ...READER_COLORS[theme] };
  canvas.width = width;
  canvas.height = height;
  context.fillStyle = colors.bg;
  context.fillRect(0, 0, width, height);
  drawBackgroundPattern(
    context,
    width,
    height,
    options.videoPattern,
    colors.accent
  );

  const margin = width * 0.075;
  const cardX = margin;
  const cardY = height * 0.2;
  const cardWidth = width - margin * 2;
  const cardHeight = height * 0.6;
  const radius = Math.min(width, height) * 0.018;
  context.fillStyle = colors.surface;
  context.strokeStyle = colors.accent;
  context.lineWidth = options.videoBorder === "double" ? 5 : 2;
  context.beginPath();
  context.roundRect(cardX, cardY, cardWidth, cardHeight, radius);
  context.fill();
  context.stroke();
  if (
    options.videoBorder === "double" ||
    options.videoBorder === "inset" ||
    options.videoBorder === "royal"
  ) {
    context.globalAlpha = 0.45;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(
      cardX + 14,
      cardY + 14,
      cardWidth - 28,
      cardHeight - 28,
      Math.max(radius - 6, 4)
    );
    context.stroke();
    context.globalAlpha = 1;
  }

  const maxWidth = cardWidth * 0.82;
  let fontSize = Math.min(width, height) * 0.065;
  context.direction = options.locale === "en" ? "ltr" : "rtl";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `600 ${fontSize}px "Amiri Quran", system-ui, serif`;
  let lines = wrapText(context, title.trim(), maxWidth);
  const maxTextHeight = cardHeight * 0.55;
  const lineHeight = fontSize * 1.45;
  if (lines.length * lineHeight > maxTextHeight) {
    fontSize *= maxTextHeight / (lines.length * lineHeight);
    context.font = `600 ${fontSize}px "Amiri Quran", system-ui, serif`;
    lines = wrapText(context, title.trim(), maxWidth);
  }
  context.fillStyle = colors.text;
  const fittedLineHeight = fontSize * 1.45;
  let y = height / 2 - (lines.length * fittedLineHeight) / 2;
  for (const line of lines) {
    context.fillText(line, width / 2, y, maxWidth);
    y += fittedLineHeight;
  }
  drawWatermark(
    context,
    width,
    height,
    margin,
    cardWidth,
    options.watermarkText,
    colors.text,
    options.locale
  );
}

export function drawReaderFrame(
  canvas: HTMLCanvasElement,
  ayah: Ayah,
  surah: SurahMeta,
  options: {
    layout: Layout;
    resolution: Resolution;
    background: VideoBackground;
    arabicSize: number;
    translationSize: number;
    showTranslation: boolean;
    showReference: boolean;
    translationLanguage: TranslationLanguage;
    readerTheme: Theme;
    videoPattern: BackgroundStyle;
    videoBorder: BorderStyle;
    readingStyle: ReadingStyle;
    locale: Locale;
    textAlignment: TextAlignment;
    translationStyle: TranslationStyle;
    watermarkText: string;
    basmala?: boolean;
    pageAyahs?: Ayah[];
  }
) {
  const context = canvas.getContext("2d");
  if (!context)
    throw new Error("This browser could not prepare the video canvas.");

  const { width, height } = getVideoDimensions(
    options.layout,
    options.resolution
  );
  const resolutionScale = options.resolution === "4k" ? 2 : 1;
  const arabicSize = options.arabicSize * resolutionScale;
  const translationSize = options.translationSize * resolutionScale;
  canvas.width = width;
  canvas.height = height;

  const theme =
    options.background === "reader"
      ? options.readerTheme
      : VIDEO_THEME[options.background];
  const themeTokens = THEMES.find((entry) => entry.id === theme);
  if (!themeTokens) throw new Error("The selected video theme is unavailable.");
  const colors = { ...themeTokens, ...READER_COLORS[theme] };
  context.fillStyle = colors.bg;
  context.fillRect(0, 0, width, height);

  const isPortrait = options.layout === "portrait";
  drawBackgroundPattern(
    context,
    width,
    height,
    options.videoPattern,
    colors.accent
  );

  const pageHeight = Math.min(height * 0.91, (width * 0.92 * 297) / 210);
  const pageWidth = (pageHeight * 210) / 297;
  const pageX = (width - pageWidth) / 2;
  const pageY = (height - pageHeight) / 2;
  const margin = pageWidth * 0.07;
  const contentWidth = pageWidth - margin * 2;
  const headerTop = pageY + pageHeight * 0.035;
  const headerHeight = pageHeight * 0.18;
  const radius = Math.min(pageWidth, pageHeight) * 0.012;

  const drawCardFrame = (
    x: number,
    y: number,
    cardWidth: number,
    cardHeight: number,
    highlight: boolean
  ) => {
    context.fillStyle = highlight ? colors.highlight : colors.surface;
    context.strokeStyle =
      options.videoBorder === "minimal" ? colors.border : colors.accent;
    context.lineWidth =
      options.videoBorder === "double"
        ? 4
        : options.videoBorder === "royal"
          ? 5
          : 2;
    context.beginPath();
    context.roundRect(x, y, cardWidth, cardHeight, radius);
    context.fill();
    context.stroke();

    if (
      options.videoBorder === "double" ||
      options.videoBorder === "inset" ||
      options.videoBorder === "royal"
    ) {
      context.strokeStyle = colors.accent;
      context.globalAlpha = options.videoBorder === "royal" ? 0.42 : 0.3;
      context.lineWidth = 2;
      context.beginPath();
      context.roundRect(
        x + 10,
        y + 10,
        cardWidth - 20,
        cardHeight - 20,
        Math.max(radius - 6, 4)
      );
      context.stroke();
      context.globalAlpha = 1;
    } else if (options.videoBorder === "ornate") {
      const offset = Math.min(width, height) * 0.016;
      for (const [dotX, dotY] of [
        [x + offset, y + offset],
        [x + cardWidth - offset, y + offset],
        [x + offset, y + cardHeight - offset],
        [x + cardWidth - offset, y + cardHeight - offset],
      ]) {
        context.fillStyle = colors.accent;
        context.beginPath();
        context.arc(dotX, dotY, Math.max(width * 0.003, 4), 0, Math.PI * 2);
        context.fill();
      }
    }
  };

  drawCardFrame(pageX, pageY, pageWidth, pageHeight, false);
  drawCardFrame(pageX + margin, headerTop, contentWidth, headerHeight, false);

  const arabicHeaderFont = Math.max(34, pageWidth * 0.055);
  context.textBaseline = "middle";
  context.fillStyle = colors.accent;
  context.font = `700 ${arabicHeaderFont}px "Amiri Quran", "Amiri", serif`;
  context.direction = "rtl";
  context.textAlign = "center";
  context.fillText(
    surah.name,
    width / 2,
    headerTop + headerHeight * 0.52,
    contentWidth * 0.9
  );

  context.strokeStyle = colors.accent;
  context.globalAlpha = 0.7;
  context.lineWidth = Math.max(2, pageHeight * 0.002);
  context.beginPath();
  context.moveTo(pageX + margin + contentWidth * 0.12, headerTop + 3);
  context.lineTo(pageX + margin + contentWidth * 0.88, headerTop + 3);
  context.stroke();
  context.globalAlpha = 1;

  const cardTop = headerTop + headerHeight + pageHeight * 0.035;
  const cardHeight = pageY + pageHeight * 0.965 - cardTop;
  const cardX = pageX + margin;
  drawCardFrame(
    cardX,
    cardTop,
    contentWidth,
    cardHeight,
    options.showTranslation &&
      !options.basmala &&
      (options.pageAyahs?.length ?? 0) <= 1
  );

  if (options.basmala) {
    const basmalaY = cardTop + cardHeight * 0.5;
    context.fillStyle = colors.accent;
    context.font = `${Math.max(arabicSize, pageWidth * 0.075)}px "Amiri Quran", "Amiri", serif`;
    context.direction = "rtl";
    context.textAlign = "center";
    context.fillText(BASMALA, width / 2, basmalaY, contentWidth * 0.9);
    context.strokeStyle = colors.accent;
    context.globalAlpha = 0.45;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(cardX + contentWidth * 0.14, basmalaY);
    context.lineTo(cardX + contentWidth * 0.34, basmalaY);
    context.moveTo(cardX + contentWidth * 0.66, basmalaY);
    context.lineTo(cardX + contentWidth * 0.86, basmalaY);
    context.stroke();
    context.globalAlpha = 1;
    drawWatermark(
      context,
      width,
      height,
      pageX + margin,
      contentWidth,
      options.watermarkText,
      colors.text,
      options.locale,
      pageX + pageWidth,
      pageY + pageHeight
    );
    return;
  }

  const innerPadding = Math.min(pageWidth, pageHeight) * 0.045;
  const textWidth = contentWidth - innerPadding * 2;
  const cardTextX = cardX + contentWidth - innerPadding;
  const alignment =
    options.textAlignment === "reader" ? "right" : options.textAlignment;
  const arabicTextX =
    alignment === "right"
      ? cardTextX
      : alignment === "center"
        ? width / 2
        : cardX + innerPadding;
  const pageAyahs = options.pageAyahs?.length ? options.pageAyahs : [ayah];
  if (!options.showTranslation) {
    const readerPreset = READING_STYLES.find(
      (preset) => preset.id === options.readingStyle
    );
    const lineHeightFactor = readerPreset?.leading ?? 2.05;
    const availableHeight = cardHeight - innerPadding * 1.5;
    const tokens = pageAyahs.flatMap((pageAyah) => [
      ...pageAyah.arabic
        .split(/\s+/)
        .filter(Boolean)
        .map((text) => ({
          text,
          active: pageAyah.numberInSurah === ayah.numberInSurah,
          marker: false,
        })),
      {
        text: `۝${toArabicIndic(pageAyah.numberInSurah)}`,
        active: pageAyah.numberInSurah === ayah.numberInSurah,
        marker: true,
      },
    ]);

    let fontSize = Math.max(18, arabicSize * 0.72);
    let lines: Array<
      Array<{ text: string; active: boolean; marker: boolean; width: number }>
    > = [];
    let wordGap = 0;
    while (true) {
      context.font = `${fontSize}px "Amiri Quran", "Amiri", serif`;
      context.direction = "rtl";
      wordGap = context.measureText(" ").width * 0.75;
      lines = [];
      let line: Array<{
        text: string;
        active: boolean;
        marker: boolean;
        width: number;
      }> = [];
      let lineWidth = 0;
      for (const token of tokens) {
        const tokenWidth = context.measureText(token.text).width;
        const nextWidth = tokenWidth + (line.length ? wordGap : 0);
        if (line.length && lineWidth + nextWidth > textWidth) {
          lines.push(line);
          line = [];
          lineWidth = 0;
        }
        line.push({ ...token, width: tokenWidth });
        lineWidth += tokenWidth + (line.length > 1 ? wordGap : 0);
      }
      if (line.length) lines.push(line);
      if (
        lines.length * fontSize * lineHeightFactor <= availableHeight ||
        fontSize <= 18
      )
        break;
      fontSize = Math.max(18, fontSize * 0.94);
    }

    const lineHeight = fontSize * lineHeightFactor;
    context.direction = "rtl";
    context.textAlign = "right";
    context.textBaseline = "middle";
    for (const [lineIndex, line] of lines.entries()) {
      const baseline =
        cardTop + innerPadding * 0.75 + lineHeight * (lineIndex + 0.5);
      const lineWidth = line.reduce(
        (total, token, index) => total + token.width + (index ? wordGap : 0),
        0
      );
      let cursor = width / 2 + lineWidth / 2;
      for (const token of line) {
        const left = cursor - token.width;
        if (token.active) {
          const padding = Math.max(2, fontSize * 0.035);
          context.fillStyle = colors.highlight;
          context.beginPath();
          context.roundRect(
            left - padding,
            baseline - fontSize * 0.65,
            token.width + wordGap + padding * 2,
            fontSize * 1.3,
            padding
          );
          context.fill();
        }
        context.fillStyle = token.marker ? colors.accent : colors.text;
        context.fillText(token.text, cursor, baseline, token.width + 1);
        cursor = left - wordGap;
      }
    }

    drawWatermark(
      context,
      width,
      height,
      margin,
      contentWidth,
      options.watermarkText,
      colors.text,
      options.locale
    );
    return;
  }

  if (pageAyahs.length > 1) {
    const baseArabicSize = Math.max(26, arabicSize * 0.72);
    const baseTranslationSize = Math.max(16, translationSize * 0.68);
    const referenceFont = Math.max(15, width * (isPortrait ? 0.016 : 0.013));
    const readerPreset = READING_STYLES.find(
      (preset) => preset.id === options.readingStyle
    );
    const baseArabicLineHeight =
      baseArabicSize * (readerPreset?.leading ?? 2.05);
    const rows = pageAyahs.map((pageAyah) => {
      const arabicText = `${pageAyah.arabic} ۝${toArabicIndic(pageAyah.numberInSurah)}`;
      context.font = `${baseArabicSize}px "Amiri Quran", "Amiri", serif`;
      context.direction = "rtl";
      const arabicLines = wrapText(context, arabicText, textWidth);
      const translationLines: string[] = [];
      const urduLines: string[] = [];
      context.font = `${baseTranslationSize}px system-ui, sans-serif`;
      if (options.showTranslation && options.translationLanguage !== "ur") {
        translationLines.push(
          ...wrapText(context, pageAyah.translation, textWidth)
        );
      }
      if (
        options.showTranslation &&
        (options.translationLanguage === "ur" ||
          options.translationLanguage === "both") &&
        pageAyah.translationUrdu
      ) {
        context.direction = "rtl";
        urduLines.push(
          ...wrapText(context, pageAyah.translationUrdu, textWidth)
        );
      }
      const referenceHeight = options.showReference ? referenceFont * 1.65 : 0;
      const arabicHeight = arabicLines.length * baseArabicLineHeight;
      const translationHeight =
        (translationLines.length + urduLines.length) *
          baseTranslationSize *
          1.55 +
        Number(translationLines.length > 0) * baseTranslationSize * 0.35 +
        Number(urduLines.length > 0) * baseTranslationSize * 0.35;
      return {
        ayah: pageAyah,
        arabicLines,
        translationLines,
        urduLines,
        height:
          referenceHeight +
          arabicHeight +
          translationHeight +
          baseArabicSize * 0.45,
      };
    });
    const rowGap = Math.max(4, innerPadding * 0.12);
    const availableHeight = cardHeight - innerPadding * 1.5;
    const naturalHeight =
      rows.reduce((total, row) => total + row.height, 0) +
      Math.max(0, rows.length - 1) * rowGap;
    const pageScale = Math.min(1, availableHeight / Math.max(naturalHeight, 1));
    const scaledArabicSize = baseArabicSize * pageScale;
    const scaledTranslationSize = baseTranslationSize * pageScale;
    const scaledReferenceFont = referenceFont * pageScale;
    const scaledLineHeight = baseArabicLineHeight * pageScale;
    let rowY = cardTop + innerPadding * 0.75;

    for (const row of rows) {
      const rowHeight = row.height * pageScale;
      const active = row.ayah.numberInSurah === ayah.numberInSurah;
      if (active) {
        context.fillStyle = colors.highlight;
        context.beginPath();
        context.roundRect(
          cardX + innerPadding * 0.42,
          rowY,
          contentWidth - innerPadding * 0.84,
          rowHeight,
          Math.min(radius * 0.6, 12)
        );
        context.fill();
      } else {
        context.strokeStyle = colors.border;
        context.globalAlpha = 0.35;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(cardX + innerPadding, rowY);
        context.lineTo(cardX + contentWidth - innerPadding, rowY);
        context.stroke();
        context.globalAlpha = 1;
      }

      let textY = rowY + innerPadding * 0.15;
      if (options.showReference) {
        context.fillStyle = colors.muted;
        context.font = `${scaledReferenceFont}px system-ui, sans-serif`;
        context.direction = "ltr";
        context.textAlign = "left";
        context.textBaseline = "middle";
        context.fillText(
          `${formatDigits(surah.number, options.locale)}:${formatDigits(row.ayah.numberInSurah, options.locale)}`,
          cardX + innerPadding,
          textY + scaledReferenceFont * 0.7
        );
        textY += scaledReferenceFont * 1.45;
      }

      context.direction = "rtl";
      context.font = `${scaledArabicSize}px "Amiri Quran", "Amiri", serif`;
      context.textAlign = alignment;
      context.textBaseline = "middle";
      for (const line of row.arabicLines) {
        context.fillStyle = colors.text;
        context.fillText(
          line,
          arabicTextX,
          textY + scaledLineHeight * 0.5,
          textWidth
        );
        textY += scaledLineHeight;
      }

      if (row.translationLines.length) {
        context.direction = "ltr";
        context.textAlign =
          options.textAlignment === "reader" ? "left" : alignment;
        const translationX =
          context.textAlign === "left"
            ? cardX + innerPadding
            : context.textAlign === "right"
              ? cardTextX
              : width / 2;
        context.font = `${scaledTranslationSize}px ${options.translationStyle === "serif" ? "Georgia, serif" : "system-ui, sans-serif"}`;
        context.fillStyle = colors.text;
        for (const line of row.translationLines) {
          textY += scaledTranslationSize * 0.3;
          context.fillText(line, translationX, textY, textWidth);
          textY += scaledTranslationSize * 1.4;
        }
      }
      if (row.urduLines.length) {
        context.direction = "rtl";
        context.textAlign =
          options.textAlignment === "reader" ? "right" : alignment;
        const translationX =
          context.textAlign === "left"
            ? cardX + innerPadding
            : context.textAlign === "right"
              ? cardTextX
              : width / 2;
        context.font = `${scaledTranslationSize}px "Noto Naskh Arabic", "Amiri", serif`;
        context.fillStyle = colors.text;
        for (const line of row.urduLines) {
          textY += scaledTranslationSize * 0.3;
          context.fillText(line, translationX, textY, textWidth);
          textY += scaledTranslationSize * 1.4;
        }
      }
      rowY += rowHeight + rowGap;
    }

    drawWatermark(
      context,
      width,
      height,
      margin,
      contentWidth,
      options.watermarkText,
      colors.text,
      options.locale
    );
    return;
  }
  const refY = cardTop + innerPadding * 0.65;
  if (options.showReference) {
    context.fillStyle = colors.muted;
    context.font = `${Math.max(19, width * (isPortrait ? 0.024 : 0.018))}px system-ui, sans-serif`;
    context.direction = "ltr";
    context.textAlign = "left";
    let reference = `${formatDigits(surah.number, options.locale)}:${formatDigits(ayah.numberInSurah, options.locale)}`;
    if (ayah.juz !== undefined && ayah.page !== undefined) {
      reference += `  ·  ${translate(options.locale, "ayah.juzPage", {
        juz: formatDigits(ayah.juz, options.locale),
        page: formatDigits(ayah.page, options.locale),
      })}`;
    }
    context.fillText(reference, cardX + innerPadding, refY);
  }

  context.strokeStyle = colors.border;
  context.setLineDash([6, 7]);
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(cardX + innerPadding, refY + innerPadding * 0.45);
  context.lineTo(
    cardX + contentWidth - innerPadding,
    refY + innerPadding * 0.45
  );
  context.stroke();
  context.setLineDash([]);

  const arabicText = `${ayah.arabic} ۝${toArabicIndic(ayah.numberInSurah)}`;
  const readerPreset = READING_STYLES.find(
    (preset) => preset.id === options.readingStyle
  );
  const arabicLineHeight = arabicSize * (readerPreset?.leading ?? 2.05);
  context.fillStyle = colors.text;
  context.font = `${arabicSize}px "Amiri Quran", "Amiri", "Traditional Arabic", serif`;
  context.direction = "rtl";
  const arabicLines = arabicText
    .split("\n")
    .flatMap((line) => wrapText(context, line, textWidth));
  const translationLines: string[] = [];
  const secondTranslationLines: string[] = [];
  context.direction = "ltr";
  context.font = `${translationSize}px system-ui, sans-serif`;
  if (options.showTranslation && options.translationLanguage !== "ur") {
    translationLines.push(...wrapText(context, ayah.translation, textWidth));
  }
  if (
    options.showTranslation &&
    (options.translationLanguage === "ur" ||
      options.translationLanguage === "both") &&
    ayah.translationUrdu
  ) {
    context.direction = "rtl";
    secondTranslationLines.push(
      ...wrapText(context, ayah.translationUrdu, textWidth)
    );
  }
  const translationGaps =
    Number(translationLines.length > 0) +
    Number(secondTranslationLines.length > 0);
  const arabicBlockHeight =
    arabicLines.length * arabicLineHeight +
    Math.max(0, arabicLines.length - 1) * arabicSize * 0.15;
  const translationBlockHeight =
    translationLines.length * translationSize * 1.7 +
    secondTranslationLines.length * translationSize * 1.7 +
    translationGaps * translationSize;
  const totalTextHeight = arabicBlockHeight + translationBlockHeight;
  const availableTextHeight = cardHeight - innerPadding * 2.4;
  const textScale = Math.min(
    1,
    availableTextHeight / Math.max(totalTextHeight, 1)
  );
  const scaledArabicSize = arabicSize * textScale;
  const scaledTranslationSize = translationSize * textScale;
  let y = cardTop + cardHeight * 0.54 - (totalTextHeight * textScale) / 2;

  context.direction = "rtl";
  context.font = `${scaledArabicSize}px "Amiri Quran", serif`;
  context.textAlign = alignment;
  context.textBaseline = "middle";
  for (const line of arabicLines) {
    context.fillText(line, arabicTextX, y, textWidth);
    y += (arabicLineHeight + arabicSize * 0.15) * textScale;
  }
  if (translationLines.length) {
    y += scaledTranslationSize;
    context.direction = "ltr";
    context.textAlign = options.textAlignment === "reader" ? "left" : alignment;
    const translationX =
      context.textAlign === "left"
        ? cardX + innerPadding
        : context.textAlign === "right"
          ? cardTextX
          : width / 2;
    context.font = `${scaledTranslationSize}px ${options.translationStyle === "serif" ? "Georgia, serif" : "system-ui, sans-serif"}`;
    for (const line of translationLines) {
      context.fillText(line, translationX, y, textWidth);
      y += scaledTranslationSize * 1.7;
    }
  }
  if (secondTranslationLines.length) {
    y += scaledTranslationSize;
    context.direction = "rtl";
    context.textAlign =
      options.textAlignment === "reader" ? "right" : alignment;
    const translationX =
      context.textAlign === "left"
        ? cardX + innerPadding
        : context.textAlign === "right"
          ? cardTextX
          : width / 2;
    context.font = `${scaledTranslationSize}px "Noto Naskh Arabic", "Amiri", serif`;
    for (const line of secondTranslationLines) {
      context.fillText(line, translationX, y, textWidth);
      y += scaledTranslationSize * 1.7;
    }
  }

  drawWatermark(
    context,
    width,
    height,
    margin,
    contentWidth,
    options.watermarkText,
    colors.text,
    options.locale
  );
}
