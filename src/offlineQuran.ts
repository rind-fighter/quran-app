import { fetchWithTimeout } from "./http";
import { QURAN_CACHE, surahListUrl, surahSourceUrls } from "./quranApi";
import { readSetting, writeSetting } from "./storage";

/**
 * Fills the service worker's scripture cache with every surah.
 *
 * The worker already serves those two requests cache-first, so written here in
 * the page they mean any surah opens offline — not only the ones visited. The
 * cache name must stay identical to the one in `public/sw.js`.
 */
export const TOTAL_SURAHS = 114;

/** Enough parallelism to be quick without hammering the public APIs. */
const CONCURRENCY = 3;

/** Retries for one surah: the public APIs occasionally rate-limit a burst. */
const RETRY_DELAYS = [400, 1200];

function pause(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

/**
 * A rate-limited or dropped request is worth repeating; a 404 is not, so those
 * fail immediately instead of stalling the rest of the download.
 */
async function fetchWithRetry(url: string, signal?: AbortSignal) {
  let lastError: unknown = new Error(`Request failed: ${url}`);

  for (let attempt = 0; ; attempt += 1) {
    let retry = true;
    try {
      const response = await fetchWithTimeout(url, { signal }, 30_000);
      if (response.ok) return response;
      retry = response.status === 429 || response.status >= 500;
      lastError = new Error(`Request failed (${response.status}): ${url}`);
    } catch (error) {
      lastError = error;
    }

    if (!retry || attempt >= RETRY_DELAYS.length || signal?.aborted) {
      throw lastError;
    }
    await pause(RETRY_DELAYS[attempt], signal);
  }
}

export interface PrefetchProgress {
  /** Surahs finished in this run (saved or not) */
  done: number;
  /** Surahs this run has to fetch */
  total: number;
}

export interface PrefetchResult {
  /** Surahs whose text is cached now, out of this run's total */
  saved: number;
  /** Surahs that failed this run; running again retries only those */
  failed: number[];
  aborted: boolean;
  catalogFailed: boolean;
}

function surahNumbers(): number[] {
  return Array.from({ length: TOTAL_SURAHS }, (_, index) => index + 1);
}

/** The cache keys the reader will look up for this surah. */
export function surahCacheUrls(surahNumber: number): string[] {
  const urls = surahSourceUrls(surahNumber);
  return [urls.arabic, urls.translations];
}

async function quranCache(): Promise<Cache | null> {
  if (typeof caches === "undefined") return null;
  try {
    return await caches.open(QURAN_CACHE);
  } catch {
    return null;
  }
}

async function cachedUrls(cache: Cache): Promise<Set<string>> {
  try {
    return new Set((await cache.keys()).map((request) => request.url));
  } catch {
    return new Set();
  }
}

async function hasCachedCatalog(cache: Cache | null): Promise<boolean> {
  if (!cache) return false;
  try {
    return Boolean(await cache.match(surahListUrl()));
  } catch {
    return false;
  }
}

/** Surahs with both their Arabic text and translations stored. */
export async function countCachedSurahs(): Promise<number> {
  const cache = await quranCache();
  if (!cache) return 0;

  const stored = await cachedUrls(cache);
  return surahNumbers().filter((surah) =>
    surahCacheUrls(surah).every((url) => stored.has(url))
  ).length;
}

/**
 * Downloads the surahs that are not cached yet. Resolves with the outcome, so
 * the caller can offer a retry for whatever failed.
 */
export async function prefetchQuran(
  options: {
    onProgress?: (progress: PrefetchProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<PrefetchResult> {
  const cache = await quranCache();
  if (!cache) {
    return {
      saved: 0,
      failed: surahNumbers(),
      aborted: false,
      catalogFailed: true,
    };
  }

  const catalogUrl = surahListUrl();
  let catalogFailed = false;
  try {
    if (!(await cache.match(catalogUrl))) {
      const response = await fetchWithRetry(catalogUrl, options.signal);
      await cache.put(catalogUrl, response);
    }
  } catch {
    catalogFailed = true;
  }

  const stored = await cachedUrls(cache);
  const pending = surahNumbers().filter(
    (surah) => !surahCacheUrls(surah).every((url) => stored.has(url))
  );

  const failed: number[] = [];
  const total = pending.length;
  let saved = 0;
  let done = 0;
  let next = 0;

  options.onProgress?.({ done, total });

  const download = async (surah: number) => {
    const urls = surahCacheUrls(surah);
    try {
      const responses = await Promise.all(
        urls.map((url) => fetchWithRetry(url, options.signal))
      );
      for (let index = 0; index < urls.length; index += 1) {
        await cache.put(urls[index], responses[index]);
      }
      saved += 1;
    } catch {
      // Keep going: one bad surah must not stop the rest of the download.
      failed.push(surah);
    } finally {
      done += 1;
      options.onProgress?.({ done, total });
    }
  };

  const workers = Array.from(
    { length: Math.min(CONCURRENCY, total) },
    async () => {
      while (next < pending.length) {
        if (options.signal?.aborted) return;
        const surah = pending[next];
        next += 1;
        await download(surah);
      }
    }
  );
  await Promise.all(workers);

  return {
    saved,
    failed,
    aborted: Boolean(options.signal?.aborted),
    catalogFailed,
  };
}

export type OfflineStatus =
  "checking" | "idle" | "running" | "complete" | "deferred" | "error";

export interface OfflineState {
  status: OfflineStatus;
  /** Surahs with both their text and translations cached */
  saved: number;
  /** Surahs finished in the current run */
  done: number;
  /** Surahs the current run has to fetch */
  total: number;
}

/** The user opted into downloading the whole Quran; nothing downloads before. */
const AUTO_KEY = "quran_offline_auto";
let autoEnabled = readSetting(AUTO_KEY) === "on";

/** Shared so the dashboard can show the background job's live progress. */
let state: OfflineState = { status: "checking", saved: 0, done: 0, total: 0 };
const listeners = new Set<() => void>();
let inFlight: Promise<void> | null = null;
/** Set once the app has asked for the automatic download. */
let autoStarted = false;
/** One pending automatic retry for whatever a run could not fetch. */
let retryTimer: ReturnType<typeof setTimeout> | null = null;

const RETRY_AFTER_MS = 30 * 1000;

function setState(patch: Partial<OfflineState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function subscribeOfflineQuran(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOfflineQuranState(): OfflineState {
  return state;
}

/** Re-reads the cache; used when the dashboard opens. */
export async function refreshOfflineQuran(): Promise<number> {
  // A run already owns the state, and its numbers are fresher than a read that
  // started before it did.
  if (state.status === "running") return state.saved;

  const [saved, cache] = await Promise.all([countCachedSurahs(), quranCache()]);
  const hasCatalog = await hasCachedCatalog(cache);
  const latest = getOfflineQuranState().status;
  // A run may have started during the read; leave its state alone.
  if (latest !== "running") {
    const complete = saved >= TOTAL_SURAHS && hasCatalog;
    // A stale "complete" (cache evicted, or the catalog gone) must not survive
    // this read, or the dashboard would keep claiming nothing is missing.
    const status: OfflineStatus = complete
      ? "complete"
      : latest === "checking" || latest === "complete"
        ? "idle"
        : latest;
    // Keep a "deferred" or "error" status: the reason still stands.
    setState({ saved, status });
  }
  return saved;
}

function connection():
  { saveData?: boolean; effectiveType?: string } | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
}

/**
 * Automatic downloads are polite: never while offline, and not on a metered or
 * 2G connection. A manual click overrides the data-saving checks only.
 */
export function canPrefetch(force = false): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return false;
  }
  if (force) return true;

  const link = connection();
  if (link?.saveData) return false;
  if (link?.effectiveType?.includes("2g")) return false;
  // A whole-Quran download waits for Wi-Fi unless the reader asked for it.
  if ((link as { type?: string } | undefined)?.type === "cellular")
    return false;
  return true;
}

/** True once the reader opted into the automatic download. */
export function isOfflineAutoEnabled(): boolean {
  return autoEnabled;
}

/** Turns on the background download and starts it now. */
export function enableOfflineAuto(): void {
  autoEnabled = true;
  autoStarted = true;
  writeSetting(AUTO_KEY, "on");
  setState({ status: "idle", saved: state.saved });
  void ensureOfflineQuran({ force: true });
}

/** Stops future automatic downloads; cached surahs stay offline. */
export function disableOfflineAuto(): void {
  autoEnabled = false;
  writeSetting(AUTO_KEY, "off");
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  // Notify the dashboard without changing what is already saved.
  setState({ saved: state.saved });
}

async function run(saved: number): Promise<void> {
  const total = TOTAL_SURAHS - saved;
  setState({ status: "running", saved, done: 0, total });

  const result = await prefetchQuran({
    // The bar follows finished surahs; the recount below corrects for failures.
    onProgress: ({ done }) => setState({ done, saved: saved + done }),
  });

  const count = await countCachedSurahs();
  const cache = await quranCache();
  const hasCatalog = await hasCachedCatalog(cache);
  const finished = count >= TOTAL_SURAHS && hasCatalog && !result.catalogFailed;
  setState({
    saved: count,
    done: 0,
    total: 0,
    status: finished ? "complete" : result.aborted ? "idle" : "error",
  });

  // Nobody is watching a background job, so a few dropped surahs get one more
  // attempt later; the user can also press the retry button at any time.
  if (!finished && !result.aborted && autoStarted) {
    scheduleRetry();
  }
}

function scheduleRetry() {
  if (retryTimer !== null) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void ensureOfflineQuran();
  }, RETRY_AFTER_MS);
}

/**
 * Runs (or joins) the background download. Safe to call repeatedly: concurrent
 * callers share one run and the cache count decides what is still missing.
 */
export function ensureOfflineQuran(options: { force?: boolean } = {}) {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const saved = await countCachedSurahs();
    const cache = await quranCache();
    const hasCatalog = await hasCachedCatalog(cache);
    if (saved >= TOTAL_SURAHS && hasCatalog) {
      setState({ status: "complete", saved, done: 0, total: 0 });
      return;
    }
    if (!canPrefetch(options.force)) {
      setState({ status: "deferred", saved });
      return;
    }
    await run(saved);
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}

/**
 * Starts the download after the first paint, and retries by itself whenever the
 * device comes back online — the whole point is that the user never has to ask.
 */
export function startOfflineQuran(): void {
  autoStarted = true;

  const kick = () => {
    if (!autoEnabled) return;
    void ensureOfflineQuran();
  };

  // Autoloading ~230 requests on first visit is not polite without consent:
  // the dashboard offers the download, and the online listener only retries
  // once the reader has accepted it.
  if (!autoEnabled) setState({ status: "idle" });

  const idle = (
    globalThis as {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number }
      ) => number;
    }
  ).requestIdleCallback;

  // The online listener stays armed either way; the opt-in may arrive later.
  if (autoEnabled) {
    if (typeof idle === "function") {
      idle(kick, { timeout: 8000 });
    } else {
      setTimeout(kick, 2000);
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("online", kick);
  }
}
