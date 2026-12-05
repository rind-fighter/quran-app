import { describe, expect, it } from "vitest";
import { formatDigits } from "./formatDigits";

describe("formatDigits", () => {
  it("leaves English digits untouched", () => {
    expect(formatDigits(286, "en")).toBe("286");
    expect(formatDigits("2:142", "en")).toBe("2:142");
  });

  it("converts every digit for Arabic", () => {
    expect(formatDigits(0, "ar")).toBe("٠");
    expect(formatDigits(286, "ar")).toBe("٢٨٦");
    expect(formatDigits("2:142", "ar")).toBe("٢:١٤٢");
  });

  it("converts every digit to Urdu-Indic digits for Urdu", () => {
    expect(formatDigits(0, "ur")).toBe("۰");
    expect(formatDigits(286, "ur")).toBe("۲۸۶");
    expect(formatDigits("2:142", "ur")).toBe("۲:۱۴۲");
  });

  it("keeps non-numeric text intact", () => {
    expect(formatDigits("Juz 3", "ar")).toBe("Juz ٣");
    expect(formatDigits("Juz 3", "ur")).toBe("Juz ۳");
  });
});
