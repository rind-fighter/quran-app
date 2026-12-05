import { useCallback, useEffect, useRef, useState } from "react";
import {
  getPushSubscription,
  pushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from "./pushClient";
import { getLocale } from "./i18n";
import type { PrayerLocation } from "./usePrayerAlerts";

export type PushStatus = "loading" | "unsupported" | "off" | "working" | "on";

export interface PushAlertsApi {
  status: PushStatus;
  error: string | null;
  next: string | null;
  timezone: string | null;
  enable: () => void;
  disable: () => void;
}

/**
 * Every setting that changes a prayer time, so editing the Asr school or an
 * offset re-registers the subscription instead of leaving the server on the
 * previous calculation.
 */
function locationKey(location: PrayerLocation): string {
  return [
    location.lat ?? "",
    location.lng ?? "",
    location.city ?? "",
    location.country ?? "",
    location.method,
    location.school ?? 0,
    location.latitudeAdjustmentMethod ?? 3,
    location.tune ?? "",
  ].join(",");
}

export function usePushAlerts(location: PrayerLocation | null): PushAlertsApi {
  const [status, setStatus] = useState<PushStatus>(() =>
    pushSupported() ? "loading" : "unsupported"
  );
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [timezone, setTimezone] = useState<string | null>(null);
  const synced = useRef<string>("");

  useEffect(() => {
    if (!pushSupported()) return;

    let cancelled = false;
    getPushSubscription()
      .then((subscription) => {
        if (cancelled) return;
        setStatus(subscription ? "on" : "off");
        if (subscription) {
          try {
            const raw = localStorage.getItem("quran_push_location");
            if (raw) synced.current = raw;
          } catch {
            // Ignore storage failures.
          }
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("off");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the server's copy of the location in step with the prayer settings
  useEffect(() => {
    if (status !== "on" || !location) return;

    const key = locationKey(location);
    if (synced.current === key) return;
    synced.current = key;

    subscribeToPush(location, getLocale())
      .then((result) => {
        setNext(result.next ?? null);
        setTimezone(result.timezone ?? null);
        try {
          localStorage.setItem("quran_push_location", key);
        } catch {
          // Ignore storage failures.
        }
      })
      .catch((subscribeError: unknown) => {
        synced.current = "";
        setError(
          subscribeError instanceof Error
            ? subscribeError.message
            : "Could not update the push location."
        );
      });
  }, [status, location]);

  const enable = useCallback(() => {
    if (!location) {
      setError("Set a prayer location first.");
      return;
    }

    setStatus("working");
    setError(null);

    subscribeToPush(location, getLocale())
      .then((result) => {
        synced.current = locationKey(location);
        try {
          localStorage.setItem("quran_push_location", synced.current);
        } catch {
          // Ignore storage failures.
        }
        setNext(result.next ?? null);
        setTimezone(result.timezone ?? null);
        setStatus("on");
      })
      .catch((subscribeError: unknown) => {
        setError(
          subscribeError instanceof Error
            ? subscribeError.message
            : "Could not enable push alerts."
        );
        setStatus("off");
      });
  }, [location]);

  const disable = useCallback(() => {
    setStatus("working");
    setError(null);

    unsubscribeFromPush()
      .then(() => {
        synced.current = "";
        try {
          localStorage.removeItem("quran_push_location");
        } catch {
          // Ignore storage failures.
        }
        setNext(null);
        setTimezone(null);
        setStatus("off");
      })
      .catch((unsubscribeError: unknown) => {
        setError(
          unsubscribeError instanceof Error
            ? unsubscribeError.message
            : "Could not disable push alerts."
        );
        setStatus("on");
      });
  }, []);

  return { status, error, next, timezone, enable, disable };
}
