import type { PrayerLocation } from "./usePrayerAlerts";

const DB_NAME = "quran-app";
const DB_VERSION = 1;
const STORE = "kv";
const SETTINGS_KEY = "prayer-settings";
const IMMEDIATE_CHECK_KEY = "immediate-check-timestamp";

export const PERIODIC_SYNC_TAG = "prayer-check";

/** Fired when a newly deployed service worker is installed and waiting. */
export const UPDATE_READY_EVENT = "quran:update-ready";
/** Chromium enforces a large minimum; anything smaller is rejected or clamped */
const PERIODIC_SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;
/** Minimum interval between manual immediate checks (prevents spam) */
export const IMMEDIATE_CHECK_MIN_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export type ImmediateCheckResult =
  "sent" | "throttled" | "unsupported" | "failed";
export interface BackgroundSettings {
  enabled: boolean;
  sound: boolean;
  location: PrayerLocation | null;
  /** UI language for background notifications. */
  locale?: "en" | "ar" | "ur";
}

export type PeriodicSyncStatus =
  "unknown" | "registered" | "unsupported" | "denied" | "failed";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * IndexedDB connections are not garbage collected, so every open is closed
 * again once its transaction settles; otherwise a version change elsewhere is
 * blocked and the handle leaks until the tab is reloaded.
 */
async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

interface PeriodicSyncCapableRegistration extends ServiceWorkerRegistration {
  periodicSync?: {
    register: (tag: string, options?: { minInterval: number }) => Promise<void>;
    unregister: (tag: string) => Promise<void>;
  };
}

export function isServiceWorkerSupported(): boolean {
  return "serviceWorker" in navigator;
}

export function isPeriodicSyncSupported(): boolean {
  return (
    isServiceWorkerSupported() &&
    "periodicSync" in
      (ServiceWorkerRegistration.prototype as PeriodicSyncCapableRegistration)
  );
}

export function isInstalled(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function announceUpdate() {
  try {
    window.dispatchEvent(new Event(UPDATE_READY_EVENT));
  } catch {
    // Ignore environments without a real window.
  }
}

/** Activates the waiting worker and reloads onto the new version. */
export async function applyUpdate(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.waiting?.postMessage({ type: "skip-waiting" });
  } catch {
    // Reloading still picks up the new page assets.
  }
  window.location.reload();
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isServiceWorkerSupported()) return null;

  try {
    // BASE_URL keeps the worker (and its scope) inside the deployed sub-path.
    const base = import.meta.env.BASE_URL;
    const registration = await navigator.serviceWorker.register(base + "sw.js", {
      scope: base,
    });

    // A waiting worker only matters when this page is already controlled;
    // otherwise it is the first install.
    const watch = (worker: ServiceWorker | null) => {
      worker?.addEventListener("statechange", () => {
        if (
          worker.state === "installed" &&
          navigator.serviceWorker.controller
        ) {
          announceUpdate();
        }
      });
    };
    watch(registration.installing);
    registration.addEventListener("updatefound", () =>
      watch(registration.installing)
    );
    if (registration.waiting && navigator.serviceWorker.controller) {
      announceUpdate();
    }

    return registration;
  } catch {
    return null;
  }
}

/**
 * Mirrors alert settings where the service worker can read them.
 * Service workers cannot see localStorage, so the same data goes to IndexedDB.
 */
export async function syncBackgroundSettings(
  settings: BackgroundSettings
): Promise<void> {
  if (!isServiceWorkerSupported()) return;

  try {
    await idbSet(SETTINGS_KEY, settings);
  } catch {
    return;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.active?.postMessage({
      type: "prayer-settings",
      payload: settings,
    });
  } catch {
    // The worker will read the IndexedDB copy on its next run anyway.
  }
}

/**
 * Registers the periodic background check. Only Chromium browsers that have the
 * app installed will honour it, and they schedule it on their own terms.
 */
export async function ensurePeriodicSync(): Promise<PeriodicSyncStatus> {
  if (!isPeriodicSyncSupported()) return "unsupported";

  try {
    const registration = (await navigator.serviceWorker.getRegistration()) as
      PeriodicSyncCapableRegistration | undefined;

    if (!registration?.periodicSync) return "unsupported";

    const permission = await navigator.permissions.query({
      name: "periodic-background-sync" as PermissionName,
    });
    if (permission.state === "denied") return "denied";

    await registration.periodicSync.register(PERIODIC_SYNC_TAG, {
      minInterval: PERIODIC_SYNC_INTERVAL_MS,
    });
    return "registered";
  } catch {
    return "failed";
  }
}

/**
 * Asks the worker to run a check right away (used while the app is open).
 * Returns what actually happened so the UI can tell the reader instead of
 * appearing to do nothing.
 */
export async function requestImmediateCheck(
  options: { record?: boolean } = {}
): Promise<ImmediateCheckResult> {
  if (!isServiceWorkerSupported()) return "unsupported";

  // Throttle: don't check more than once per minimum interval
  let lastCheck: number | null = null;
  try {
    lastCheck = await getImmediateCheckTimestamp();
  } catch {
    // A broken IndexedDB must not block the check itself.
    lastCheck = null;
  }
  if (lastCheck && Date.now() - lastCheck < IMMEDIATE_CHECK_MIN_INTERVAL_MS) {
    return "throttled";
  }

  let worker: ServiceWorker | null = null;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    worker = registration?.active ?? null;
  } catch {
    worker = null;
  }
  if (!worker) return "failed";

  try {
    worker.postMessage({ type: "check-prayers" });
  } catch {
    return "failed";
  }

  try {
    // Record the time of this manual check so we don't spam the worker. Hidden-tab
    // checks opt out, so they don't throttle an explicit "Check now" press.
    if (options.record !== false) await setImmediateCheckTimestamp();
  } catch {
    // Throttling is best effort; the message already went out.
  }

  return "sent";
}

/** Gets the timestamp of the last manual immediate check from IndexedDB */
async function getImmediateCheckTimestamp(): Promise<number | null> {
  const db = await openDb();
  try {
    return await new Promise<number | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(IMMEDIATE_CHECK_KEY);
      request.onsuccess = () => resolve((request.result as number) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Sets the timestamp of the last manual immediate check in IndexedDB */
async function setImmediateCheckTimestamp(): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(Date.now(), IMMEDIATE_CHECK_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
