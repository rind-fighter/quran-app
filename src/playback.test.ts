import { describe, expect, it } from "vitest";
import { nextQueueIndex } from "./playback";

describe("nextQueueIndex", () => {
  it("starts a queue from the first ayah when nothing is playing", () => {
    expect(nextQueueIndex(null, 7)).toBe(0);
  });

  it("advances to the following ayah", () => {
    expect(nextQueueIndex(0, 7)).toBe(1);
    expect(nextQueueIndex(3, 7)).toBe(4);
  });

  it("stops after the last ayah in the surah", () => {
    expect(nextQueueIndex(6, 7)).toBeNull();
  });

  it("handles a single-ayah surah", () => {
    expect(nextQueueIndex(0, 1)).toBeNull();
  });

  it("handles an empty queue", () => {
    expect(nextQueueIndex(null, 0)).toBeNull();
    expect(nextQueueIndex(0, 0)).toBeNull();
  });

  it("repeats the same ayah in repeat-one mode", () => {
    expect(nextQueueIndex(2, 7, "one")).toBe(2);
    expect(nextQueueIndex(6, 7, "one")).toBe(6);
  });

  it("wraps to the first ayah in repeat-all mode", () => {
    expect(nextQueueIndex(5, 7, "all")).toBe(6);
    expect(nextQueueIndex(6, 7, "all")).toBe(0);
    expect(nextQueueIndex(null, 7, "all")).toBe(0);
  });

  it("walks a whole surah exactly once", () => {
    const visited: number[] = [];
    let index = nextQueueIndex(null, 5);

    while (index !== null) {
      visited.push(index);
      index = nextQueueIndex(index, 5);
    }

    expect(visited).toEqual([0, 1, 2, 3, 4]);
  });
});
