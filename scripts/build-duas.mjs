#!/usr/bin/env node
// Builds src/data/duas.json from the OpenDua catalogue.
//
// Source: OpenDua dataset v0.0.4 (https://opendua.org), by Ihsan Labs at the
// Human Development Fund. Based on Hisn al-Muslim by Sa'id ibn Ali ibn Wahf
// al-Qahtani. OpenDua editorial text, dataset structure and the recitation by
// Muhammad Jumah are licensed CC BY 4.0. OpenDua makes no ownership claim over
// the underlying religious texts.
//
// We only reshape and trim the data (no text is written or edited here), so the
// Arabic, transliteration, translation and source numbers stay exactly as
// published. Run: node scripts/build-duas.mjs [--from <catalogue.json>]
import { readFile, writeFile, mkdir } from "node:fs/promises";

const SOURCE_URL = "https://opendua.org/v0.0.4/catalogue.json";

const fromIndex = process.argv.indexOf("--from");
const localPath = fromIndex === -1 ? null : process.argv[fromIndex + 1];

async function readCatalogue() {
  if (localPath) return JSON.parse(await readFile(localPath, "utf8"));
  const response = await fetch(SOURCE_URL);
  if (!response.ok) {
    throw new Error(`OpenDua download failed: ${response.status}`);
  }
  return response.json();
}

/** Flattens the step tree into ordered, renderable blocks. */
function toBlocks(steps, label, condition) {
  const blocks = [];
  if (label || condition) blocks.push({ kind: "note-label", label, condition });

  const pushStep = (step) => {
    if (step.type === "recitation") {
      for (const item of step.items ?? []) {
        const dua = item.dua;
        blocks.push({
          kind: "dua",
          arabic: dua.arabic,
          transliteration: dua.transliteration || undefined,
          translation: dua.translation || undefined,
          placeholders: dua.placeholders?.map((p) => ({
            key: p.key,
            instruction: p.instruction,
          })),
        });
      }
    } else if (step.type === "instruction" || step.type === "narration") {
      blocks.push({
        kind: step.type,
        arabic: step.arabic || undefined,
        text: step.text || undefined,
      });
    } else if (step.type === "repeat") {
      blocks.push({ kind: "repeat", times: step.times });
      for (const inner of step.steps ?? []) pushStep(inner);
    }
  };

  for (const step of steps ?? []) pushStep(step);
  return blocks;
}

const catalogue = await readCatalogue();
const collection = catalogue.collections[0];

const entriesByChapter = new Map();
for (const entry of catalogue.entries) {
  const list = entriesByChapter.get(entry.chapterId) ?? [];
  list.push({
    id: entry.id,
    title: entry.title,
    reference: entry.sourceReference || undefined,
    blocks: entry.variations?.length
      ? entry.variations.flatMap((variation) =>
          toBlocks(
            variation.steps,
            entry.variations.length > 1 ? variation.label : undefined,
            entry.variations.length > 1 ? variation.condition : undefined
          )
        )
      : toBlocks(entry.steps)
  });
  entriesByChapter.set(entry.chapterId, list);
}

const data = {
  source: {
    name: "OpenDua",
    version: catalogue.dataVersion,
    released: catalogue.released,
    url: "https://opendua.org",
    collection: collection.title,
    collectionAuthor: "Sa'id ibn Ali ibn Wahf al-Qahtani",
    licence: "CC BY 4.0",
    licenceUrl: "https://opendua.org/licence/data",
  },
  chapters: catalogue.chapters.map((chapter) => ({
    id: chapter.id,
    number: chapter.number,
    title: chapter.title,
    entries: entriesByChapter.get(chapter.id) ?? [],
  })),
};

await mkdir("src/data", { recursive: true });
const json = JSON.stringify(data);
await writeFile("src/data/duas.json", json + "\n");

const chapters = data.chapters.length;
const entries = data.chapters.reduce((n, c) => n + c.entries.length, 0);
console.log(
  `Wrote src/data/duas.json — ${chapters} chapters, ${entries} entries, ` +
    `${(json.length / 1024).toFixed(0)} KiB`
);
