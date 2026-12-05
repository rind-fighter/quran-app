/**
 * Duas & azkar data, sourced from the OpenDua catalogue (CC BY 4.0) of Hisn
 * al-Muslim. Nothing in this file is written by the app: the Arabic,
 * transliteration, translation and source numbers come from the dataset and are
 * reshaped by scripts/build-duas.mjs, which is the only writer of
 * src/data/duas.json.
 */
import { URDU_CHAPTER_TITLES } from "./data/duaChapterTitles.ur";
import { urduEntryTitle } from "./data/duaEntryTitles.ur";
import { EXTRA_DUA_CHAPTERS } from "./data/extraDuas";
import { normalizeSearchText } from "./searchText";

export { normalizeSearchText } from "./searchText";

export interface DuaPlaceholder {
  key: string;
  instruction: string;
}

export interface DuaTextBlock {
  kind: "dua";
  arabic: string;
  transliteration?: string;
  translation?: string;
  placeholders?: DuaPlaceholder[];
}

export interface DuaNoteBlock {
  kind: "instruction" | "narration";
  arabic?: string;
  text?: string;
}

export interface DuaRepeatBlock {
  kind: "repeat";
  times: number;
}

export interface DuaLabelBlock {
  kind: "note-label";
  label?: string;
  condition?: string;
}

export type DuaBlock =
  DuaTextBlock | DuaNoteBlock | DuaRepeatBlock | DuaLabelBlock;

export interface DuaEntry {
  id: string;
  title: string;
  /** Location in Hisn al-Muslim, e.g. "1" */
  reference?: string;
  blocks: DuaBlock[];
}

export interface DuaChapter {
  id: string;
  number: number;
  title: string;
  entries: DuaEntry[];
}

export interface DuaSource {
  name: string;
  version: string;
  released: string;
  url: string;
  collection: string;
  collectionAuthor: string;
  licence: string;
  licenceUrl: string;
}

export interface DuaCatalogue {
  source: DuaSource;
  chapters: DuaChapter[];
}

let pending: Promise<DuaCatalogue> | null = null;

/**
 * Loads the catalogue on first use. The JSON is a separate chunk so the reader
 * does not pay for it until someone opens Duas & Azkar.
 */
export function loadDuas(): Promise<DuaCatalogue> {
  pending ??= import("./data/duas.json").then((module) => {
    const catalogue = module.default as unknown as DuaCatalogue;
    return {
      ...catalogue,
      chapters: [...catalogue.chapters, ...EXTRA_DUA_CHAPTERS],
    };
  });
  return pending;
}

export interface DuaSearchHit {
  chapter: DuaChapter;
  entry: DuaEntry;
}

/**
 * The Duas & Azkar menu is Urdu-first: use the supplied Urdu title whenever
 * there is one, regardless of the app chrome language.
 */
export function chapterTitle(chapter: Pick<DuaChapter, "id" | "title">) {
  return URDU_CHAPTER_TITLES[chapter.id] ?? chapter.title;
}

function blockText(block: DuaBlock): string[] {
  if (block.kind === "dua") {
    return [block.arabic, block.transliteration ?? "", block.translation ?? ""];
  }
  if (block.kind === "repeat") return [];
  if (block.kind === "note-label") {
    return [block.label ?? "", block.condition ?? ""];
  }
  return [block.arabic ?? "", block.text ?? ""];
}

function entryHaystack(entry: DuaEntry, chapter: DuaChapter): string {
  return normalizeSearchText(
    [
      entry.title,
      urduEntryTitle(entry.title),
      entry.reference ?? "",
      chapter.title,
      URDU_CHAPTER_TITLES[chapter.id] ?? "",
      ...entry.blocks.flatMap(blockText),
    ].join(" \n ")
  );
}

/** Searches entry titles, chapter titles, Arabic text and translations. */
export function searchDuas(
  catalogue: DuaCatalogue,
  query: string,
  limit = 40
): DuaSearchHit[] {
  const needle = normalizeSearchText(query);
  if (needle.length === 0) return [];

  const hits: DuaSearchHit[] = [];
  for (const chapter of catalogue.chapters) {
    for (const entry of chapter.entries) {
      if (entryHaystack(entry, chapter).includes(needle)) {
        hits.push({ chapter, entry });
        if (hits.length === limit) return hits;
      }
    }
  }
  return hits;
}

/** Chapters matching a chapter-level query (title only). */
export function filterChapters(
  catalogue: DuaCatalogue,
  query: string
): DuaChapter[] {
  const needle = normalizeSearchText(query);
  if (needle.length === 0) return catalogue.chapters;
  return catalogue.chapters.filter((chapter) =>
    normalizeSearchText(
      `${chapter.title} ${URDU_CHAPTER_TITLES[chapter.id] ?? ""}`
    ).includes(needle)
  );
}

export function countEntries(catalogue: DuaCatalogue): number {
  return catalogue.chapters.reduce(
    (total, chapter) => total + chapter.entries.length,
    0
  );
}
