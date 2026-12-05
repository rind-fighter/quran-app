import { describe, expect, it } from "vitest";
import {
  headingFromOrientation,
  normalizeHeading,
  qiblaBearing,
} from "./qibla";

describe("qiblaBearing", () => {
  it("matches published directions for well-known cities", () => {
    expect(qiblaBearing(51.5074, -0.1278)).toBeCloseTo(119, 0); // London
    expect(qiblaBearing(40.7128, -74.006)).toBeCloseTo(58.5, 0); // New York
    expect(qiblaBearing(-6.2088, 106.8456)).toBeCloseTo(295.2, 0); // Jakarta
    expect(qiblaBearing(30.0444, 31.2357)).toBeCloseTo(136.1, 0); // Cairo
  });

  it("returns north when standing at the Kaaba", () => {
    expect(qiblaBearing(21.4225, 39.8262)).toBeCloseTo(0, 5);
  });

  it("stays inside 0..360", () => {
    const bearing = qiblaBearing(64.1466, -21.9426); // Reykjavík
    expect(bearing).toBeGreaterThanOrEqual(0);
    expect(bearing).toBeLessThan(360);
  });
});

describe("normalizeHeading", () => {
  it("wraps negative and overflowing angles", () => {
    expect(normalizeHeading(-10)).toBe(350);
    expect(normalizeHeading(370)).toBe(10);
    expect(normalizeHeading(360)).toBe(0);
  });
});

describe("headingFromOrientation", () => {
  it("prefers the iOS compass heading", () => {
    expect(headingFromOrientation({ webkitCompassHeading: 42 })).toBe(42);
  });

  it("inverts alpha elsewhere", () => {
    expect(headingFromOrientation({ alpha: 90 })).toBe(270);
  });

  it("returns null without any heading data", () => {
    expect(headingFromOrientation({ alpha: null })).toBeNull();
  });
});
