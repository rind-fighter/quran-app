import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "./i18n";
import type { SurahMeta } from "./quranApi";
import SurahLibrary from "./SurahLibrary";

const surahs: SurahMeta[] = [
  {
    number: 1,
    name: "سُورَةُ ٱلْفَاتِحَةِ",
    englishName: "Al-Faatiha",
    englishNameTranslation: "The Opening",
    numberOfAyahs: 7,
    revelationType: "Meccan",
  },
  {
    number: 2,
    name: "سُورَةُ البَقَرَةِ",
    englishName: "Al-Baqara",
    englishNameTranslation: "The Cow",
    numberOfAyahs: 286,
    revelationType: "Medinan",
  },
];

function props() {
  return {
    surahs,
    surahsError: null,
    juzStarts: [],
    juzLoading: false,
    juzFailed: false,
    onLoadJuz: vi.fn(),
    onOpenSurah: vi.fn(),
  };
}

afterEach(cleanup);

describe("SurahLibrary", () => {
  it("filters the grid and opens the chosen surah", () => {
    const onOpenSurah = vi.fn();
    render(<SurahLibrary {...props()} onOpenSurah={onOpenSurah} />);

    fireEvent.change(
      screen.getByPlaceholderText(translate("en", "sidebar.filter")),
      { target: { value: "baqara" } }
    );
    expect(screen.queryByText("Al-Faatiha")).toBeNull();
    fireEvent.click(screen.getByText("Al-Baqara"));
    expect(onOpenSurah).toHaveBeenCalledWith(2, "Al-Baqara", undefined);
  });

  it("loads juz data on first open", () => {
    const onLoadJuz = vi.fn();
    render(<SurahLibrary {...props()} onLoadJuz={onLoadJuz} />);

    fireEvent.click(
      screen.getByRole("tab", { name: translate("en", "home.juzTab") })
    );
    expect(onLoadJuz).toHaveBeenCalledTimes(1);
  });
});
