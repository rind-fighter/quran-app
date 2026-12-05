/**
 * `fetch` with a hard timeout.
 *
 * The public Quran, translation and prayer APIs sometimes accept a connection
 * and then never answer; without a deadline the reader spinner or the prayer
 * panel waits forever. The caller's own AbortSignal (if any) still wins.
 */
export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15_000
): Promise<Response> {
  const controller = new AbortController();
  const outer = init.signal;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const abortFromCaller = () => controller.abort(outer?.reason);
  if (outer) {
    if (outer.aborted) abortFromCaller();
    else outer.addEventListener("abort", abortFromCaller, { once: true });
  }

  timer = setTimeout(() => {
    controller.abort(
      new DOMException(`Request timed out after ${timeoutMs}ms`, "TimeoutError")
    );
  }, timeoutMs);

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    outer?.removeEventListener("abort", abortFromCaller);
  });
}
