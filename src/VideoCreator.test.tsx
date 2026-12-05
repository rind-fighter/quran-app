import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import VideoCreator from "./VideoCreator";
import { translate, type MessageKey } from "./i18n";
import type { SurahMeta } from "./quranApi";

vi.mock("./quranApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./quranApi")>()),
  fetchSurahAyahs: vi.fn().mockRejectedValue(new Error("offline test")),
}));

const t = (key: MessageKey, vars?: Record<string, string | number>) =>
  translate("en", key, vars);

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
];

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("VideoCreator", () => {
  it("supports choosing multiple surahs and shows the selected verse total", () => {
    render(<VideoCreator surahs={surahs} onClose={vi.fn()} />);

    const createButton = screen.getByRole("button", {
      name: t("video.create"),
    });
    expect((createButton as HTMLButtonElement).disabled).toBe(true);

    const firstSurah = screen.getByText("1. Al-Faatiha").closest("label");
    const secondSurah = screen.getByText("2. Al-Baqara").closest("label");
    if (!firstSurah || !secondSurah)
      throw new Error("Surah choices were not rendered.");

    fireEvent.click(within(firstSurah).getByRole("checkbox"));
    fireEvent.click(within(secondSurah).getByRole("checkbox"));

    expect(screen.getByText(t("video.ayahCount", { count: 293 }))).toBeTruthy();
    expect((createButton as HTMLButtonElement).disabled).toBe(false);
  });

  it("supports reordering surahs and restricting the selected ayah range", () => {
    const { container } = render(
      <VideoCreator surahs={surahs} onClose={vi.fn()} />
    );
    const firstSurah = screen.getByText("1. Al-Faatiha").closest("label");
    const secondSurah = screen.getByText("2. Al-Baqara").closest("label");
    if (!firstSurah || !secondSurah)
      throw new Error("Surah choices were not rendered.");
    fireEvent.click(within(firstSurah).getByRole("checkbox"));
    fireEvent.click(within(secondSurah).getByRole("checkbox"));

    fireEvent.change(screen.getByLabelText("Start ayah Al-Faatiha"), {
      target: { value: "3" },
    });
    expect(screen.getByText(t("video.ayahCount", { count: 291 }))).toBeTruthy();

    const moveDown = screen.getByRole("button", {
      name: "Move down Al-Faatiha",
    });
    fireEvent.click(moveDown);
    const selectedRows = container.querySelectorAll(".video-selected-surah");
    expect(selectedRows[0]?.textContent).toContain("Al-Baqara");
    expect(selectedRows[1]?.textContent).toContain("Al-Faatiha");
  });

  it("shows a preview placeholder and reports preview loading failures", async () => {
    render(<VideoCreator surahs={surahs} onClose={vi.fn()} />);
    expect(screen.getByText(t("video.previewPlaceholder"))).toBeTruthy();

    const firstSurah = screen.getByText("1. Al-Faatiha").closest("label");
    if (!firstSurah) throw new Error("Surah choice was not rendered.");
    fireEvent.click(within(firstSurah).getByRole("checkbox"));

    expect(await screen.findByText(t("video.previewError"))).toBeTruthy();
  });

  it("exposes the reciter, speed, layout, background, and translation settings", () => {
    render(
      <VideoCreator
        surahs={surahs}
        onClose={vi.fn()}
        readerFontSize={2.4}
        readerTranslationVisible={false}
        readerTranslationLanguage="both"
      />
    );

    expect(screen.getByLabelText(t("video.reciter"))).toBeTruthy();
    expect(screen.getByLabelText(t("video.speed"))).toBeTruthy();
    expect(screen.getByLabelText(t("video.layout"))).toBeTruthy();
    expect(screen.getByLabelText(t("video.resolution"))).toBeTruthy();
    const exportFormat = screen.getByLabelText(
      t("video.exportFormat")
    ) as HTMLSelectElement;
    expect(exportFormat.value).toBe("video");
    fireEvent.change(exportFormat, { target: { value: "mp3" } });
    expect(exportFormat.value).toBe("mp3");
    expect(
      screen.getByRole("button", { name: t("video.createMp3") })
    ).toBeTruthy();
    expect(
      (screen.getByLabelText(t("video.textAlignment")) as HTMLSelectElement)
        .value
    ).toBe("center");
    expect(
      (screen.getByLabelText(t("video.showTranslation")) as HTMLInputElement)
        .checked
    ).toBe(false);
    expect(
      (screen.getByLabelText(t("video.background")) as HTMLSelectElement).value
    ).toBe("reader");
    const patternSelect = screen.getByLabelText(
      t("video.pattern")
    ) as HTMLSelectElement;
    expect(patternSelect.querySelector('option[value="aurora"]')).toBeTruthy();
    fireEvent.change(patternSelect, { target: { value: "aurora" } });
    expect(patternSelect.value).toBe("aurora");
    const frameSelect = screen.getByLabelText(
      t("video.frame")
    ) as HTMLSelectElement;
    expect(frameSelect.querySelector('option[value="royal"]')).toBeTruthy();
    fireEvent.change(frameSelect, { target: { value: "royal" } });
    expect(frameSelect.value).toBe("royal");
    expect(
      (
        screen.getByLabelText(t("video.background")) as HTMLSelectElement
      ).querySelector('option[value="clay"]')
    ).toBeTruthy();
    expect(
      (
        screen.getByLabelText(
          t("video.translationLanguage")
        ) as HTMLSelectElement
      ).value
    ).toBe("both");
    expect(
      (screen.getByLabelText(/Arabic font size/) as HTMLInputElement).value
    ).toBe("68");
    expect(screen.getByLabelText(/Translation font size/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(t("video.resolution")), {
      target: { value: "4k" },
    });
    expect(screen.getByText("3840 × 2160")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(t("video.layout")), {
      target: { value: "portrait" },
    });
    expect(screen.getByText("2160 × 3840")).toBeTruthy();
  });

  it("starts with the reader's translation visibility", () => {
    const off = render(
      <VideoCreator
        surahs={surahs}
        onClose={vi.fn()}
        readerTranslationVisible={false}
      />
    );
    expect(
      (screen.getByLabelText(t("video.showTranslation")) as HTMLInputElement)
        .checked
    ).toBe(false);
    off.unmount();

    render(
      <VideoCreator
        surahs={surahs}
        onClose={vi.fn()}
        readerTranslationVisible
      />
    );
    expect(
      (screen.getByLabelText(t("video.showTranslation")) as HTMLInputElement)
        .checked
    ).toBe(true);
  });

  it("closes the creator when requested", () => {
    const onClose = vi.fn();
    render(<VideoCreator surahs={surahs} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: t("panel.close") }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
