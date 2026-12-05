import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { setLocale } from "./i18n";
import type { Ayah, SurahMeta } from "./quranApi";

const { surahs, ayahsBySurah, juzStarts } = vi.hoisted(() => {
  const surahs: SurahMeta[] = [
    {
      number: 1,
      name: "الفاتحة",
      englishName: "Al-Faatiha",
      englishNameTranslation: "The Opening",
      numberOfAyahs: 7,
      revelationType: "Meccan",
    },
    {
      number: 2,
      name: "البقرة",
      englishName: "Al-Baqara",
      englishNameTranslation: "The Cow",
      numberOfAyahs: 286,
      revelationType: "Medinan",
    },
    {
      number: 9,
      name: "التوبة",
      englishName: "At-Tawba",
      englishNameTranslation: "The Repentance",
      numberOfAyahs: 129,
      revelationType: "Medinan",
    },
  ];

  const ayah = (numberInSurah: number, page: number, arabic: string): Ayah => ({
    numberInSurah,
    globalNumber: numberInSurah,
    arabic,
    translation: `Translation of verse ${numberInSurah}.`,
    juz: 1,
    page,
    hizbQuarter: 1,
    ruku: 1,
  });

  const ayahsBySurah: Record<number, Ayah[]> = {
    1: [
      ayah(1, 1, "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"),
      ayah(2, 1, "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ"),
      ayah(3, 1, "ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"),
    ],
    // Two printed pages, so the pager has something to turn.
    2: [
      ayah(1, 2, "الم"),
      ayah(2, 2, "ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ"),
      ayah(3, 3, "ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ"),
      ayah(4, 3, "وَٱلَّذِينَ يُؤْمِنُونَ بِمَا أُنزِلَ"),
    ],
    9: [ayah(1, 187, "بَرَاءةٌ مِّنَ ٱللَّهِ")],
  };

  const juzStarts = [{ juz: 1, surah: 1, numberInSurah: 1 }];

  return { surahs, ayahsBySurah, juzStarts };
});

vi.mock("./quranApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./quranApi")>();
  return {
    ...actual,
    fetchSurahList: vi.fn(() => Promise.resolve(surahs)),
    fetchSurahAyahs: vi.fn((surahNumber: number) =>
      Promise.resolve(ayahsBySurah[surahNumber] ?? [])
    ),
    fetchJuzStarts: vi.fn(() => Promise.resolve(juzStarts)),
    fetchSajdaVerses: vi.fn(() => Promise.resolve([])),
  };
});

/** The reader uses browser APIs jsdom does not implement. */
class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

function matchMedia(query: string): MediaQueryList {
  return {
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  } as MediaQueryList;
}

const writeText = vi.fn((_text: string) => Promise.resolve());

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  setLocale("en");

  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  window.matchMedia = matchMedia;
  window.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;

  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  vi.unstubAllGlobals();
  writeText.mockClear();
});

/** The library card for a surah, as opposed to the dashboard's resume tile. */
async function surahCard(name: string): Promise<HTMLButtonElement> {
  // The list arrives from the API after the first paint.
  await waitFor(() => {
    const grid = document.querySelector(".surah-grid");
    if (!grid || grid.children.length === 0) {
      throw new Error("The surah library is still empty.");
    }
  });
  const grid = document.querySelector(".surah-grid") as HTMLElement;
  return within(grid).getByRole("button", { name: new RegExp(name) });
}

async function openSurah(name: string) {
  fireEvent.click(await surahCard(name));
  return screen.findByRole("heading", { level: 2, name: new RegExp(name) });
}

describe("App", () => {
  it("loads the surah library from the API", async () => {
    render(<App />);

    expect(await screen.findByText("Al-Faatiha")).toBeTruthy();
    expect(await surahCard("Al-Baqara")).toBeTruthy();
    expect(screen.getByText("The Repentance")).toBeTruthy();
  });

  it("opens a surah and renders its verses with translation", async () => {
    render(<App />);
    await openSurah("Al-Faatiha");

    expect(await screen.findByText("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ")).toBeTruthy();
    expect(screen.getByText("Translation of verse 2.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play ayah 1" })).toBeTruthy();
    // The library is replaced by the reader.
    expect(document.querySelector(".surah-grid")).toBeNull();
  });

  it("marks a verse as a bookmark and lists it in the panel", async () => {
    render(<App />);
    await openSurah("Al-Faatiha");

    fireEvent.click(
      await screen.findByRole("button", { name: "Bookmark ayah 2" })
    );
    expect(
      screen.getByRole("button", { name: /Bookmarks \(1\)/ })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Bookmarks \(1\)/ }));
    expect(await screen.findByText("Al-Faatiha 1:2")).toBeTruthy();
  });

  it("copies a verse and announces it", async () => {
    render(<App />);
    await openSurah("Al-Faatiha");

    fireEvent.click(await screen.findByRole("button", { name: "Copy ayah 1" }));

    await screen.findByText("Verse copied to the clipboard.");
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain("Translation of verse 1.");
  });

  it("switches the reader header to Arabic with the locale", async () => {
    render(<App />);
    await openSurah("Al-Faatiha");

    fireEvent.change(screen.getByLabelText("Language"), {
      target: { value: "ar" },
    });

    expect(
      await screen.findByRole("heading", { level: 2, name: /سورة الفاتحة/ })
    ).toBeTruthy();
  });

  it("turns the mushaf pages of a long surah", async () => {
    render(<App />);
    await openSurah("Al-Baqara");

    // Both the sticky and the footer pager show the current page.
    expect((await screen.findAllByText(/Mushaf page 2/)).length).toBe(2);
    expect(screen.getByText("ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ")).toBeTruthy();
    expect(screen.queryByText("ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ")).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Next page" })[0]);

    expect((await screen.findAllByText(/Mushaf page 3/)).length).toBe(2);
    expect(screen.getByText("ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ")).toBeTruthy();
    expect(screen.queryByText("ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ")).toBeNull();
  });
});
