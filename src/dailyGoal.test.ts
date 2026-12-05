import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DAILY_GOAL_KEY,
  GOAL_PROGRESS_KEY,
  readDailyGoal,
  readGoalProgress,
  recordAyahRead,
  saveDailyGoal,
} from "./dailyGoal";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe("daily goal progress", () => {
  it("starts at zero", () => {
    expect(readGoalProgress()).toBe(0);
  });

  it("counts each ayah once and returns the running total", () => {
    expect(recordAyahRead(1)).toBe(1);
    expect(recordAyahRead(2)).toBe(2);
    expect(recordAyahRead(2)).toBe(2);
    expect(readGoalProgress()).toBe(2);
  });

  it("ignores values that are not ayah numbers", () => {
    expect(recordAyahRead(0)).toBe(0);
    expect(recordAyahRead(-3)).toBe(0);
    expect(recordAyahRead(1.5)).toBe(0);
    expect(readGoalProgress()).toBe(0);
  });

  it("restarts when the stored progress is from another day", () => {
    localStorage.setItem(
      GOAL_PROGRESS_KEY,
      JSON.stringify({ date: "2000-01-01", ayahs: [1, 2, 3] })
    );
    expect(readGoalProgress()).toBe(0);
    expect(recordAyahRead(4)).toBe(1);
  });

  it("survives stored progress that is not in the new shape", () => {
    localStorage.setItem(GOAL_PROGRESS_KEY, "7");
    expect(readGoalProgress()).toBe(0);
    expect(recordAyahRead(5)).toBe(1);
  });
});

describe("daily goal target", () => {
  it("defaults to five ayahs", () => {
    expect(readDailyGoal()).toBe(5);
  });

  it("persists a saved target", () => {
    saveDailyGoal(20);
    expect(readDailyGoal()).toBe(20);
    expect(localStorage.getItem(DAILY_GOAL_KEY)).toBe("20");
  });

  it("falls back for values that are not goals", () => {
    localStorage.setItem(DAILY_GOAL_KEY, "lots");
    expect(readDailyGoal()).toBe(5);
    localStorage.setItem(DAILY_GOAL_KEY, "-5");
    expect(readDailyGoal()).toBe(5);
  });
});
