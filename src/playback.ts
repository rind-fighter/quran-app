/** Repeat scope for the audio queue */
export type RepeatMode = "off" | "one" | "all";

/**
 * Works out which ayah to play after the current one finishes.
 * Returns null when the queue is exhausted.
 */
export function nextQueueIndex(
  current: number | null,
  length: number,
  repeat: RepeatMode = "off"
): number | null {
  if (length <= 0) return null;
  if (current === null) return 0;

  if (repeat === "one") return current;

  const next = current + 1;
  if (next < length) return next;

  return repeat === "all" ? 0 : null;
}
