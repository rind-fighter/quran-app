import { localDateKey } from "./dateKey";
import { fetchWithTimeout } from "./http";

export interface PrayerEntry {
  name: string;
  time: string;
  /** Minutes from local midnight, used for countdowns */
  minutes: number;
}

/**
 * A saved prayer place: either coordinates (geolocation) or a city lookup.
 * AlAdhan returns no usable coordinates for a city lookup, so none are invented;
 * everything that needs times goes through `fetchTimesForLocation`.
 */
export interface PrayerLocation {
  lat?: number;
  lng?: number;
  city?: string;
  country?: string;
  /** Human-readable label, shown in the push device list */
  label?: string;
  method: number;
  /** Asr juristic method; defaults to 0 (standard) for older saved places */
  school?: number;
  /** Per-prayer minute adjustments in AlAdhan `tune` form */
  tune?: string;
  /** High-latitude rule; defaults to 3 (angle-based) */
  latitudeAdjustmentMethod?: number;
}

export function hasCoordinates(
  location: PrayerLocation
): location is PrayerLocation & { lat: number; lng: number } {
  return (
    typeof location.lat === "number" &&
    typeof location.lng === "number" &&
    Number.isFinite(location.lat) &&
    Number.isFinite(location.lng) &&
    Math.abs(location.lat) <= 90 &&
    Math.abs(location.lng) <= 180
  );
}

export function hasCity(
  location: PrayerLocation
): location is PrayerLocation & { city: string } {
  return typeof location.city === "string" && location.city.trim().length > 0;
}

export interface PrayerDay {
  dateLabel: string;
  hijriLabel: string;
  /** Localized Hijri date, for Arabic UI */
  hijriLabelAr: string;
  timezone: string;
  prayers: PrayerEntry[];
  /** Resolved coordinates for the location (used to arm alerts) */
  latitude: number | null;
  longitude: number | null;
}

export interface CalculationMethod {
  id: number;
  label: string;
}

/** Prayer names in chronological order (Sunrise/Sunset are omitted on purpose) */
const PRAYER_NAMES = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;

/** Asr juristic method (AlAdhan "school" parameter) */
export interface AsrSchool {
  id: number;
  label: string;
}

export const ASR_SCHOOLS: AsrSchool[] = [
  { id: 0, label: "Standard (Shafi, Maliki, Hanbali)" },
  { id: 1, label: "Hanafi" },
];

/** High-latitude rule (AlAdhan "latitudeAdjustmentMethod") */
export interface LatitudeRule {
  id: number;
  label: string;
  hint: string;
}

export const LATITUDE_RULES: LatitudeRule[] = [
  {
    id: 3,
    label: "Angle-based",
    hint: "Default: Isha and Fajr use the sun's angle all year.",
  },
  {
    id: 1,
    label: "Middle of the night",
    hint: "Isha is split at the midpoint between sunset and Fajr.",
  },
  {
    id: 2,
    label: "One seventh of the night",
    hint: "Night is divided into sevenths for Isha and Fajr.",
  },
];

/** Prayer names AlAdhan accepts in its `tune` list, in order */
export const OFFSET_PRAYERS = [
  "Fajr",
  "Sunrise",
  "Dhuhr",
  "Asr",
  "Maghrib",
  "Isha",
] as const;

export type OffsetPrayer = (typeof OFFSET_PRAYERS)[number];
export type PrayerOffsets = Record<OffsetPrayer, number>;

export const NO_OFFSETS: PrayerOffsets = {
  Fajr: 0,
  Sunrise: 0,
  Dhuhr: 0,
  Asr: 0,
  Maghrib: 0,
  Isha: 0,
};

/** Clamps a manual offset to a sane range and rejects junk input */
export function clampOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-60, Math.min(60, Math.trunc(value)));
}

/**
 * AlAdhan reads `tune` in the order
 * `Imsak,Fajr,Sunrise,Dhuhr,Asr,Maghrib,Sunset,Isha,Midnight`, so the slot a
 * value lands in is what shifts that prayer. Imsak, Sunset and Midnight are
 * not shown by the app and stay at 0.
 */
export function formatTune(offsets: PrayerOffsets): string {
  return [
    0,
    clampOffset(offsets.Fajr ?? 0),
    clampOffset(offsets.Sunrise ?? 0),
    clampOffset(offsets.Dhuhr ?? 0),
    clampOffset(offsets.Asr ?? 0),
    clampOffset(offsets.Maghrib ?? 0),
    0,
    clampOffset(offsets.Isha ?? 0),
    0,
  ].join(",");
}

/** Human summary such as "Fajr +2, Isha -1", empty when nothing is tuned */
export function describeOffsets(offsets: PrayerOffsets): string {
  return OFFSET_PRAYERS.filter((name) => (offsets[name] ?? 0) !== 0)
    .map((name) => `${name} ${offsets[name] > 0 ? "+" : ""}${offsets[name]}`)
    .join(", ");
}

export const CALCULATION_METHODS: CalculationMethod[] = [
  { id: 3, label: "Muslim World League" },
  { id: 2, label: "ISNA (North America)" },
  { id: 1, label: "University of Karachi" },
  { id: 4, label: "Umm al-Qura (Makkah)" },
  { id: 5, label: "Egyptian Authority" },
  { id: 8, label: "Gulf Region" },
];

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * AlAdhan fills `meta.latitude/longitude` with this pair when the lookup was by
 * city or address. It is not the place that was resolved.
 */
const PLACEHOLDER_COORDINATES = { latitude: 8.8888888, longitude: 7.7777777 };

/** A usable coordinate pair, or null for missing, out-of-range or placeholder values. */
function parseCoordinates(
  latitude: unknown,
  longitude: unknown
): { latitude: number; longitude: number } | null {
  if (typeof latitude !== "number" || typeof longitude !== "number")
    return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90) return null;
  if (longitude < -180 || longitude > 180) return null;
  if (
    Math.abs(latitude - PLACEHOLDER_COORDINATES.latitude) < 1e-6 &&
    Math.abs(longitude - PLACEHOLDER_COORDINATES.longitude) < 1e-6
  ) {
    return null;
  }
  return { latitude, longitude };
}

/**
 * `known` is the coordinate pair the request itself used. The AlAdhan meta is
 * deliberately not trusted: `meta.method.location` is the calculation method's
 * own calibration city (Makkah, London, Indiana, ...), not the user's location.
 */
async function requestTimings(
  url: string,
  known: { latitude: number; longitude: number } | null = null
): Promise<PrayerDay> {
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(`Prayer times request failed (${res.status})`);
  }

  const json = await res.json();
  if (json.code !== 200 || !json.data?.timings) {
    throw new Error("No prayer times found for that location");
  }

  const timings: Record<string, string> = json.data.timings;

  const prayers = PRAYER_NAMES.map((name) => {
    // Some responses append a timezone, e.g. "04:57 (EET)"
    const time = String(timings[name] ?? "").split(" ")[0];
    return { name, time, minutes: toMinutes(time) };
  }).filter((p) => p.time.includes(":"));

  if (prayers.length === 0) {
    throw new Error("No prayer times returned for this location");
  }

  const hijri = json.data.date?.hijri;
  const meta = json.data.meta ?? {};
  // City lookups carry only placeholder coordinates; a coordinate lookup echoes
  // the request back in meta, so either way `known` is the real location.
  const coordinates =
    parseCoordinates(known?.latitude, known?.longitude) ??
    parseCoordinates(meta.latitude, meta.longitude);
  const latitude = coordinates?.latitude ?? null;
  const longitude = coordinates?.longitude ?? null;

  return {
    dateLabel: json.data.date?.readable ?? "",
    hijriLabel: hijri
      ? `${hijri.day} ${hijri.month?.en ?? ""} ${hijri.year} AH`
      : "",
    hijriLabelAr: hijri
      ? `${hijri.day} ${hijri.month?.ar ?? ""} ${hijri.year} هـ`
      : "",
    timezone: meta.timezone ?? "",
    prayers,
    latitude,
    longitude,
  };
}

export interface CalculationOptions {
  /** Per-prayer minute adjustments, already formatted with formatTune */
  tune?: string;
  /** AlAdhan latitudeAdjustmentMethod; 3 is the API default */
  latitudeAdjustmentMethod?: number;
}

function withCalculationOptions(url: string, options?: CalculationOptions) {
  let next = url;
  if (options?.tune) next += `&tune=${options.tune}`;
  if (options?.latitudeAdjustmentMethod !== undefined) {
    next += `&latitudeAdjustmentMethod=${options.latitudeAdjustmentMethod}`;
  }
  return next;
}

export function fetchPrayerTimes(
  latitude: number,
  longitude: number,
  method: number,
  school = 0,
  options?: CalculationOptions
): Promise<PrayerDay> {
  return requestTimings(
    withCalculationOptions(
      `https://api.aladhan.com/v1/timings?latitude=${latitude}` +
        `&longitude=${longitude}&method=${method}&school=${school}`,
      options
    ),
    { latitude, longitude }
  );
}

/** Times for whichever kind of saved place this is; rejects when there is none. */
export function fetchTimesForLocation(
  location: PrayerLocation
): Promise<PrayerDay> {
  const options: CalculationOptions = {
    tune: location.tune,
    latitudeAdjustmentMethod: location.latitudeAdjustmentMethod ?? 3,
  };

  if (hasCoordinates(location)) {
    return fetchPrayerTimes(
      location.lat,
      location.lng,
      location.method,
      location.school ?? 0,
      options
    );
  }

  if (hasCity(location)) {
    return fetchPrayerTimesByCity(
      location.city,
      location.country ?? "",
      location.method,
      location.school ?? 0,
      options
    );
  }

  return Promise.reject(new Error("No prayer location is saved."));
}

/** Fallback used when geolocation is unavailable or denied */
export function fetchPrayerTimesByCity(
  city: string,
  country: string,
  method: number,
  school = 0,
  options?: CalculationOptions
): Promise<PrayerDay> {
  return requestTimings(
    withCalculationOptions(
      `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}` +
        `&country=${encodeURIComponent(country)}&method=${method}&school=${school}`,
      options
    )
  );
}

export interface NextPrayer {
  prayer: PrayerEntry;
  /** Absolute target instant for the countdown */
  target: Date;
  tomorrow: boolean;
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Wall-clock date/time in a specific IANA timezone, or null if unsupported. */
function zonedParts(date: Date, timeZone: string): ZonedParts | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(date);
    const read = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value);
    const year = read("year");
    const month = read("month");
    const day = read("day");
    if (!year || !month || !day) return null;
    return {
      year,
      month,
      day,
      hour: read("hour"),
      minute: read("minute"),
      second: read("second"),
    };
  } catch {
    return null;
  }
}

/** UTC offset of a timezone at a given instant, in milliseconds. */
function timeZoneOffsetMs(timeZone: string, instant: number): number {
  const parts = zonedParts(new Date(instant), timeZone);
  if (!parts) return 0;
  return (
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    ) - instant
  );
}

/** Absolute instant for a wall-clock time in the given timezone. */
function zonedTimeToDate(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  minutes: number
): Date {
  const wallClock = Date.UTC(year, month - 1, day, 0, minutes);
  return new Date(wallClock - timeZoneOffsetMs(timeZone, wallClock));
}

/**
 * Finds the next prayer relative to `now`, rolling over to Fajr tomorrow
 * once Isha has passed. When the location's `timeZone` is known the times are
 * read as wall-clock times there, so the countdown stays correct even when the
 * device itself is set to a different timezone.
 */
export function getNextPrayer(
  prayers: PrayerEntry[],
  now: Date = new Date(),
  timeZone?: string
): NextPrayer | null {
  if (prayers.length === 0) return null;

  const zoned = timeZone ? zonedParts(now, timeZone) : null;
  if (timeZone && zoned) {
    const upcoming = prayers
      .map((prayer) => ({
        prayer,
        target: zonedTimeToDate(
          timeZone,
          zoned.year,
          zoned.month,
          zoned.day,
          prayer.minutes
        ),
      }))
      .find((entry) => entry.target.getTime() > now.getTime());

    if (upcoming) {
      return {
        prayer: upcoming.prayer,
        target: upcoming.target,
        tomorrow: false,
      };
    }

    const first = prayers[0];
    const tomorrow = new Date(
      Date.UTC(zoned.year, zoned.month - 1, zoned.day + 1)
    );
    return {
      prayer: first,
      target: zonedTimeToDate(
        timeZone,
        tomorrow.getUTCFullYear(),
        tomorrow.getUTCMonth() + 1,
        tomorrow.getUTCDate(),
        first.minutes
      ),
      tomorrow: true,
    };
  }

  const nowMinutes =
    now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const today = prayers.find((p) => p.minutes > nowMinutes);

  const base = new Date(now);
  base.setHours(0, 0, 0, 0);

  if (today) {
    const target = new Date(base);
    target.setMinutes(today.minutes);
    return { prayer: today, target, tomorrow: false };
  }

  const first = prayers[0];
  const target = new Date(base);
  target.setMinutes(first.minutes + 24 * 60);
  return { prayer: first, target, tomorrow: true };
}

/**
 * Absolute instant for a wall-clock minute-of-day on the current day in the
 * location's timezone. Falls back to the device clock when no timezone is known.
 */
export function prayerInstant(
  minutes: number,
  now: Date = new Date(),
  timeZone?: string
): Date {
  const zoned = timeZone ? zonedParts(now, timeZone) : null;
  if (timeZone && zoned) {
    return zonedTimeToDate(
      timeZone,
      zoned.year,
      zoned.month,
      zoned.day,
      minutes
    );
  }

  const target = new Date(now);
  target.setHours(0, 0, 0, 0);
  target.setMinutes(minutes);
  return target;
}

/**
 * Calendar day at `date` in the location's timezone, as YYYY-MM-DD. Used to
 * key once-per-day alerts so a device in another timezone cannot double-fire.
 */
export function prayerDayKey(
  date: Date = new Date(),
  timeZone?: string
): string {
  const zoned = timeZone ? zonedParts(date, timeZone) : null;
  if (zoned) {
    return `${zoned.year}-${String(zoned.month).padStart(2, "0")}-${String(
      zoned.day
    ).padStart(2, "0")}`;
  }
  return localDateKey(date);
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}
