// Prayer push server.
//
// Runs alongside the Vite app: the client subscribes with its location, and a
// scheduler checks every 30 seconds whether a prayer time has arrived in the
// subscriber's own timezone, then sends a Web Push message. The service worker
// shows it, so alerts arrive with the app closed — no tab, no browser window.
//
// Storage is a JSON file. This is a small single-user/local service, not a
// multi-tenant deployment: run one instance, keep the data directory private.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import webpush from "web-push";

import {
  duePrayers,
  formatMinutes,
  localNow,
  parseTimings,
  apiDate,
  PRAYERS,
} from "./schedule.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, "data");
const dbPath = join(dataDir, "subscriptions.json");
const vapidPath = join(dataDir, "vapid.json");

const PORT = Number(process.env.PUSH_PORT ?? 8090);
const TICK_MS = 30_000;
const MAX_BODY_BYTES = 64 * 1024;

/** Notification text in the subscriber's UI language (sent by the app). */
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

mkdirSync(dataDir, { recursive: true, mode: 0o700 });

// ---------- VAPID keys ----------

function loadVapid() {
  if (existsSync(vapidPath)) {
    return JSON.parse(readFileSync(vapidPath, "utf8"));
  }

  const keys = webpush.generateVAPIDKeys();
  writeFileSync(vapidPath, JSON.stringify(keys, null, 2), { mode: 0o600 });
  console.log(`Generated VAPID keys in ${vapidPath}`);
  return keys;
}

const vapid = loadVapid();
webpush.setVapidDetails(
  process.env.PUSH_CONTACT ?? "mailto:quran-app@localhost",
  vapid.publicKey,
  vapid.privateKey
);

// ---------- Storage ----------

/**
 * The store is held in memory and written back whole. Requests and the prayer
 * tick interleave across awaits, so re-reading the file for every mutation
 * would let a tick overwrite a subscription registered while it was fetching
 * times. One process owns the file (see the header note).
 */
let dbCache = null;

function readDb() {
  if (dbCache) return dbCache;
  if (!existsSync(dbPath)) {
    dbCache = { subscriptions: [] };
    return dbCache;
  }
  try {
    const parsed = JSON.parse(readFileSync(dbPath, "utf8"));
    dbCache = Array.isArray(parsed?.subscriptions)
      ? parsed
      : { subscriptions: [] };
    return dbCache;
  } catch (error) {
    console.error("Unreadable subscription store, starting empty:", error.message);
    dbCache = { subscriptions: [] };
    return dbCache;
  }
}

/** Write to a sibling file, then rename, so a crash cannot truncate the store. */
function writeDb(db) {
  dbCache = db;
  const tempPath = `${dbPath}.tmp`;
  // Push endpoints and keys are bearer credentials; keep the store private.
  writeFileSync(tempPath, JSON.stringify(db, null, 2), { mode: 0o600 });
  renameSync(tempPath, dbPath);
}

// ---------- Prayer times ----------

const timingsCache = new Map();

/** "lat,lng" or "city,country" — whichever this saved place uses. */
function placeKey(location) {
  return typeof location.city === "string" && location.city
    ? `${location.city},${location.country ?? ""}`
    : `${location.lat},${location.lng}`;
}

async function fetchTimings(location, dateKey) {
  const cacheKey =
    `${placeKey(location)},${location.method},` +
    `${location.school},${location.tune ?? ""},` +
    `${location.latitudeAdjustmentMethod},${dateKey}`;
  const cached = timingsCache.get(cacheKey);
  if (cached && cached.fetchedAt > Date.now() - 6 * 60 * 60 * 1000) {
    return cached;
  }

  // A city lookup has no coordinates to send; AlAdhan resolves the name.
  let url =
    typeof location.city === "string" && location.city
      ? `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(
          location.city
        )}&country=${encodeURIComponent(location.country ?? "")}`
      : `https://api.aladhan.com/v1/timings?latitude=${location.lat}` +
        `&longitude=${location.lng}`;
  url +=
    `&method=${location.method}&school=${location.school ?? 0}` +
    `&date=${apiDate(dateKey)}`;
  // The subscriber's own calculation settings, matching what the app shows.
  if (location.tune) url += `&tune=${location.tune}`;
  if (location.latitudeAdjustmentMethod) {
    url += `&latitudeAdjustmentMethod=${location.latitudeAdjustmentMethod}`;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`AlAdhan responded ${response.status}`);
  }

  const json = await response.json();
  const entry = {
    timings: parseTimings(json?.data?.timings),
    timezone: json?.data?.meta?.timezone ?? null,
    fetchedAt: Date.now(),
  };

  // Bounded: one entry per place/method/day, but the server runs for months.
  if (timingsCache.size >= 500) timingsCache.clear();
  timingsCache.set(cacheKey, entry);
  return entry;
}

async function resolveTimeZone(location) {
  const today = new Date().toISOString().slice(0, 10);
  const entry = await fetchTimings(location, today);
  return entry.timezone;
}

// ---------- Push sending ----------

async function sendPush(record, payload) {
  try {
    await webpush.sendNotification(
      { endpoint: record.endpoint, keys: record.keys },
      JSON.stringify(payload)
    );
    return "sent";
  } catch (error) {
    if (error?.statusCode === 404 || error?.statusCode === 410) {
      return "gone";
    }
    console.error(
      `Push failed (${error?.statusCode ?? "?"}) for ${record.endpoint.slice(0, 48)}…:`,
      error?.body ?? error?.message
    );
    return "failed";
  }
}

let ticking = false;

async function tick() {
  // One tick at a time: overlapping runs would see the same "not sent yet"
  // list and push the same prayer twice.
  if (ticking) return;
  ticking = true;
  try {
    await runTick();
  } finally {
    ticking = false;
  }
}

async function runTick() {
  const db = readDb();
  let changed = false;
  const gone = [];

  for (const record of db.subscriptions) {
    try {
      const { dateKey, minutes } = localNow(record.timezone);
      const { timings } = await fetchTimings(record.location, dateKey);

      const sentToday = record.sent?.[dateKey] ?? [];
      const due = duePrayers(minutes, timings, sentToday);

      for (const name of due) {
        const time = formatMinutes(timings[name]);
        const locale =
          record.locale === "ar" || record.locale === "ur"
            ? record.locale
            : "en";
        const result = await sendPush(record, {
          title: `${PRAYER_LABELS[locale][name] ?? name} — ${time}`,
          body: ALERT_BODY[locale],
          tag: `${dateKey}-${name}`,
          prayer: name,
          time,
          date: dateKey,
        });

        if (result === "gone") {
          gone.push(record.endpoint);
          continue;
        }

        // Mark as sent even on a transient failure so a broken device is not
        // retried five times a minute.
        record.sent = record.sent ?? {};
        record.sent[dateKey] = [...(record.sent[dateKey] ?? []), name];
        changed = true;
        console.log(`[${new Date().toISOString()}] ${name} ${time} -> ${record.endpoint.slice(0, 40)}… (${result})`);
      }

      // Keep only today's dedupe data
      if (record.sent) {
        const keys = Object.keys(record.sent).filter((key) => key !== dateKey);
        if (keys.length) {
          for (const key of keys) delete record.sent[key];
          changed = true;
        }
      }
    } catch (error) {
      console.error(`Tick failed for ${record.endpoint.slice(0, 40)}…:`, error.message);
    }
  }

  if (gone.length) {
    db.subscriptions = db.subscriptions.filter((r) => !gone.includes(r.endpoint));
    changed = true;
    console.log(`Removed ${gone.length} expired subscription(s).`);
  }

  if (changed) writeDb(db);
}

// ---------- HTTP ----------

/**
 * Origins allowed to call this server from a browser. The app itself goes
 * through the Vite proxy, so it is same-origin and needs no grant at all. Set
 * PUSH_ALLOWED_ORIGINS (comma-separated) only when a separate frontend origin
 * must reach the API.
 */
const ALLOWED_ORIGINS = new Set(
  (process.env.PUSH_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
);

/**
 * Omitting the header (rather than answering `*`) is what blocks a stray page
 * on the same machine from reading subscriptions or deleting devices.
 */
function corsHeaders(origin) {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
    ...corsHeaders(res.req?.headers?.origin),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function isValidSubscription(subscription) {
  return (
    typeof subscription?.endpoint === "string" &&
    subscription.endpoint.startsWith("https://") &&
    typeof subscription?.keys?.p256dh === "string" &&
    typeof subscription?.keys?.auth === "string"
  );
}

/** AlAdhan's nine minute offsets, Imsak..Midnight; reject anything else. */
function parseTune(tune) {
  if (typeof tune !== "string") return null;
  const parts = tune.split(",");
  if (parts.length !== 9) return null;
  const values = parts.map((part) => Number(part));
  if (
    !values.every(
      (value) => Number.isInteger(value) && Math.abs(value) <= 60
    )
  ) {
    return null;
  }
  return values.join(",");
}

function parseLocation(location) {
  const method = Number(location?.method);
  const city =
    typeof location?.city === "string" ? location.city.trim().slice(0, 80) : "";
  const country =
    typeof location?.country === "string"
      ? location.country.trim().slice(0, 80)
      : "";

  // Either a coordinate pair or a city name is required; never invent one.
  const hasCoordinates =
    typeof location?.lat === "number" &&
    typeof location?.lng === "number" &&
    Number.isFinite(location.lat) &&
    Number.isFinite(location.lng) &&
    location.lat >= -90 &&
    location.lat <= 90 &&
    location.lng >= -180 &&
    location.lng <= 180;

  if (!hasCoordinates && !city) return null;

  const school = Number(location?.school) === 1 ? 1 : 0;
  const latitudeAdjustmentMethod = [1, 2, 3].includes(
    Number(location?.latitudeAdjustmentMethod)
  )
    ? Number(location.latitudeAdjustmentMethod)
    : 3;
  const label =
    typeof location?.label === "string" && location.label.trim()
      ? location.label.trim().slice(0, 80)
      : [city, country].filter(Boolean).join(", ") || undefined;

  return {
    ...(hasCoordinates
      ? { lat: location.lat, lng: location.lng }
      : { city, country }),
    method: Number.isFinite(method) ? method : 2,
    school,
    tune: parseTune(location?.tune),
    latitudeAdjustmentMethod,
    label,
  };
}

/** Stable, non-reversible handle so the client can list and delete without
 * ever receiving the push endpoint (which acts as a bearer credential). */
function subscriptionId(endpoint) {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 12);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      ...corsHeaders(req.headers.origin),
      "Access-Control-Max-Age": "86400",
    });
    res.end();
    return;
  }

  if (url.pathname === "/api/health" && req.method === "GET") {
    const db = readDb();
    send(res, 200, {
      ok: true,
      subscriptions: db.subscriptions.length,
      prayers: PRAYERS,
      tickSeconds: TICK_MS / 1000,
    });
    return;
  }

  if (url.pathname === "/api/vapid-public-key" && req.method === "GET") {
    send(res, 200, { publicKey: vapid.publicKey });
    return;
  }

  if (url.pathname === "/api/subscriptions" && req.method === "GET") {
    // Deliberately omits the endpoint and keys: they are bearer credentials.
    const db = readDb();
    send(res, 200, {
      subscriptions: db.subscriptions.map((record) => ({
        id: subscriptionId(record.endpoint),
        label: record.location?.label ?? null,
        timezone: record.timezone ?? null,
        createdAt: record.createdAt ?? null,
        updatedAt: record.updatedAt ?? null,
      })),
    });
    return;
  }

  if (url.pathname === "/api/subscriptions" && req.method === "POST") {
    let body;
    try {
      body = await readBody(req);
    } catch (error) {
      send(res, 400, { error: error.message });
      return;
    }

    if (!isValidSubscription(body.subscription)) {
      send(res, 400, { error: "A valid push subscription is required." });
      return;
    }

    const location = parseLocation(body.location);
    if (!location) {
      send(res, 400, {
        error: "A valid latitude/longitude or city name is required.",
      });
      return;
    }

    let timezone;
    try {
      timezone = await resolveTimeZone(location);
    } catch (error) {
      send(res, 502, { error: `Could not look up prayer times: ${error.message}` });
      return;
    }

    if (!timezone) {
      send(res, 502, { error: "Prayer time lookup returned no timezone." });
      return;
    }

    const db = readDb();
    const existing = db.subscriptions.find(
      (record) => record.endpoint === body.subscription.endpoint
    );

    const record = existing ?? {
      endpoint: body.subscription.endpoint,
      createdAt: new Date().toISOString(),
      sent: {},
    };

    record.keys = body.subscription.keys;
    record.location = location;
    record.timezone = timezone;
    record.locale =
      body.locale === "ar" || body.locale === "ur" ? body.locale : "en";
    record.updatedAt = new Date().toISOString();

    if (!existing) db.subscriptions.push(record);
    writeDb(db);

    console.log(
      `Subscribed ${record.endpoint.slice(0, 40)}… (${placeKey(location)} ${timezone})`
    );

    // Tell the client when the next push is expected
    let next = null;
    try {
      const { dateKey, minutes } = localNow(timezone);
      const { timings } = await fetchTimings(location, dateKey);
      const upcoming = PRAYERS.map((name) => ({ name, at: timings[name] }))
        .filter((prayer) => prayer.at !== undefined && prayer.at >= minutes)
        .sort((a, b) => a.at - b.at)[0];
      if (upcoming) next = `${upcoming.name} ${formatMinutes(upcoming.at)}`;
    } catch {
      // Not important enough to fail the subscription over.
    }

    send(res, 200, { ok: true, timezone, next });
    return;
  }

  if (url.pathname === "/api/subscriptions" && req.method === "DELETE") {
    let body;
    try {
      body = await readBody(req);
    } catch (error) {
      send(res, 400, { error: error.message });
      return;
    }

    const endpoint = typeof body.endpoint === "string" ? body.endpoint : null;
    const id = typeof body.id === "string" ? body.id : null;

    if (!endpoint && !id) {
      send(res, 400, { error: "endpoint or id is required." });
      return;
    }

    const db = readDb();
    const before = db.subscriptions.length;
    db.subscriptions = db.subscriptions.filter((record) =>
      endpoint
        ? record.endpoint !== endpoint
        : subscriptionId(record.endpoint) !== id
    );
    if (db.subscriptions.length !== before) writeDb(db);

    send(res, 200, { ok: true, removed: before - db.subscriptions.length });
    return;
  }

  send(res, 404, { error: "Not found" });
});

// Localhost by default: the Vite proxy reaches it from the same machine. Only
// expose it on the LAN deliberately, with PUSH_HOST=0.0.0.0 — the API has no
// authentication and anyone who can reach it can read or delete devices.
const HOST = process.env.PUSH_HOST ?? "127.0.0.1";

server.listen(PORT, HOST, () => {
  console.log(`Prayer push server listening on http://${HOST}:${PORT}`);
  console.log(`Health: http://${HOST}:${PORT}/api/health`);
  tick().catch((error) => console.error("Initial tick failed:", error.message));
  setInterval(() => {
    tick().catch((error) => console.error("Tick failed:", error.message));
  }, TICK_MS);
});
