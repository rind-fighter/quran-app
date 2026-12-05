import { describe, expect, it } from "vitest";
import { urduEntryTitle } from "./data/duaEntryTitles.ur";
import {
  chapterTitle,
  countEntries,
  filterChapters,
  normalizeSearchText,
  searchDuas,
  type DuaCatalogue,
} from "./duas";

const catalogue: DuaCatalogue = {
  source: {
    name: "OpenDua",
    version: "0.0.4",
    released: "2026-09-09",
    url: "https://opendua.org",
    collection: "Hisn al-Muslim",
    collectionAuthor: "Sa'id ibn Ali ibn Wahf al-Qahtani",
    licence: "CC BY 4.0",
    licenceUrl: "https://opendua.org/licence/data",
  },
  chapters: [
    {
      id: "chapter-000001",
      number: 1,
      title: "Supplications for when you wake up",
      entries: [
        {
          id: "entry-000001",
          title: "On waking",
          reference: "1",
          blocks: [
            {
              kind: "dua",
              arabic: "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا",
              transliteration: "Al-hamdu lillahi alladhi ahyana",
              translation: "All praise is for Allah who gave us life.",
            },
          ],
        },
      ],
    },
    {
      id: "chapter-000002",
      number: 2,
      title: "Invocation when getting dressed",
      entries: [
        {
          id: "entry-000002",
          title: "Before dressing",
          reference: "2",
          blocks: [
            {
              kind: "dua",
              arabic: "الْحَمْدُ لِلَّهِ الَّذِي كَسَانِي",
              translation: "Praise be to Allah who clothed me.",
            },
          ],
        },
      ],
    },
  ],
};

describe("normalizeSearchText", () => {
  it("strips Arabic diacritics and folds letter variants", () => {
    expect(normalizeSearchText("الْحَمْدُ لِلَّهِ")).toBe("الحمد لله");
    expect(normalizeSearchText("أَحْيَانَا")).toBe("احيانا");
    expect(normalizeSearchText("  Allāhumma ")).toBe("allahumma");
  });

  it("folds apostrophes and hyphens so plain typing matches", () => {
    expect(normalizeSearchText("ʿalayhi’s-salām")).toBe("alayhissalam");
    expect(normalizeSearchText("Al-ḥamdu li-llāhi")).toBe("alhamdu lillahi");
  });
});

describe("searchDuas", () => {
  it("finds entries by English translation", () => {
    const hits = searchDuas(catalogue, "clothed");
    expect(hits.map((hit) => hit.entry.id)).toEqual(["entry-000002"]);
    expect(hits[0].chapter.id).toBe("chapter-000002");
  });

  it("finds Arabic text typed without diacritics", () => {
    const hits = searchDuas(catalogue, "الحمد لله");
    expect(hits).toHaveLength(2);
  });

  it("returns nothing for an empty query", () => {
    expect(searchDuas(catalogue, "   ")).toEqual([]);
  });

  it("honours the result limit", () => {
    expect(searchDuas(catalogue, "الحمد", 1)).toHaveLength(1);
  });
});

describe("filterChapters", () => {
  it("returns all chapters when the query is empty", () => {
    expect(filterChapters(catalogue, "")).toHaveLength(2);
  });

  it("matches chapter titles only", () => {
    const chapters = filterChapters(catalogue, "dressed");
    expect(chapters.map((chapter) => chapter.number)).toEqual([2]);
  });
});

describe("countEntries", () => {
  it("counts entries across chapters", () => {
    expect(countEntries(catalogue)).toBe(2);
  });
});

describe("urduEntryTitle", () => {
  it("translates titles and keeps the variant count", () => {
    expect(
      urduEntryTitle("Invocations for the beginning of the prayer (2 of 6)")
    ).toBe("نماز شروع کرنے کی دعائیں (2 از 6)");
    expect(urduEntryTitle("Invocation for anger")).toBe("غصے کی دعا");
    expect(urduEntryTitle("Unmapped title")).toBe("Unmapped title");
  });
});

describe("chapterTitle", () => {
  it("uses the Urdu chapter title whenever one exists", () => {
    expect(chapterTitle(catalogue.chapters[0])).toBe("بیدار ہونے کی دعائیں");
    expect(chapterTitle({ id: "unknown", title: "Unknown chapter" })).toBe(
      "Unknown chapter"
    );
  });
});
