import { describe, expect, it } from "vitest";
import { normalizeSearchText } from "./searchText";

describe("normalizeSearchText", () => {
  it("folds Uthmani diacritics so plain Arabic matches", () => {
    expect(normalizeSearchText("ٱللَّهِ")).toBe(normalizeSearchText("الله"));
    expect(normalizeSearchText("ٱلرَّحْمَٰنِ")).toContain(
      normalizeSearchText("الرحمن")
    );
  });

  it("folds alef, ya and ta-marbuta variants", () => {
    expect(normalizeSearchText("إِسْرَائِيلَ")).toBe(normalizeSearchText("اسرائيل"));
    expect(normalizeSearchText("رَحْمَة")).toBe(normalizeSearchText("رحمه"));
  });

  it("removes tatweel and collapses whitespace", () => {
    expect(normalizeSearchText("الـــله")).toBe("الله");
    expect(normalizeSearchText("  Musa   said ")).toBe("musa said");
  });
});
