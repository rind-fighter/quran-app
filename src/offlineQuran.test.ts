import { afterEach, describe, expect, it, vi } from "vitest";
import {
  countCachedSurahs,
  enableOfflineAuto,
  ensureOfflineQuran,
  getOfflineQuranState,
  prefetchQuran,
  refreshOfflineQuran,
  startOfflineQuran,
  subscribeOfflineQuran,
  surahCacheUrls,
  TOTAL_SURAHS,
} from "./offlineQuran";

/** Minimal stand-in for the Cache API, which jsdom does not implement. */
class FakeCache {
  readonly entries = new Map<string, unknown>();

  async put(key: string, value: unknown) {
    this.entries.set(String(key), value);
  }

  async match(key: string) {
    return this.entries.get(String(key));
  }

  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }) as Request);
  }
}

function installCache(): FakeCache {
  const cache = new FakeCache();
  vi.stubGlobal("caches", {
    open: async () => cache,
    keys: async () => ["quran-data-v1"],
    delete: async () => true,
  } as unknown as CacheStorage);
  return cache;
}

/** Records every URL fetched; `fail` forces a network error for matching URLs. */
function installFetch(fail?: (url: string) => boolean): string[] {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = String(input);
      calls.push(url);
      if (fail?.(url)) throw new Error("network down");
      return { ok: true, status: 200 } as Response;
    })
  );
  return calls;
}

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value,
  });
}

function setConnection(value: { saveData?: boolean; effectiveType?: string }) {
  Object.defineProperty(navigator, "connection", {
    configurable: true,
    value,
  });
}

/** Same as installFetch, but the status can depend on the URL and attempt. */
function installStatusFetch(
  statusFor: (url: string, attempt: number) => number
): string[] {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = String(input);
      calls.push(url);
      const attempt = calls.filter((call) => call === url).length;
      const status = statusFor(url, attempt);
      return { ok: status >= 200 && status < 300, status } as Response;
    })
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setOnline(true);
  delete (navigator as { connection?: unknown }).connection;
});

describe("offline Quran prefetch", () => {
  it("builds the same cache keys the reader reads", () => {
    const urls = surahCacheUrls(2);
    expect(urls).toEqual([
      "https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number=2",
      "https://api.alquran.cloud/v1/surah/2/editions/en.sahih,ur.jalandhry",
    ]);
  });

  it("reports nothing saved before the first download", async () => {
    installCache();
    expect(await countCachedSurahs()).toBe(0);
  });

  it("downloads all 114 surahs exactly once", async () => {
    installCache();
    const calls = installFetch();

    const result = await prefetchQuran();

    expect(result).toEqual({
      saved: TOTAL_SURAHS,
      failed: [],
      aborted: false,
      catalogFailed: false,
    });
    expect(calls).toHaveLength(TOTAL_SURAHS * 2 + 1);
    expect(await countCachedSurahs()).toBe(TOTAL_SURAHS);
  });

  it("skips surahs that are already cached", async () => {
    installCache();
    const calls = installFetch();

    await prefetchQuran();
    const second = await prefetchQuran();

    expect(calls).toHaveLength(TOTAL_SURAHS * 2 + 1);
    expect(second).toEqual({
      saved: 0,
      failed: [],
      aborted: false,
      catalogFailed: false,
    });
  });

  it("reports progress as surahs finish", async () => {
    installCache();
    installFetch();
    const progress: Array<{ done: number; total: number }> = [];

    await prefetchQuran({ onProgress: (next) => progress.push(next) });

    expect(progress[0]).toEqual({ done: 0, total: TOTAL_SURAHS });
    expect(progress.at(-1)).toEqual({
      done: TOTAL_SURAHS,
      total: TOTAL_SURAHS,
    });
  });

  it("keeps going past a failing surah and retries only that one", async () => {
    installCache();
    const failing = surahCacheUrls(2)[0];
    installFetch((url) => url === failing);

    const first = await prefetchQuran();
    expect(first.saved).toBe(TOTAL_SURAHS - 1);
    expect(first.failed).toEqual([2]);
    expect(await countCachedSurahs()).toBe(TOTAL_SURAHS - 1);

    // Network recovers: the retry should only ask for the missing surah.
    const retryCalls = installFetch();
    const retry = await prefetchQuran();
    expect(retry).toEqual({
      saved: 1,
      failed: [],
      aborted: false,
      catalogFailed: false,
    });
    expect(retryCalls).toHaveLength(2);
    expect(await countCachedSurahs()).toBe(TOTAL_SURAHS);
  });

  it("retries a rate-limited request once", async () => {
    installCache();
    const throttled = surahCacheUrls(2)[0];
    const calls = installStatusFetch((url, attempt) =>
      url === throttled && attempt === 1 ? 429 : 200
    );

    const result = await prefetchQuran();

    expect(result.failed).toEqual([]);
    expect(result.saved).toBe(TOTAL_SURAHS);
    expect(calls.filter((url) => url === throttled)).toHaveLength(2);
  });

  it("does not retry a request that will never succeed", async () => {
    installCache();
    const missing = surahCacheUrls(3)[0];
    const calls = installStatusFetch((url) => (url === missing ? 404 : 200));

    const result = await prefetchQuran();

    expect(result.failed).toEqual([3]);
    expect(calls.filter((url) => url === missing)).toHaveLength(1);
  });

  it("stops early when aborted", async () => {
    installCache();
    installFetch();
    const controller = new AbortController();
    controller.abort();

    const result = await prefetchQuran({ signal: controller.signal });

    expect(result.aborted).toBe(true);
    expect(result.saved).toBe(0);
    expect(await countCachedSurahs()).toBe(0);
  });

  it("fails quietly when the browser has no Cache API", async () => {
    vi.stubGlobal("caches", undefined);
    installFetch();

    expect(await countCachedSurahs()).toBe(0);
    expect((await prefetchQuran()).saved).toBe(0);
  });
});

describe("background Quran download", () => {
  it("downloads without being asked and reports progress", async () => {
    installCache();
    const calls = installFetch();
    const seen: string[] = [];
    const unsubscribe = subscribeOfflineQuran(() =>
      seen.push(getOfflineQuranState().status)
    );

    await ensureOfflineQuran();
    unsubscribe();

    expect(calls).toHaveLength(TOTAL_SURAHS * 2 + 1);
    expect(seen).toContain("running");
    expect(getOfflineQuranState()).toMatchObject({
      status: "complete",
      saved: TOTAL_SURAHS,
    });
  });

  it("shares one run between concurrent callers", async () => {
    installCache();
    const calls = installFetch();

    const first = ensureOfflineQuran();
    const second = ensureOfflineQuran();
    expect(second).toBe(first);
    await first;

    expect(calls).toHaveLength(TOTAL_SURAHS * 2 + 1);
  });

  it("waits while offline and finishes once the connection returns", async () => {
    setOnline(false);
    installCache();
    const calls = installFetch();

    await ensureOfflineQuran();
    expect(getOfflineQuranState().status).toBe("deferred");
    expect(calls).toHaveLength(0);

    setOnline(true);
    await ensureOfflineQuran();
    expect(getOfflineQuranState().status).toBe("complete");
    expect(await countCachedSurahs()).toBe(TOTAL_SURAHS);
  });

  it("holds back on a data-saving connection unless clicked", async () => {
    installCache();
    setConnection({ saveData: true });
    const calls = installFetch();

    await ensureOfflineQuran();
    expect(getOfflineQuranState().status).toBe("deferred");
    expect(calls).toHaveLength(0);

    await ensureOfflineQuran({ force: true });
    expect(getOfflineQuranState().status).toBe("complete");
  });

  it("also holds back on a 2G connection", async () => {
    installCache();
    setConnection({ effectiveType: "2g" });
    const calls = installFetch();

    await ensureOfflineQuran();

    expect(getOfflineQuranState().status).toBe("deferred");
    expect(calls).toHaveLength(0);
  });

  it("drops a stale complete status when cached surahs disappear", async () => {
    installCache();
    installFetch();
    await ensureOfflineQuran();
    expect(getOfflineQuranState().status).toBe("complete");

    // Simulate storage eviction: an empty cache while state still says complete.
    installCache();
    await refreshOfflineQuran();

    expect(getOfflineQuranState()).toMatchObject({ status: "idle", saved: 0 });
  });

  it("does not download before the reader opts in", async () => {
    installCache();
    const calls = installFetch();
    vi.stubGlobal("requestIdleCallback", (callback: () => void) => {
      callback();
      return 1;
    });

    startOfflineQuran();
    await vi.waitFor(() => expect(getOfflineQuranState().status).toBe("idle"));
    expect(calls).toHaveLength(0);
  });

  it("starts after opting in and retries when the device reconnects", async () => {
    setOnline(false);
    installCache();
    const calls = installFetch();
    vi.stubGlobal("requestIdleCallback", (callback: () => void) => {
      callback();
      return 1;
    });

    startOfflineQuran();
    enableOfflineAuto();
    await vi.waitFor(() =>
      expect(getOfflineQuranState().status).toBe("deferred")
    );

    setOnline(true);
    window.dispatchEvent(new Event("online"));

    await vi.waitFor(() =>
      expect(getOfflineQuranState().status).toBe("complete")
    );
    expect(calls).toHaveLength(TOTAL_SURAHS * 2 + 1);
  });
});
