import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DailyVerseCard from "./DailyVerseCard";
import { setLocale, translate } from "./i18n";
import type { SurahMeta } from "./quranApi";

const daily = vi.hoisted(() => ({
  current: {
    status: "loading",
    reference: { surah: 1, ayah: 1 },
  } as Record<string, unknown>,
}));

vi.mock("./useDailyAyah", () => ({
  useDailyAyah: () => daily.current,
}));

const image = vi.hoisted(() => ({ render: vi.fn() }));

vi.mock("./verseCardImage", () => ({
  renderVerseImage: image.render,
}));

const fatiha: SurahMeta = {
  number: 1,
  name: "سُورَةُ ٱلْفَاتِحَةِ",
  englishName: "Al-Faatiha",
  englishNameTranslation: "The Opening",
  numberOfAyahs: 7,
  revelationType: "Meccan",
};

const ayah = {
  globalNumber: 1,
  arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ",
  translation:
    "In the name of Allah, the Entirely Merciful, the Especially Merciful.",
  translationUrdu: "اللہ کے نام سے جو بڑا مہربان نہایت رحم والا ہے۔",
};

beforeEach(() => {
  image.render.mockReset();
  image.render.mockResolvedValue(new Blob(["png"], { type: "image/png" }));
  daily.current = {
    status: "ready",
    reference: { surah: 1, ayah: 1 },
    ayah,
  };
});

afterEach(() => {
  cleanup();
  setLocale("en");
  Object.defineProperty(navigator, "clipboard", {
    value: undefined,
    configurable: true,
  });
  Object.defineProperty(navigator, "share", {
    value: undefined,
    configurable: true,
  });
});

describe("DailyVerseCard", () => {
  it("shows the Arabic verse, translation and reference", () => {
    render(<DailyVerseCard surahs={[fatiha]} onOpenSurah={vi.fn()} />);

    expect(screen.getByText(ayah.arabic)).toBeTruthy();
    expect(screen.getByText(ayah.translation)).toBeTruthy();
    expect(screen.getByText(ayah.translationUrdu)).toBeTruthy();
    expect(
      screen.getByText(`${fatiha.englishName} · 1:1`, { exact: false })
    ).toBeTruthy();
    expect(screen.getByText(translate("en", "dash.openVerse"))).toBeTruthy();
  });

  it("opens the verse at its ayah", () => {
    const onOpenSurah = vi.fn();
    render(<DailyVerseCard surahs={[fatiha]} onOpenSurah={onOpenSurah} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: translate("en", "dash.openVerse"),
      })
    );
    expect(onOpenSurah).toHaveBeenCalledWith(1, "Al-Faatiha", 1);
  });

  it("copies the verse with its reference", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<DailyVerseCard surahs={[fatiha]} onOpenSurah={vi.fn()} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: translate("en", "ayah.copyTitle"),
      })
    );

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain(ayah.arabic);
    expect(text).toContain(ayah.translation);
    expect(text).toContain(ayah.translationUrdu);
    expect(text).toContain("Quran 1:1");
    expect(
      await screen.findByText(translate("en", "ayah.copied"))
    ).toBeTruthy();
  });

  it("shares the verse through the share sheet when available", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      value: share,
      configurable: true,
    });
    render(<DailyVerseCard surahs={[fatiha]} onOpenSurah={vi.fn()} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: translate("en", "ayah.shareTitle"),
      })
    );

    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0]).toEqual({
      text: expect.stringContaining("Quran 1:1"),
    });
  });

  it("saves the verse as an image when file sharing is unavailable", async () => {
    const createObjectURL = vi.fn(() => "blob:verse-card");
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: vi.fn(),
      configurable: true,
    });
    const download = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    render(<DailyVerseCard surahs={[fatiha]} onOpenSurah={vi.fn()} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: translate("en", "dash.shareImage"),
      })
    );

    await waitFor(() => expect(image.render).toHaveBeenCalledTimes(1));
    expect(image.render.mock.calls[0][0]).toMatchObject({
      arabic: ayah.arabic,
      translation: ayah.translation,
      surahName: "Al-Faatiha",
      surahNumber: 1,
      ayahNumber: 1,
    });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(translate("en", "dash.imageSaved"))
    ).toBeTruthy();

    download.mockRestore();
  });

  it("uses the Arabic surah name in the Arabic interface", () => {
    setLocale("ar");
    render(<DailyVerseCard surahs={[fatiha]} onOpenSurah={vi.fn()} />);

    expect(
      screen.getByText(`${fatiha.name} · ١:١`, { exact: false })
    ).toBeTruthy();
  });

  it("renders nothing while loading or after a failed fetch", () => {
    daily.current = { status: "loading", reference: { surah: 1, ayah: 1 } };
    const { container, rerender } = render(
      <DailyVerseCard surahs={[fatiha]} onOpenSurah={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();

    daily.current = { status: "error", reference: { surah: 1, ayah: 1 } };
    rerender(<DailyVerseCard surahs={[fatiha]} onOpenSurah={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});
