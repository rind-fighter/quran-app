/* Regenerates the home-screen icons from public/icon.jpg.
 *
 * The manifest used to point at the single JPEG for every size and declare it
 * as 192x192, 512x512 and maskable, which is wrong twice over: an Android
 * launcher crops maskable icons to its own shape and re-encodes them, and a
 * wrong `sizes` value makes the browser distrust the entry. This script writes
 * real PNGs instead. Run with `node scripts/make-icons.mjs` after changing the
 * source artwork.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import puppeteer from "puppeteer-core";

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, "..", "public");

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

async function launch() {
  let lastError;
  for (const executablePath of CHROME_CANDIDATES) {
    try {
      return await puppeteer.launch({ executablePath, headless: true });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `Could not launch Chrome. Set CHROME_PATH to the binary. ${lastError ?? ""}`
  );
}

const source = readFileSync(join(publicDir, "icon.jpg")).toString("base64");
const dataUrl = `data:image/jpeg;base64,${source}`;

/** Draws the artwork at one square size and returns a PNG data URL. */
async function render(browser, size) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: size, height: size });
    return await page.evaluate(
      async (src, px) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = px;
        canvas.height = px;
        const context = canvas.getContext("2d");
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, px, px);
        return canvas.toDataURL("image/png");
      },
      dataUrl,
      size
    );
  } finally {
    await page.close();
  }
}

const browser = await launch();
try {
  // `any`: the full artwork. `maskable`: the same square, since the book and
  // moon already sit inside the 80% safe circle a launcher may keep.
  const outputs = [
    ["icon-192.png", 192],
    ["icon-512.png", 512],
    ["icon-maskable-512.png", 512],
  ];

  for (const [name, size] of outputs) {
    const png = await render(browser, size);
    writeFileSync(
      join(publicDir, name),
      Buffer.from(png.split(",")[1], "base64")
    );
    console.log(`${name} (${size}x${size})`);
  }
} finally {
  await browser.close();
}
