import { useEffect, useState } from "react";
import {
  fetchTimesForLocation,
  getNextPrayer,
  type NextPrayer,
  type PrayerDay,
} from "./prayerApi";
import {
  PRAYER_LOCATION_EVENT,
  PRAYER_LOCATION_KEY,
  readPrayerLocation,
} from "./usePrayerAlerts";

const REFRESH_MS = 30 * 60 * 1000;

export type NextPrayerStatus = "no-location" | "loading" | "ready" | "error";

export interface NextPrayerState {
  status: NextPrayerStatus;
  day: PrayerDay | null;
  next: NextPrayer | null;
  /** Ticks every second so the countdown stays live. */
  now: Date;
}

/**
 * Dashboard summary of the next prayer. Uses only the location the user has
 * already saved for prayer times — it never prompts for geolocation on its own.
 */
export function useNextPrayer(): NextPrayerState {
  const [location, setLocation] = useState(readPrayerLocation);
  const [day, setDay] = useState<PrayerDay | null>(null);
  const [status, setStatus] = useState<NextPrayerStatus>(
    location ? "loading" : "no-location"
  );
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // The prayer panel can change the location, method or offsets while this
  // dashboard stays mounted; re-read the saved location so the card does not
  // keep showing times calculated for the previous settings.
  useEffect(() => {
    const sync = (event: Event) => {
      if (
        event.type === "storage" &&
        (event as StorageEvent).key !== PRAYER_LOCATION_KEY &&
        (event as StorageEvent).key !== null
      ) {
        return;
      }
      setLocation(readPrayerLocation());
    };
    window.addEventListener(PRAYER_LOCATION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PRAYER_LOCATION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!location) return;
    let cancelled = false;

    const load = async () => {
      try {
        const data = await fetchTimesForLocation(location);
        if (cancelled) return;
        setDay(data);
        setStatus("ready");
      } catch {
        if (cancelled) return;
        // Keep the last known times if a refresh fails.
        setStatus((current) => (current === "ready" ? current : "error"));
      }
    };

    void load();
    const id = window.setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [location]);

  const next = day
    ? getNextPrayer(day.prayers, now, day.timezone || undefined)
    : null;

  return { status, day, next, now };
}
