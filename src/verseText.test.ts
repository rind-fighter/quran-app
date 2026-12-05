import { afterEach, describe, expect, it, vi } from "vitest";
import { formatVerseText, writeClipboard } from "./verseText";

describe("formatVerseText", () => {
  it("keeps the Arabic, translation and attributed reference", () => {
    const text = formatVerseText({
      arabic: "بِسْمِ ٱللَّهِ",
      translation: "In the name of Allah.",
      surah: 1,
      numberInSurah: 1,
    });

    expect(text).toBe(
      "بِسْمِ ٱللَّهِ\n\nIn the name of Allah.\n\n— Quran 1:1 · Saheeh International"
    );
  });
});

describe("writeClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("uses the async clipboard when it is available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    await expect(writeClipboard("ayah")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("ayah");
  });

  it("falls back to execCommand when the clipboard is denied", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand = execCommand;

    await expect(writeClipboard("ayah")).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("reports failure without throwing when both paths fail", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    document.execCommand = vi.fn(() => {
      throw new Error("unsupported");
    });

    await expect(writeClipboard("ayah")).resolves.toBe(false);
  });
});
