import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BACKGROUND_STYLES,
  BORDER_STYLES,
  MAX_ARABIC_SIZE,
  MIN_ARABIC_SIZE,
  READING_STYLES,
  THEMES,
} from "./useSettings";

// index.html applies the saved look before the first paint to avoid a flash.
// Its hard-coded lists must match the runtime constants exactly.
const html = readFileSync(join(process.cwd(), "index.html"), "utf8");

function listFrom(name: string): string[] {
  const match = html.match(new RegExp(`var ${name} = \\[([^\\]]*)\\]`));
  if (!match) throw new Error(`index.html is missing the ${name} list`);
  return Array.from(match[1].matchAll(/"([^"]+)"/g), (entry) => entry[1]);
}

describe("pre-paint settings", () => {
  it("lists the same themes", () => {
    expect(listFrom("themes")).toEqual(THEMES.map((theme) => theme.id));
  });

  it("lists the same reading styles", () => {
    expect(listFrom("styles")).toEqual(READING_STYLES.map((style) => style.id));
  });

  it("lists the same borders and backgrounds", () => {
    expect(listFrom("borders")).toEqual(BORDER_STYLES);
    expect(listFrom("backgrounds")).toEqual(BACKGROUND_STYLES);
  });

  it("accepts the same Arabic size range", () => {
    expect(html).toContain(`size >= ${MIN_ARABIC_SIZE}`);
    expect(html).toContain(`size <= ${MAX_ARABIC_SIZE}`);
  });
});
