/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { READING_STYLES } from "./useSettings";

/** Read the design tokens directly because jsdom does not apply stylesheets. */
const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

const STANDARD_PAGE_WIDTH = 1000;
const PRESETS = {
  compact: STANDARD_PAGE_WIDTH,
  focus: STANDARD_PAGE_WIDTH,
  traditional: STANDARD_PAGE_WIDTH,
  classic: STANDARD_PAGE_WIDTH,
  comfort: STANDARD_PAGE_WIDTH,
  spacious: STANDARD_PAGE_WIDTH,
} as const;

function token(body: string, name: string): number | null {
  const match = body.match(new RegExp(`${name}:\\s*([\\d.]+)(?:px)?;`));
  return match ? Number(match[1]) : null;
}

function presetTokens(name: "reading-width" | "arabic-leading") {
  const values: Record<string, number> = {};

  // Classic is the :root default rather than a [data-reading-style] block.
  const base = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  const baseValue = token(base, `--${name}`);
  if (baseValue !== null) values.classic = baseValue;

  const blocks = css.matchAll(
    /:root\[data-reading-style="([a-z]+)"\]\s*\{([\s\S]*?)\n\}/g
  );
  for (const [, id, body] of blocks) {
    const value = token(body, `--${name}`);
    if (value !== null) values[id] = value;
  }

  return values;
}

describe("standard reader page width", () => {
  it("keeps the same 1000px page width for every reading preset", () => {
    expect(presetTokens("reading-width")).toEqual(PRESETS);
  });
});

describe("display tooltip metadata", () => {
  it("uses the standard reader page width", () => {
    const widths = presetTokens("reading-width");
    for (const preset of READING_STYLES) {
      expect(preset.width, preset.id).toBe(widths[preset.id]);
      expect(preset.width, preset.id).toBe(STANDARD_PAGE_WIDTH);
    }
  });

  it("mirrors each preset's CSS Arabic leading", () => {
    const leading = presetTokens("arabic-leading");
    for (const preset of READING_STYLES) {
      expect(preset.leading, preset.id).toBe(leading[preset.id]);
    }
  });
});
