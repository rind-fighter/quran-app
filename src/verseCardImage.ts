/**
 * Renders the verse of the day as a self-contained PNG card, so it can be
 * shared to chats and social apps that do not accept plain text.
 */

const WIDTH = 1080;
const HEIGHT = 1350;

const COLORS = {
  ink: "#2c2117",
  muted: "#6c5c47",
  accent: "#a97d3c",
  card: "#fffdf8",
};

export interface VerseImageInput {
  arabic: string;
  translation: string;
  translationUrdu?: string;
  surahName: string;
  surahNumber: number;
  ayahNumber: number;
}

function wrap(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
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

/** Loads the faces used by the card, with system fallbacks. */
async function loadArabicFont() {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load('72px "Amiri Quran"'),
      document.fonts.load('38px "Noto Nastaliq Urdu"'),
    ]);
  } catch {
    // The card still renders with the fallback serif.
  }
}

export async function renderVerseImage(verse: VerseImageInput): Promise<Blob> {
  await loadArabicFont();

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas rendering is unavailable.");

  // Warm paper background with a single soft light from the top.
  const background = context.createLinearGradient(0, 0, 0, HEIGHT);
  background.addColorStop(0, "#fbf6ec");
  background.addColorStop(1, "#efe3cd");
  context.fillStyle = background;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = context.createRadialGradient(
    WIDTH / 2,
    -120,
    0,
    WIDTH / 2,
    260,
    760
  );
  glow.addColorStop(0, "rgba(169, 125, 60, 0.20)");
  glow.addColorStop(1, "rgba(169, 125, 60, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  // Framed card.
  const cardX = 64;
  const cardY = 64;
  const cardWidth = WIDTH - 128;
  const cardHeight = HEIGHT - 128;
  context.fillStyle = COLORS.card;
  context.strokeStyle = COLORS.accent;
  context.lineWidth = 2.5;
  context.beginPath();
  context.roundRect(cardX, cardY, cardWidth, cardHeight, 34);
  context.fill();
  context.stroke();

  context.globalAlpha = 0.4;
  context.lineWidth = 1.25;
  context.beginPath();
  context.roundRect(
    cardX + 20,
    cardY + 20,
    cardWidth - 40,
    cardHeight - 40,
    24
  );
  context.stroke();
  context.globalAlpha = 1;

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = COLORS.accent;
  context.font = '44px "Amiri Quran", "Amiri", serif';
  context.fillText("۞", WIDTH / 2, 196);

  context.strokeStyle = COLORS.accent;
  context.globalAlpha = 0.45;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(WIDTH / 2 - 90, 258);
  context.lineTo(WIDTH / 2 + 90, 258);
  context.stroke();
  context.globalAlpha = 1;

  // Arabic: shrink until it fits the reserved block.
  const arabicWidth = 792;
  const arabicAreaHeight = 470;
  let arabicSize = 72;
  let arabicLines: string[] = [];
  while (true) {
    context.font = `${arabicSize}px "Amiri Quran", "Amiri", "Traditional Arabic", serif`;
    arabicLines = wrap(context, verse.arabic, arabicWidth);
    if (
      arabicLines.length * arabicSize * 1.9 <= arabicAreaHeight ||
      arabicSize <= 34
    ) {
      break;
    }
    arabicSize *= 0.94;
  }

  const arabicLineHeight = arabicSize * 1.9;
  const arabicBlockHeight = arabicLines.length * arabicLineHeight;

  // Translation.
  const translationSize = 29;
  const translationLineHeight = translationSize * 1.55;
  context.direction = "ltr";
  context.font = `${translationSize}px Georgia, "Times New Roman", serif`;
  const translationLines = wrap(context, verse.translation, 760);
  const translationGap = 54;

  const urduSize = 38;
  const urduLineHeight = urduSize * 2.35;
  let urduLines: string[] = [];
  if (verse.translationUrdu) {
    context.direction = "rtl";
    context.font = `${urduSize}px "Noto Nastaliq Urdu", "Noto Naskh Arabic", "Amiri", serif`;
    urduLines = wrap(context, verse.translationUrdu, 760);
  }
  const urduGap = urduLines.length ? 22 : 0;

  // Center the text block between the divider and the footer, so short verses
  // do not leave a hollow middle in the card.
  const contentHeight =
    arabicBlockHeight +
    translationGap +
    translationLines.length * translationLineHeight +
    urduGap +
    urduLines.length * urduLineHeight;
  const contentTop = 300 + Math.max(0, (820 - contentHeight) / 2);

  let arabicY = contentTop + arabicLineHeight / 2;
  context.direction = "rtl";
  context.fillStyle = COLORS.ink;
  context.font = `${arabicSize}px "Amiri Quran", "Amiri", "Traditional Arabic", serif`;
  for (const line of arabicLines) {
    context.fillText(line, WIDTH / 2, arabicY, arabicWidth + 10);
    arabicY += arabicLineHeight;
  }

  context.direction = "ltr";
  context.fillStyle = COLORS.muted;
  let translationY =
    contentTop + arabicBlockHeight + translationGap + translationLineHeight / 2;
  for (const line of translationLines) {
    context.fillText(line, WIDTH / 2, translationY, 780);
    translationY += translationLineHeight;
  }

  if (urduLines.length) {
    let urduY =
      contentTop +
      arabicBlockHeight +
      translationGap +
      translationLines.length * translationLineHeight +
      urduGap +
      urduLineHeight / 2;
    context.direction = "rtl";
    context.fillStyle = COLORS.muted;
    context.font = `${urduSize}px "Noto Nastaliq Urdu", "Noto Naskh Arabic", "Amiri", serif`;
    for (const line of urduLines) {
      context.fillText(line, WIDTH / 2, urduY, 780);
      urduY += urduLineHeight;
    }
  }

  context.strokeStyle = COLORS.accent;
  context.globalAlpha = 0.3;
  context.lineWidth = 1.25;
  context.beginPath();
  context.moveTo(WIDTH / 2 - 190, 1148);
  context.lineTo(WIDTH / 2 + 190, 1148);
  context.stroke();
  context.globalAlpha = 1;

  context.direction = "ltr";
  context.fillStyle = COLORS.accent;
  context.font = '600 25px system-ui, "Segoe UI", sans-serif';
  context.fillText(
    `${verse.surahName} · ${verse.surahNumber}:${verse.ayahNumber}`,
    WIDTH / 2,
    1202,
    800
  );

  context.fillStyle = COLORS.muted;
  context.globalAlpha = 0.7;
  context.font = '17px system-ui, "Segoe UI", sans-serif';
  context.fillText("The Quran", WIDTH / 2, 1252);
  context.globalAlpha = 1;

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The verse image could not be created."));
    }, "image/png");
  });
}
