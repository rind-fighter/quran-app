import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ASR_SCHOOLS,
  CALCULATION_METHODS,
  LATITUDE_RULES,
  NO_OFFSETS,
  OFFSET_PRAYERS,
  clampOffset,
  describeOffsets,
  fetchPrayerTimes,
  fetchPrayerTimesByCity,
  formatCountdown,
  formatTune,
  getNextPrayer,
  hasCity,
  hasCoordinates,
  type OffsetPrayer,
  type PrayerDay,
  type PrayerOffsets,
} from "./prayerApi";
import {
  readPrayerLocation,
  savePrayerLocation,
  type PrayerAlertsApi,
} from "./usePrayerAlerts";
import { formatDigits } from "./formatDigits";
import { prayerLabel, useLocale, type MessageKey } from "./i18n";
import { usePushAlerts } from "./usePushAlerts";
import {
  PUSH_CHANGED_EVENT,
  listSubscriptions,
  removeSubscription,
  type StoredSubscription,
} from "./pushClient";
import {
  isServiceWorkerSupported,
  requestImmediateCheck,
  type ImmediateCheckResult,
} from "./pwa";
import {
  LATITUDE_KEY,
  METHOD_KEY,
  OFFSETS_KEY,
  SCHOOL_KEY,
  readLatitudeRule,
  readMethod,
  readOffsets,
  readSchool,
  type CalcSettings,
} from "./prayerSettings";

type Status = "locating" | "loading" | "ready" | "error";

/** What the current times were queried with, so it can be saved and re-queried. */
type QueriedPlace =
  { lat: number; lng: number } | { city: string; country: string };

interface Props {
  onClose: () => void;
  alerts: PrayerAlertsApi;
}

const METHOD_KEYS: Record<number, MessageKey> = {
  1: "prayer.method.karachi",
  2: "prayer.method.isna",
  3: "prayer.method.mwl",
  4: "prayer.method.ummAlQura",
  5: "prayer.method.egypt",
  8: "prayer.method.gulf",
};

const ASR_KEYS: Record<number, MessageKey> = {
  0: "prayer.asrStandard",
  1: "prayer.asrHanafi",
};

const LATITUDE_KEYS: Record<number, MessageKey> = {
  1: "prayer.latMiddle",
  2: "prayer.latSeventh",
  3: "prayer.latAngle",
};

const LATITUDE_HINT_KEYS: Record<number, MessageKey> = {
  1: "prayer.latHintMiddle",
  2: "prayer.latHintSeventh",
  3: "prayer.latHintAngle",
};

export default function PrayerTimes({ onClose, alerts }: Props) {
  const { t, locale } = useLocale();
  const push = usePushAlerts(alerts.location);
  const [status, setStatus] = useState<Status>("locating");
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<PrayerDay | null>(null);
  // Reopen on the saved place instead of prompting for geolocation again, and
  // keep it so changing the method/school/offsets re-queries the same place.
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    () => {
      const saved = readPrayerLocation();
      return saved && hasCoordinates(saved)
        ? { lat: saved.lat, lng: saved.lng }
        : null;
    }
  );
  const [cityQuery, setCityQuery] = useState<{
    city: string;
    country: string;
  } | null>(() => {
    const saved = readPrayerLocation();
    return saved && hasCity(saved)
      ? { city: saved.city, country: saved.country ?? "" }
      : null;
  });
  const [method, setMethod] = useState<number>(readMethod);
  const [school, setSchool] = useState<number>(readSchool);
  const [latitudeRule, setLatitudeRule] = useState<number>(readLatitudeRule);
  const [offsets, setOffsets] = useState<PrayerOffsets>(readOffsets);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [cityFormOpen, setCityFormOpen] = useState(false);
  const [storedSubs, setStoredSubs] = useState<StoredSubscription[] | null>(
    null
  );
  const [subsError, setSubsError] = useState<string | null>(null);
  const [checkState, setCheckState] = useState<
    "idle" | "working" | ImmediateCheckResult
  >("idle");
  const [swSupported] = useState(isServiceWorkerSupported);
  const requested = useRef(false);
  const stagedOffsets = useRef<PrayerOffsets>(offsets);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) void requestImmediateCheck({ record: false });
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(METHOD_KEY, String(method));
      localStorage.setItem(SCHOOL_KEY, String(school));
      localStorage.setItem(LATITUDE_KEY, String(latitudeRule));
      localStorage.setItem(OFFSETS_KEY, JSON.stringify(offsets));
    } catch {
      // Ignore storage failures.
    }
  }, [method, school, latitudeRule, offsets]);

  const runCheckNow = useCallback(async () => {
    setCheckState("working");
    setCheckState(await requestImmediateCheck());
  }, []);

  const activeSettings = useMemo<CalcSettings>(
    () => ({ method, school, latitudeRule, offsets }),
    [method, school, latitudeRule, offsets]
  );

  const applyDay = useCallback(
    (data: PrayerDay, settings: CalcSettings, place: QueriedPlace) => {
      setDay(data);
      setNow(new Date());
      setUpdatedAt(new Date());
      setStatus("ready");
      // Save whichever kind of place produced these times. A city lookup has no
      // coordinates, so it is stored by name instead of pretending it has some.
      savePrayerLocation({
        ...place,
        label:
          "city" in place
            ? [place.city, place.country].filter(Boolean).join(", ")
            : undefined,
        method: settings.method,
        school: settings.school,
        tune: formatTune(settings.offsets),
        latitudeAdjustmentMethod: settings.latitudeRule,
      });
      alerts.refreshLocation();
    },
    [alerts]
  );

  const load = useCallback(
    async (lat: number, lng: number, settings: CalcSettings) => {
      setStatus("loading");
      setError(null);
      try {
        const data = await fetchPrayerTimes(
          lat,
          lng,
          settings.method,
          settings.school,
          {
            tune: formatTune(settings.offsets),
            latitudeAdjustmentMethod: settings.latitudeRule,
          }
        );
        applyDay(data, settings, { lat, lng });
      } catch {
        setError(t("prayer.errorLoad"));
        setStatus("error");
      }
    },
    [applyDay, t]
  );

  const loadCity = useCallback(
    async (
      query: { city: string; country: string },
      settings: CalcSettings
    ) => {
      setStatus("loading");
      setError(null);
      try {
        const data = await fetchPrayerTimesByCity(
          query.city,
          query.country,
          settings.method,
          settings.school,
          {
            tune: formatTune(settings.offsets),
            latitudeAdjustmentMethod: settings.latitudeRule,
          }
        );
        applyDay(data, settings, query);
      } catch {
        setError(t("prayer.cityError"));
        setStatus("error");
      }
    },
    [applyDay, t]
  );

  const locate = useCallback(
    (settings: CalcSettings) => {
      if (!("geolocation" in navigator)) {
        setError(t("prayer.geoUnsupported"));
        setStatus("error");
        setCityFormOpen(true);
        return;
      }

      setStatus("locating");
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setCoords({ lat: latitude, lng: longitude });
          setCityQuery(null);
          savePrayerLocation({
            lat: latitude,
            lng: longitude,
            method: settings.method,
            school: settings.school,
            tune: formatTune(settings.offsets),
            latitudeAdjustmentMethod: settings.latitudeRule,
          });
          alerts.refreshLocation();
          void load(latitude, longitude, settings);
        },
        (geoError) => {
          setError(
            geoError.code === geoError.PERMISSION_DENIED
              ? t("prayer.geoDenied")
              : t("prayer.geoFailed")
          );
          setStatus("error");
          setCityFormOpen(true);
        },
        { timeout: 15000, maximumAge: 10 * 60 * 1000 }
      );
    },
    [alerts, load, t]
  );

  // First load for the saved place (or geolocation when none is saved). The
  // fetch starts a tick later so this effect only schedules work; StrictMode's
  // double mount then cancels the first timer and runs the second once.
  useEffect(() => {
    if (requested.current) return;

    const timer = window.setTimeout(() => {
      if (requested.current) return;
      requested.current = true;
      if (coords) {
        void load(coords.lat, coords.lng, activeSettings);
      } else if (cityQuery) {
        void loadCity(cityQuery, activeSettings);
      } else {
        locate(activeSettings);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [activeSettings, cityQuery, coords, load, loadCity, locate]);

  // Devices subscribed to push, kept in sync with the local push server.
  useEffect(() => {
    let cancelled = false;

    const refresh = () => {
      listSubscriptions()
        .then((subs) => {
          if (cancelled) return;
          setStoredSubs(subs);
          setSubsError(null);
        })
        .catch(() => {
          if (!cancelled) setStoredSubs([]);
        });
    };

    refresh();
    window.addEventListener(PUSH_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(PUSH_CHANGED_EVENT, refresh);
    };
  }, []);

  const removeStored = useCallback((id: string) => {
    setSubsError(null);
    removeSubscription(id)
      .then(() =>
        setStoredSubs((subs) => (subs ?? []).filter((item) => item.id !== id))
      )
      .catch((removeError) => {
        setSubsError(removeError instanceof Error ? removeError.message : null);
      });
  }, []);

  // The countdown needs a ticking clock, but only while times are on screen.
  useEffect(() => {
    if (status !== "ready") return;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  /** Reload with new calculation settings, reusing the known location. */
  const reload = useCallback(
    (settings: CalcSettings) => {
      if (coords) {
        void load(coords.lat, coords.lng, settings);
      } else if (cityQuery) {
        void loadCity(cityQuery, settings);
      } else if (day?.latitude != null && day.longitude != null) {
        void load(day.latitude, day.longitude, settings);
      } else {
        locate(settings);
      }
    },
    [cityQuery, coords, day, load, loadCity, locate]
  );

  function changeMethod(value: number) {
    setMethod(value);
    reload({ ...activeSettings, method: value });
  }

  function changeSchool(value: number) {
    setSchool(value);
    reload({ ...activeSettings, school: value });
  }

  function changeLatitudeRule(value: number) {
    setLatitudeRule(value);
    reload({ ...activeSettings, latitudeRule: value });
  }

  function updateOffset(prayer: OffsetPrayer, value: string) {
    const next = {
      ...stagedOffsets.current,
      [prayer]: clampOffset(Number(value)),
    };
    stagedOffsets.current = next;
    setOffsets(next);
  }

  function commitOffsets() {
    reload({ ...activeSettings, offsets: stagedOffsets.current });
  }

  function resetOffsets() {
    stagedOffsets.current = NO_OFFSETS;
    setOffsets(NO_OFFSETS);
    reload({ ...activeSettings, offsets: NO_OFFSETS });
  }

  async function submitCity(event: FormEvent) {
    event.preventDefault();
    const name = city.trim();
    if (!name) {
      setError(t("prayer.cityRequired"));
      return;
    }

    setStatus("loading");
    setError(null);
    setCoords(null);
    try {
      const data = await fetchPrayerTimesByCity(
        name,
        country.trim(),
        method,
        school,
        {
          tune: formatTune(offsets),
          latitudeAdjustmentMethod: latitudeRule,
        }
      );
      applyDay(data, activeSettings, {
        city: name,
        country: country.trim(),
      });
      setCityQuery({ city: name, country: country.trim() });
      setCityFormOpen(false);
    } catch {
      setError(t("prayer.cityError"));
      setStatus("error");
    }
  }

  const next = day
    ? getNextPrayer(day.prayers, now, day.timezone || undefined)
    : null;

  const checkMessage =
    checkState === "working"
      ? t("prayer.checkWorking")
      : checkState === "sent"
        ? t("prayer.checkSent")
        : checkState === "throttled"
          ? t("prayer.checkThrottled")
          : checkState === "failed"
            ? t("prayer.checkFailed")
            : checkState === "unsupported"
              ? t("prayer.checkUnsupported")
              : null;

  const offsetsSummary = describeOffsets(offsets);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{t("prayer.title")}</h2>
        <button onClick={onClose}>{t("prayer.close")}</button>
      </div>

      {(status === "locating" || status === "loading") && (
        <p className="muted">
          {t(status === "locating" ? "prayer.locating" : "prayer.loading")}
        </p>
      )}

      {status === "error" && error && (
        <div className="prayer-error">
          <p className="error">{error}</p>
          <button
            className="pill-btn primary"
            onClick={() => reload(activeSettings)}
          >
            {t("prayer.tryAgain")}
          </button>
        </div>
      )}

      {status === "ready" && day && next && (
        <>
          <div className="next-prayer">
            <span className="next-label">
              {next.tomorrow
                ? t("dash.tomorrow", {
                    prayer: prayerLabel(next.prayer.name, t),
                  })
                : `${t("dash.nextPrayer")}: ${prayerLabel(
                    next.prayer.name,
                    t
                  )}`}
            </span>
            <strong className="next-countdown">
              {formatDigits(
                formatCountdown(next.target.getTime() - now.getTime()),
                locale
              )}
            </strong>
            <span className="next-time">
              {t("prayer.at", {
                time: formatDigits(next.prayer.time, locale),
              })}
            </span>
          </div>

          <p className="prayer-date">
            <span className="prayer-hijri">
              {locale !== "en"
                ? day.hijriLabelAr || day.hijriLabel
                : day.hijriLabel || day.dateLabel}
            </span>
            <span className="muted">{t("prayer.hijriCaveat")}</span>
          </p>

          <ul className="prayer-list">
            {day.prayers.map((prayer) => (
              <li
                key={prayer.name}
                className={
                  next.prayer.name === prayer.name && !next.tomorrow
                    ? "prayer-row current"
                    : "prayer-row"
                }
              >
                <span>{prayerLabel(prayer.name, t)}</span>
                <span className="prayer-time">
                  {formatDigits(prayer.time, locale)}
                </span>
              </li>
            ))}
          </ul>

          <div className="prayer-footer">
            <span className="muted">
              {day.dateLabel}
              {day.timezone ? ` · ${day.timezone}` : ""}
            </span>
            <div className="prayer-selects">
              <label className="method-select">
                <span>{t("prayer.calc")}</span>
                <select
                  value={method}
                  onChange={(event) => changeMethod(Number(event.target.value))}
                >
                  {CALCULATION_METHODS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {t(METHOD_KEYS[option.id] ?? "prayer.method.mwl")}
                    </option>
                  ))}
                </select>
              </label>
              <label className="method-select">
                <span>{t("prayer.asr")}</span>
                <select
                  value={school}
                  onChange={(event) => changeSchool(Number(event.target.value))}
                >
                  {ASR_SCHOOLS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {t(ASR_KEYS[option.id] ?? "prayer.asrStandard")}
                    </option>
                  ))}
                </select>
              </label>
              <label className="method-select">
                <span>{t("prayer.highLat")}</span>
                <select
                  value={latitudeRule}
                  onChange={(event) =>
                    changeLatitudeRule(Number(event.target.value))
                  }
                >
                  {LATITUDE_RULES.map((option) => (
                    <option key={option.id} value={option.id}>
                      {t(LATITUDE_KEYS[option.id] ?? "prayer.latAngle")}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <p className="muted small latitude-hint">
            {t(LATITUDE_HINT_KEYS[latitudeRule] ?? "prayer.latHintAngle")}
          </p>

          <p className="muted small calculation-note">
            {t("prayer.using", {
              method: t(METHOD_KEYS[method] ?? "prayer.method.mwl"),
              school: t(ASR_KEYS[school] ?? "prayer.asrStandard"),
              latitude: t(LATITUDE_KEYS[latitudeRule] ?? "prayer.latAngle"),
            })}
            {" · "}
            {offsetsSummary
              ? t("prayer.offsets", { list: offsetsSummary })
              : t("prayer.noOffsets")}
            {updatedAt
              ? ` · ${t("prayer.updated", {
                  time: updatedAt.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                })}`
              : ""}
          </p>

          <details className="prayer-offsets">
            <summary>{t("prayer.manualOffsets")}</summary>
            <p className="muted small">{t("prayer.offsetsHelp")}</p>
            <div className="offset-grid">
              {OFFSET_PRAYERS.map((prayer) => (
                <label key={prayer} className="offset-field">
                  <span>{prayer}</span>
                  <input
                    type="number"
                    min={-60}
                    max={60}
                    step={1}
                    inputMode="numeric"
                    value={offsets[prayer]}
                    onChange={(event) =>
                      updateOffset(prayer, event.target.value)
                    }
                    onBlur={commitOffsets}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                    }}
                  />
                </label>
              ))}
            </div>
            <button className="pill-btn" onClick={resetOffsets}>
              {t("prayer.resetOffsets")}
            </button>
          </details>

          <div className="alerts-box">
            <h3>{t("prayer.alerts")}</h3>
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={alerts.enabled}
                onChange={alerts.toggleEnabled}
              />
              <span>{t("prayer.notify")}</span>
            </label>
            {alerts.enabled && alerts.pushArmed && (
              <p className="muted small">{t("prayer.paused")}</p>
            )}
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={alerts.sound}
                onChange={alerts.toggleSound}
              />
              <span>{t("prayer.sound")}</span>
            </label>
            {alerts.enabled && alerts.permission === "default" && (
              <button className="pill-btn" onClick={alerts.requestPermission}>
                {t("prayer.enableNotifications")}
              </button>
            )}
            {alerts.enabled && alerts.permission === "denied" && (
              <p className="muted small">{t("prayer.blocked")}</p>
            )}
            {alerts.enabled && alerts.permission === "unsupported" && (
              <p className="muted small">{t("prayer.unsupported")}</p>
            )}
            {alerts.enabled && (
              <>
                {alerts.backgroundSupported ? (
                  <>
                    {!alerts.appInstalled && !alerts.pushArmed && (
                      <p className="muted small">{t("prayer.install")}</p>
                    )}
                    {alerts.periodicSyncStatus === "registered" && (
                      <p className="muted small">{t("prayer.bgRegistered")}</p>
                    )}
                    {alerts.periodicSyncStatus === "denied" && (
                      <p className="muted small">{t("prayer.bgBlocked")}</p>
                    )}
                    {alerts.periodicSyncStatus === "failed" && (
                      <p className="muted small">{t("prayer.bgFailed")}</p>
                    )}
                  </>
                ) : (
                  <p className="muted small">{t("prayer.noBackground")}</p>
                )}
                {swSupported && (
                  <div className="check-now">
                    <button
                      className="pill-btn secondary"
                      onClick={runCheckNow}
                      disabled={checkState === "working"}
                      title={t("prayer.checkTitle")}
                    >
                      {t(
                        checkState === "working"
                          ? "prayer.checking"
                          : "prayer.checkNow"
                      )}
                    </button>
                    {checkMessage && (
                      <p className="muted small">{checkMessage}</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="push-box">
            <h3>{t("prayer.pushTitle")}</h3>
            {push.status === "unsupported" ? (
              <p className="muted small">{t("prayer.pushUnsupported")}</p>
            ) : (
              <>
                <p className="muted small">{t("prayer.pushExplain")}</p>
                {push.status === "on" ? (
                  <>
                    <p className="muted small">
                      {t("prayer.pushOn", {
                        timezone: push.timezone ? ` (${push.timezone})` : "",
                        next: push.next
                          ? t("prayer.pushNext", { next: push.next })
                          : "",
                      })}
                    </p>
                    <button className="pill-btn" onClick={push.disable}>
                      {t("prayer.pushDisable")}
                    </button>
                  </>
                ) : (
                  <button
                    className="pill-btn primary"
                    onClick={push.enable}
                    disabled={!alerts.hasLocation || push.status === "working"}
                  >
                    {push.status === "working"
                      ? t("prayer.pushWorking")
                      : t("prayer.pushEnable")}
                  </button>
                )}
                {!alerts.hasLocation && (
                  <p className="muted small">{t("prayer.setLocation")}</p>
                )}
                {push.error && <p className="error small">{push.error}</p>}
              </>
            )}
          </div>

          {storedSubs !== null && storedSubs.length > 0 && (
            <div className="subs-panel">
              <h3>{t("prayer.devices")}</h3>
              <p className="muted small">{t("prayer.devicesHelp")}</p>
              <ul>
                {storedSubs.map((sub) => (
                  <li key={sub.id}>
                    <span>
                      {sub.label ?? sub.timezone ?? t("prayer.unknownLocation")}
                    </span>
                    <span className="muted small">
                      {sub.timezone ?? ""}
                      {sub.updatedAt
                        ? ` · ${new Date(sub.updatedAt).toLocaleDateString()}`
                        : ""}
                    </span>
                    <button
                      className="pill-btn small"
                      onClick={() => removeStored(sub.id)}
                    >
                      {t("prayer.remove")}
                    </button>
                  </li>
                ))}
              </ul>
              {subsError && <p className="error small">{subsError}</p>}
            </div>
          )}
        </>
      )}

      {status !== "locating" && (
        <div className="city-fallback">
          {cityFormOpen ? (
            <form className="city-form" onSubmit={submitCity}>
              <label>
                <span>{t("prayer.city")}</span>
                <input
                  type="text"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder={t("prayer.cityPlaceholder")}
                  required
                />
              </label>
              <label>
                <span>{t("prayer.country")}</span>
                <input
                  type="text"
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  placeholder={t("prayer.countryPlaceholder")}
                />
              </label>
              <button type="submit" className="pill-btn">
                {t("prayer.getTimes")}
              </button>
            </form>
          ) : (
            <button className="link-btn" onClick={() => setCityFormOpen(true)}>
              {t("prayer.enterCity")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
