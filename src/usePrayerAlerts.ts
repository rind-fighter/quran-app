import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { prayerLabel, translate, useLocale } from "./i18n";
import {
  fetchTimesForLocation,
  prayerDayKey,
  prayerInstant,
  type PrayerDay,
  type PrayerLocation,
} from "./prayerApi";
import {
  ensurePeriodicSync,
  isInstalled,
  isPeriodicSyncSupported,
  syncBackgroundSettings,
  type PeriodicSyncStatus,
} from "./pwa";
import { PUSH_CHANGED_EVENT, hasPushSubscription } from "./pushClient";

const SETTINGS_KEY = "quran_prayer_alerts";
export const PRAYER_LOCATION_KEY = "quran_prayer_location";
const LOCATION_KEY = PRAYER_LOCATION_KEY;

/** Same-tab notification that the saved prayer location changed. */
export const PRAYER_LOCATION_EVENT = "quran:prayer-location-changed";

/** How late (ms) after a prayer time we still consider it "just started" */
const ALERT_WINDOW_MS = 90_000;
const CHECK_INTERVAL_MS = 20_000;
const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

// The shape lives with the prayer API; re-exported here because the alert,
// push and background-sync modules all import it from this module.
export type { PrayerLocation };

export interface PrayerAlertSettings {
  enabled: boolean;
  sound: boolean;
}

export interface ActiveAlert {
  prayer: string;
  time: string;
}

export interface PrayerAlertsApi {
  enabled: boolean;
  sound: boolean;
  toggleEnabled: () => void;
  toggleSound: () => void;
  permission: NotificationPermission | "unsupported";
  requestPermission: () => void;
  activeAlert: ActiveAlert | null;
  dismissAlert: () => void;
  hasLocation: boolean;
  location: PrayerLocation | null;
  refreshLocation: () => void;
  backgroundSupported: boolean;
  appInstalled: boolean;
  periodicSyncStatus: PeriodicSyncStatus;
  /** True while a push subscription exists: in-app alerts are then paused. */
  pushArmed: boolean;
}

function readSettings(): PrayerAlertSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { enabled: false, sound: true };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      sound: parsed?.sound !== false,
    };
  } catch {
    return { enabled: false, sound: true };
  }
}

export function readPrayerLocation(): PrayerLocation | null {
  try {
    const raw = localStorage.getItem(LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.method !== "number") return null;

    const lat = typeof parsed.lat === "number" ? parsed.lat : undefined;
    const lng = typeof parsed.lng === "number" ? parsed.lng : undefined;
    const city =
      typeof parsed.city === "string" && parsed.city.trim()
        ? parsed.city.trim()
        : undefined;

    // Older saved places have coordinates; newer ones may be a city lookup.
    if (!city && (lat === undefined || lng === undefined)) return null;

    return {
      ...(city
        ? {
            city,
            country:
              typeof parsed.country === "string"
                ? parsed.country.trim()
                : undefined,
          }
        : { lat, lng }),
      method: parsed.method,
      label: typeof parsed.label === "string" ? parsed.label : undefined,
      school: typeof parsed.school === "number" ? parsed.school : 0,
      tune: typeof parsed.tune === "string" ? parsed.tune : undefined,
      latitudeAdjustmentMethod:
        typeof parsed.latitudeAdjustmentMethod === "number"
          ? parsed.latitudeAdjustmentMethod
          : 3,
    };
  } catch {
    return null;
  }
}

/** Remembers the location so alerts keep working after the panel is closed */
export function savePrayerLocation(location: PrayerLocation) {
  try {
    localStorage.setItem(LOCATION_KEY, JSON.stringify(location));
  } catch {
    // Ignore storage failures.
  }
  // `storage` events only reach other tabs; let this tab's dashboard update.
  window.dispatchEvent(new Event(PRAYER_LOCATION_EVENT));
}

/** A short three-note chime built with the Web Audio API (no audio files needed) */
function playChime() {
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  if (ctx.state === "suspended") void ctx.resume();

  const notes = [523.25, 659.25, 783.99];
  notes.forEach((frequency, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + i * 0.45;

    osc.type = "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.22, start + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.2);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 1.3);
  });

  window.setTimeout(() => void ctx.close().catch(() => undefined), 3200);
}

function notify(title: string, body: string, tag: string) {
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    new Notification(title, { body, tag });
  } catch {
    // Some browsers only allow notifications from a service worker; the
    // in-page banner still appears.
  }
}

export function usePrayerAlerts(): PrayerAlertsApi {
  const [settings, setSettings] = useState<PrayerAlertSettings>(readSettings);
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >(() => ("Notification" in window ? Notification.permission : "unsupported"));
  const [location, setLocation] = useState<PrayerLocation | null>(
    readPrayerLocation
  );
  const [day, setDay] = useState<PrayerDay | null>(null);
  const [activeAlert, setActiveAlert] = useState<ActiveAlert | null>(null);
  const [periodicSyncStatus, setPeriodicSyncStatus] =
    useState<PeriodicSyncStatus>("unknown");
  const [backgroundSupported] = useState(isPeriodicSyncSupported);
  const [appInstalled] = useState(isInstalled);
  const [pushArmed, setPushArmed] = useState(false);
  const firedKeys = useRef<Set<string>>(new Set());
  const { locale } = useLocale();

  // A push subscription means the server already alerts at the exact time.
  // Suppress the in-tab banner, chime and periodic check so the reader never
  // gets two notifications for one prayer.
  useEffect(() => {
    let cancelled = false;

    const refresh = () => {
      hasPushSubscription()
        .then((armed) => {
          if (!cancelled) setPushArmed(armed);
        })
        .catch(() => {
          if (!cancelled) setPushArmed(false);
        });
    };

    refresh();
    window.addEventListener(PUSH_CHANGED_EVENT, refresh);
    window.addEventListener("focus", refresh);

    return () => {
      cancelled = true;
      window.removeEventListener(PUSH_CHANGED_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const effectiveEnabled = useMemo(
    () => settings.enabled && !pushArmed,
    [settings.enabled, pushArmed]
  );

  // Hand the effective (push-suppressed) state to the service worker
  useEffect(() => {
    void syncBackgroundSettings({
      enabled: effectiveEnabled,
      sound: settings.sound,
      location,
      locale,
    });
  }, [effectiveEnabled, settings.sound, location, locale]);

  // Re-check the background registration after a reload so the panel can say
  // whether it is actually armed (registering twice is harmless).
  const armed = useRef(false);
  useEffect(() => {
    if (armed.current || !settings.enabled) return;
    armed.current = true;
    void ensurePeriodicSync().then((status) => {
      if (status !== "unknown") setPeriodicSyncStatus(status);
    });
  }, [settings.enabled]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage failures.
    }
  }, [settings]);

  // Re-arm the periodic check once push stops covering the reader
  const wasArmed = useRef(false);
  useEffect(() => {
    const was = wasArmed.current;
    wasArmed.current = pushArmed;
    if (was && !pushArmed && settings.enabled) {
      void ensurePeriodicSync().then((status) => {
        if (status !== "unknown") setPeriodicSyncStatus(status);
      });
    }
  }, [pushArmed, settings.enabled]);

  // Fetch today's times whenever alerts are on and a location is known
  // Use the effective (push-suppressed) enabled state.
  useEffect(() => {
    if (!effectiveEnabled || !location) return;

    let cancelled = false;

    const load = async () => {
      try {
        const data = await fetchTimesForLocation(location);
        if (!cancelled) setDay(data);
      } catch {
        if (!cancelled) setDay(null);
      }
    };

    void load();
    const id = window.setInterval(load, REFRESH_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [effectiveEnabled, location]);

  // Watch the clock and fire once when a prayer time is crossed
  // Use the effective (push-suppressed) enabled state.
  useEffect(() => {
    if (!effectiveEnabled || !day) return;

    const check = () => {
      const now = new Date();
      // AlAdhan's times are wall-clock in the location's timezone, so both the
      // target instant and the once-per-day key have to use that timezone too.
      const timeZone = day.timezone || undefined;
      const dateKey = prayerDayKey(now, timeZone);

      for (const prayer of day.prayers) {
        const target = prayerInstant(prayer.minutes, now, timeZone);

        const elapsed = now.getTime() - target.getTime();
        const key = `${dateKey}-${prayer.name}`;

        if (
          elapsed >= 0 &&
          elapsed < ALERT_WINDOW_MS &&
          !firedKeys.current.has(key)
        ) {
          firedKeys.current.add(key);
          setActiveAlert({ prayer: prayer.name, time: prayer.time });
          if (settings.sound) playChime();
          const label = prayerLabel(prayer.name, (name) =>
            translate(locale, name)
          );
          notify(
            `${label} — ${prayer.time}`,
            translate(locale, "alert.time"),
            key
          );
        }
      }
    };

    check();
    const id = window.setInterval(check, CHECK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [effectiveEnabled, settings.sound, day, locale]);

  // Auto-dismiss the in-page banner
  useEffect(() => {
    if (!activeAlert) return;
    const id = window.setTimeout(() => setActiveAlert(null), 45_000);
    return () => window.clearTimeout(id);
  }, [activeAlert]);

  const requestPermission = useCallback(() => {
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    void Notification.requestPermission().then(setPermission);
  }, []);

  const toggleEnabled = useCallback(() => {
    setSettings((current) => {
      const enabled = !current.enabled;
      // Turning alerts on implies wanting the system notification, if allowed
      if (
        enabled &&
        "Notification" in window &&
        Notification.permission === "default"
      ) {
        void Notification.requestPermission().then(setPermission);
      }
      return { ...current, enabled };
    });
    setLocation(readPrayerLocation());

    // Arm the browser's best-effort background check
    void ensurePeriodicSync().then((status) => {
      if (status !== "unknown") setPeriodicSyncStatus(status);
    });
  }, []);

  const toggleSound = useCallback(() => {
    setSettings((current) => ({ ...current, sound: !current.sound }));
  }, []);

  const dismissAlert = useCallback(() => setActiveAlert(null), []);

  const refreshLocation = useCallback(() => {
    setLocation(readPrayerLocation());
  }, []);

  return {
    enabled: settings.enabled,
    sound: settings.sound,
    toggleEnabled,
    toggleSound,
    permission,
    requestPermission,
    activeAlert,
    dismissAlert,
    hasLocation: location !== null,
    location,
    refreshLocation,
    backgroundSupported,
    appInstalled,
    periodicSyncStatus,
    pushArmed,
  };
}
