import { describe, expect, it } from "vitest";
import {
  MESSAGE_KEYS,
  MESSAGE_KEYS_AR,
  MESSAGE_KEYS_UR,
  localeDirection,
  translate,
} from "./i18n";

describe("translate", () => {
  it("returns English and Arabic strings for the same key", () => {
    expect(translate("en", "nav.prayer")).toBe("Prayer Times");
    expect(translate("ar", "nav.prayer")).toBe("أوقات الصلاة");
    expect(translate("ar", "nav.duas")).toBe("الأدعية والأذكار");
    expect(translate("ur", "nav.duas")).toBe("دعائیں و اذکار");
  });

  it("interpolates named placeholders", () => {
    expect(
      translate("en", "continue.target", { surah: "Al-Baqara", ayah: 255 })
    ).toBe("Al-Baqara · ayah 255");
    expect(
      translate("ar", "continue.target", { surah: "البقرة", ayah: 255 })
    ).toBe("البقرة · الآية 255");
  });

  it("leaves unknown placeholders untouched", () => {
    expect(translate("en", "continue.target", { surah: "Yasin" })).toBe(
      "Yasin · ayah {ayah}"
    );
  });

  it("defines every key in every language", () => {
    // A missing entry would silently fall back to English.
    expect(new Set(MESSAGE_KEYS_AR)).toEqual(new Set(MESSAGE_KEYS));
    expect(new Set(MESSAGE_KEYS_UR)).toEqual(new Set(MESSAGE_KEYS));
    for (const key of MESSAGE_KEYS) {
      expect(translate("ar", key).trim().length).toBeGreaterThan(0);
      expect(translate("ur", key).trim().length).toBeGreaterThan(0);
      expect(translate("en", key).trim().length).toBeGreaterThan(0);
    }
  });

  it("covers every key in both languages", () => {
    // A missing Arabic string would silently fall back to English.
    const keys = [
      "app.title",
      "reader.translation",
      "bookmarks.empty",
      "prayer.checkNow",
      "duas.repeat",
      "repeat.all",
    ] as const;
    for (const key of keys) {
      expect(translate("ar", key)).not.toBe(translate("en", key));
      expect(translate("ar", key).length).toBeGreaterThan(0);
    }
  });
});

describe("localeDirection", () => {
  it("maps Arabic and Urdu to RTL", () => {
    expect(localeDirection("ar")).toBe("rtl");
    expect(localeDirection("ur")).toBe("rtl");
    expect(localeDirection("en")).toBe("ltr");
  });
});
