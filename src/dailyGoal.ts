/**
 * Daily reading goal: the target in ayahs plus the ayahs reached today.
 *
 * Progress is keyed by calendar date, so the count starts again on a new day.
 * An ayah counts once per day no matter how often it scrolls back into view.
 */
import { localDateKey } from "./dateKey";

export const DAILY_GOAL_KEY = "quran_daily_goal";

/** Ayahs reached today. Older builds wrote a plain number here; those are ignored. */
export const GOAL_PROGRESS_KEY = "quran_read_goal";

interface StoredProgress {
  date: string;
  ayahs: number[];
}

function todayKey(date = new Date()): string {
  return localDateKey(date);
}

function readStoredProgress(): StoredProgress {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(GOAL_PROGRESS_KEY) ?? "null"
    );
    if (parsed?.date === todayKey() && Array.isArray(parsed.ayahs)) {
      return {
        date: parsed.date,
        ayahs: parsed.ayahs.filter((value: unknown): value is number =>
          Number.isInteger(value)
        ),
      };
    }
  } catch {
    // Corrupt or unavailable storage means no progress yet today.
  }
  return { date: todayKey(), ayahs: [] };
}

/** Ayahs reached today. */
export function readGoalProgress(): number {
  return readStoredProgress().ayahs.length;
}

/** Counts one ayah for today (once) and returns today's total. */
export function recordAyahRead(globalNumber: number): number {
  if (!Number.isInteger(globalNumber) || globalNumber <= 0) {
    return readGoalProgress();
  }

  const progress = readStoredProgress();
  if (progress.ayahs.includes(globalNumber)) return progress.ayahs.length;

  progress.ayahs.push(globalNumber);
  try {
    localStorage.setItem(GOAL_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage may be unavailable. The count is returned for this call, but
    // progress is re-read from storage next time, so it will not be remembered.
  }
  return progress.ayahs.length;
}

/** Saved daily target in ayahs; 0 means no goal. */
export function readDailyGoal(): number {
  try {
    const stored = localStorage.getItem(DAILY_GOAL_KEY);
    const goal = Number(stored);
    return stored !== null && Number.isInteger(goal) && goal >= 0 ? goal : 5;
  } catch {
    return 5;
  }
}

export function saveDailyGoal(goal: number) {
  try {
    localStorage.setItem(DAILY_GOAL_KEY, String(goal));
  } catch {
    // Ignore storage failures.
  }
}
