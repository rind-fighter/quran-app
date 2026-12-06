/* Quran app service worker.
 *
 * Job: fire prayer-time notifications when the page is not open.
 *
 * What is and is not possible here: browsers provide no API to schedule a
 * notification at an exact future time (Notification Triggers was never
 * shipped). The only scheduled background hook available is Periodic
 * Background Sync, which Chromium runs for installed PWAs at its own
 * discretion — the interval is a hint, so a check may land hours later.
 * Reliable, exact-time alerts require a push server.
 */

const DB_NAME = "quran-app";
const DB_VERSION = 1;
const STORE = "kv";
const SETTINGS_KEY = "prayer-settings";
const NOTIFIED_KEY = "prayer-notified";
const IMMEDIATE_CHECK_KEY = "immediate-check-timestamp";

/** App shell cache: only same-origin GETs; API and audio stay network-only. */
const SHELL_CACHE = "quran-shell-v1";
/**
 * GitHub Pages serves a project site from /<repo>/, so every shell path is
 * relative to wherever this worker sits rather than to the origin root.
 */
const BASE = new URL("./", self.location.href).pathname;
const SHELL_FILES = [
  BASE,
  BASE + "index.html",
  BASE + "manifest.webmanifest",
  BASE + "icon-192.png",
];

/** Scripture and prayer data fetched from the public APIs. */
const DATA_CACHE = "quran-data-v1";
const DATA_ORIGINS = new Set([
  "https://api.quran.com",
  "https://api.alquran.cloud",
  "https://api.aladhan.com",
]);

/** Local calendar day, so cached timings can never be shown a day late. */
function todayKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Synthetic cache key that folds in the day for time-sensitive data. */
function dayScopedRequest(url) {
  const key =
    self.location.origin +
    "/__data/" +
    todayKey() +
    "?url=" +
    encodeURIComponent(url);
  return new Request(key);
}

/**
 * Scripture is immutable: cache first, fill the cache on first read.
 * Prayer timings change daily, so they are network first and cached under the
 * current day; offline they still resolve, but only for a day already fetched.
 */
async function handleDataRequest(request) {
  const url = new URL(request.url);
  const cache = await caches.open(DATA_CACHE);
  const daily = url.hostname === "api.aladhan.com";
  const key = daily ? dayScopedRequest(request.url) : request;

  if (!daily) {
    const cached = await cache.match(key);
    if (cached) return cached;
  }

  try {
    const response = await fetch(request);
    if (response.ok) cache.put(key, response.clone()).catch(() => undefined);
    return response;
  } catch (error) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw error;
  }
}

/** Notify only if the prayer started within this window (periodic sync is late) */
const LATE_WINDOW_MINUTES = 90;
const PRAYER_NAMES = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

/** Mirrors the app's prayer labels; a service worker cannot import the app. */
const PRAYER_LABELS = {
  en: {
    Fajr: "Fajr",
    Dhuhr: "Dhuhr",
    Asr: "Asr",
    Maghrib: "Maghrib",
    Isha: "Isha",
  },
  ar: {
    Fajr: "الفجر",
    Dhuhr: "الظهر",
    Asr: "العصر",
    Maghrib: "المغرب",
    Isha: "العشاء",
  },
  ur: {
    Fajr: "فجر",
    Dhuhr: "ظہر",
    Asr: "عصر",
    Maghrib: "مغرب",
    Isha: "عشاء",
  },
};
const ALERT_BODY = {
  en: "It's time for prayer.",
  ar: "حان وقت الصلاة.",
  ur: "نماز کا وقت ہو گیا ہے۔",
};

function notificationLocale(settings) {
  return settings && (settings.locale === "ar" || settings.locale === "ur")
    ? settings.locale
    : "en";
}

/**
 * Current wall-clock date and minute-of-day in the location's timezone.
 * AlAdhan's timings belong to that timezone, not to the device's.
 */
function zonedClock(timeZone, date = new Date()) {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(date);
      const read = (type) =>
        Number(parts.find((part) => part.type === type)?.value);
      // Some ICU versions report midnight as 24
      const hour = read("hour") % 24;
      return {
        dateKey: `${read("year")}-${String(read("month")).padStart(2, "0")}-${String(
          read("day")
        ).padStart(2, "0")}`,
        minutes: hour * 60 + read("minute"),
      };
    } catch {
      // Unknown timezone: fall back to the device clock below.
    }
  }

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return {
    dateKey: `${date.getFullYear()}-${month}-${day}`,
    minutes: date.getHours() * 60 + date.getMinutes(),
  };
}

function openDb() {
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

/* Every open is closed once its transaction settles: browsers never garbage
 * collect an idle IndexedDB connection, and a lingering one blocks upgrades. */
async function idbGet(key) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

async function idbSet(key, value) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function checkPrayers() {
  const settings = await idbGet(SETTINGS_KEY);
  if (!settings || !settings.enabled || !settings.location) return;

  const {
    lat,
    lng,
    city,
    country,
    method,
    school,
    tune,
    latitudeAdjustmentMethod,
  } = settings.location;
  // A city-based place has no coordinates; AlAdhan resolves the name instead.
  let url = city
    ? `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(
        city
      )}&country=${encodeURIComponent(country || "")}`
    : `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lng}`;
  url += `&method=${method}&school=${school || 0}`;
  // Same calculation settings as the panel, so background alerts cannot drift
  if (tune) url += `&tune=${tune}`;
  if (typeof latitudeAdjustmentMethod === "number") {
    url += `&latitudeAdjustmentMethod=${latitudeAdjustmentMethod}`;
  }

  let timings;
  let timeZone;
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    const json = await response.json();
    timings = json && json.data && json.data.timings;
    timeZone = json && json.data && json.data.meta && json.data.meta.timezone;
  } catch {
    return;
  }
  if (!timings) return;

  const now = new Date();
  const { dateKey: today, minutes: nowMinutes } = zonedClock(timeZone, now);

  // Keep only today's records so the map cannot grow forever
  const stored = (await idbGet(NOTIFIED_KEY)) || {};
  const notified = {};
  for (const key of Object.keys(stored)) {
    if (key.startsWith(today)) notified[key] = stored[key];
  }

  let changed = false;

  for (const name of PRAYER_NAMES) {
    const time = String(timings[name] || "").split(" ")[0];
    if (!time.includes(":")) continue;

    const [hours, minutes] = time.split(":").map(Number);
    const at = hours * 60 + minutes;

    // Compare wall-clock minutes in the location's timezone.
    const elapsed = nowMinutes - at;
    if (elapsed < 0 || elapsed > LATE_WINDOW_MINUTES) continue;

    const key = `${today}-${name}`;
    if (notified[key]) continue;

    notified[key] = now.getTime();
    changed = true;

    const locale = notificationLocale(settings);
    await self.registration.showNotification(
      `${PRAYER_LABELS[locale][name] ?? name} — ${time}`,
      {
        body: ALERT_BODY[locale],
        tag: key,
        icon: BASE + "icon-192.png",
        badge: BASE + "icon-192.png",
        data: { prayer: name, time },
      }
    );
  }

  if (changed) {
    await idbSet(NOTIFIED_KEY, notified);
  }

  // Record that a check just ran, so manual requests are throttled. This is
  // written on every successful run, not only when a notification was shown.
  await idbSet(IMMEDIATE_CHECK_KEY, now.getTime());
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_FILES))
      .catch(() => undefined)
    // The new worker waits for the page to ask for it (see applyUpdate in
    // src/pwa.ts), so an open reader is never swapped out mid-session.
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from older versions of this worker.
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name !== SHELL_CACHE && name !== DATA_CACHE)
          .map((name) => caches.delete(name))
      );

      // Vite emits hashed assets, so every deploy leaves the previous build's
      // files behind. The cache-first fetch handler re-adds the current ones as
      // they are requested; drop the stale hashed names on activation.
      try {
        const shell = await caches.open(SHELL_CACHE);
        const stale = (await shell.keys()).filter((request) =>
          new URL(request.url).pathname.startsWith(BASE + "assets/")
        );
        await Promise.all(stale.map((request) => shell.delete(request)));
      } catch {
        // Pruning is best effort.
      }

      await self.clients.claim();
    })()
  );
});

// Offline shell: navigations are network-first (so a deploy is picked up as soon
// as the device is online) and fall back to the cached page. Static assets use
// cache-first with a background refresh. Scripture and today's prayer timings
// are cached separately by handleDataRequest; audio is never cached.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (DATA_ORIGINS.has(url.origin)) {
    event.respondWith(handleDataRequest(request));
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/audio/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(BASE + "index.html", copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(BASE + "index.html");
          return cached || (await caches.match(BASE)) || Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached || Response.error());

      return cached || network;
    })
  );
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "prayer-check") {
    event.waitUntil(checkPrayers());
  }
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "prayer-settings") {
    event.waitUntil(idbSet(SETTINGS_KEY, data.payload));
  }

  if (data.type === "check-prayers") {
    event.waitUntil(checkPrayers());
  }

  if (data.type === "skip-waiting") {
    event.waitUntil(self.skipWaiting());
  }
});

// Server push: the push server sends this at the prayer time, so it works with
// no window open at all.
self.addEventListener("push", (event) => {
  let payload = {};

  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "Prayer time";

  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "It's time for prayer.",
      tag: payload.tag || title,
      icon: BASE + "icon-192.png",
      badge: BASE + "icon-192.png",
      data: payload,
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of clients) {
        if ("focus" in client) {
          await client.focus();
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(BASE);
      }
    })()
  );
});
