import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { assetUrl } from "./assetUrl";
import { NAME_MEANINGS_UR } from "./data/nameMeanings.ur";
import { normalizeSearchText } from "./duas";
import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import { NAMES_OF_ALLAH } from "./names";
import {
  headingFromOrientation,
  normalizeHeading,
  qiblaBearing,
} from "./qibla";
import { isDarkTheme, THEMES, type Theme } from "./useSettings";

const QIBLA_KEY = "quran_qibla_location";
const TASBIH_KEY = "quran_tasbih";

type CompassState = "idle" | "active" | "denied" | "unsupported";
type DhikrId = "subhanallah" | "alhamdulillah" | "allahuakbar" | "tahlil";

const DHIKR: Array<{ id: DhikrId; arabic: string }> = [
  { id: "subhanallah", arabic: "سُبْحَانَ اللَّهِ" },
  { id: "alhamdulillah", arabic: "الْحَمْدُ لِلَّهِ" },
  { id: "allahuakbar", arabic: "اللَّهُ أَكْبَرُ" },
  { id: "tahlil", arabic: "لَا إِلَهَ إِلَّا اللَّهُ" },
];

const TARGETS = [0, 33, 99, 100];

interface StoredLocation {
  lat: number;
  lng: number;
}

interface TasbihState {
  dhikr: DhikrId;
  count: number;
  target: number;
}

function readLocation(): StoredLocation | null {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(QIBLA_KEY) ?? "null"
    ) as Partial<StoredLocation> | null;
    if (typeof parsed?.lat === "number" && typeof parsed?.lng === "number") {
      return { lat: parsed.lat, lng: parsed.lng };
    }
  } catch {
    // Ignore storage failures.
  }
  return null;
}

function readTasbih(): TasbihState {
  const fallback: TasbihState = { dhikr: "subhanallah", count: 0, target: 33 };
  try {
    const parsed = JSON.parse(localStorage.getItem(TASBIH_KEY) ?? "null") as {
      dhikr?: string;
      count?: number;
      target?: number;
    } | null;
    const dhikr = DHIKR.some((item) => item.id === parsed?.dhikr)
      ? (parsed?.dhikr as DhikrId)
      : fallback.dhikr;
    const count =
      typeof parsed?.count === "number" &&
      Number.isInteger(parsed.count) &&
      parsed.count >= 0
        ? parsed.count
        : fallback.count;
    const target =
      typeof parsed?.target === "number" && TARGETS.includes(parsed.target)
        ? parsed.target
        : fallback.target;
    return { dhikr, count, target };
  } catch {
    return fallback;
  }
}

export default function MorePanel({
  onClose,
  theme,
  setTheme,
}: {
  onClose: () => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}) {
  const { t, locale } = useLocale();
  const [location, setLocation] = useState<StoredLocation | null>(readLocation);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<
    "denied" | "failed" | null
  >(null);
  const [compass, setCompass] = useState<CompassState>("idle");
  const [heading, setHeading] = useState<number | null>(null);
  const headingRef = useRef<number | null>(null);
  const [tasbih, setTasbih] = useState<TasbihState>(readTasbih);
  const [nameQuery, setNameQuery] = useState("");

  const filteredNames = useMemo(() => {
    const query = normalizeSearchText(nameQuery.trim());
    if (!query) return NAMES_OF_ALLAH;
    return NAMES_OF_ALLAH.filter((name) =>
      normalizeSearchText(
        `${name.number} ${name.arabic} ${name.transliteration} ${name.meaning} ${NAME_MEANINGS_UR[name.number] ?? ""}`
      ).includes(query)
    );
  }, [nameQuery]);

  useEffect(() => {
    try {
      localStorage.setItem(TASBIH_KEY, JSON.stringify(tasbih));
    } catch {
      // Ignore storage failures.
    }
  }, [tasbih]);

  useEffect(() => {
    if (compass !== "active") return;

    const handleOrientation = (event: Event) => {
      const next = headingFromOrientation(
        event as DeviceOrientationEvent & { webkitCompassHeading?: number }
      );
      if (next === null) return;
      headingRef.current = next;
      setHeading(next);
    };

    window.addEventListener("deviceorientationabsolute", handleOrientation);
    window.addEventListener("deviceorientation", handleOrientation);

    // Desktops often expose the API but never emit events.
    const watchdog = window.setTimeout(() => {
      if (headingRef.current === null) setCompass("unsupported");
    }, 2500);

    return () => {
      window.removeEventListener(
        "deviceorientationabsolute",
        handleOrientation
      );
      window.removeEventListener("deviceorientation", handleOrientation);
      window.clearTimeout(watchdog);
    };
  }, [compass]);

  async function enableCompass() {
    const orientation = window.DeviceOrientationEvent as unknown as
      { requestPermission?: () => Promise<string> } | undefined;
    if (!orientation) {
      setCompass("unsupported");
      return;
    }

    if (orientation.requestPermission) {
      try {
        const result = await orientation.requestPermission();
        if (result !== "granted") {
          setCompass("denied");
          return;
        }
      } catch {
        setCompass("denied");
        return;
      }
    }

    setCompass("active");
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      setLocationError("failed");
      return;
    }

    setLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setLocation(next);
        setLocating(false);
        try {
          localStorage.setItem(QIBLA_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage failures.
        }
        void enableCompass();
      },
      (error) => {
        setLocating(false);
        setLocationError(
          error.code === error.PERMISSION_DENIED ? "denied" : "failed"
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 300_000 }
    );
  }

  const bearing = location ? qiblaBearing(location.lat, location.lng) : null;
  const needle =
    bearing === null ? 0 : normalizeHeading(bearing - (heading ?? 0));

  const activeDhikr =
    DHIKR.find((item) => item.id === tasbih.dhikr) ?? DHIKR[0];
  const progress =
    tasbih.target > 0 ? Math.min(100, (tasbih.count / tasbih.target) * 100) : 0;
  const reached = tasbih.target > 0 && tasbih.count >= tasbih.target;

  function countTap() {
    // Functional update: two taps in one batch must both count.
    setTasbih((current) => ({ ...current, count: current.count + 1 }));

    if (typeof navigator.vibrate === "function") {
      const next = tasbih.count + 1;
      navigator.vibrate(
        tasbih.target > 0 && next === tasbih.target ? [24, 40, 24] : 12
      );
    }
  }

  return (
    <section className="panel more-panel">
      <div className="panel-head">
        <h2>{t("tools.title")}</h2>
        <button onClick={onClose}>{t("panel.close")}</button>
      </div>

            <section className="tool-block theme-block">
        <h3>
          <img
            className="tool-block-icon"
            src={assetUrl("images/card-look.jpg")}
            alt=""
            aria-hidden="true"
          />
          {t("theme.title")}
        </h3>
        <p className="muted small">{t("theme.hint")}</p>
        <div className="theme-mode" role="group" aria-label={t("theme.mode")}>
          <button
            type="button"
            className={isDarkTheme(theme) ? "active" : ""}
            onClick={() => setTheme("dark")}
            aria-pressed={isDarkTheme(theme)}
          >
            <span aria-hidden="true">☾</span> {t("theme.darkMode")}
          </button>
          <button
            type="button"
            className={!isDarkTheme(theme) ? "active" : ""}
            onClick={() => setTheme("sand")}
            aria-pressed={!isDarkTheme(theme)}
          >
            <span aria-hidden="true">☀</span> {t("theme.lightMode")}
          </button>
        </div>
        <div className="theme-grid" role="group" aria-label={t("theme.title")}>
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={
                item.id === theme ? "theme-option active" : "theme-option"
              }
              onClick={() => setTheme(item.id)}
              aria-pressed={item.id === theme}
            >
              <span
                className="theme-swatch"
                style={{ background: item.bg, borderColor: item.accent }}
                aria-hidden="true"
              >
                <span style={{ background: item.accent }} aria-hidden="true" />
              </span>
              <span className="theme-name">{t(`theme.name.${item.id}`)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="tool-block">
        <h3>
          <img
            className="tool-block-icon"
            src={assetUrl("images/tool-qibla.jpg")}
            alt=""
            aria-hidden="true"
          />
          {t("tools.qibla")}
        </h3>
        <p className="muted small">{t("tools.qiblaHint")}</p>

        <div className="qibla-stage">
          <div
            className="qibla-dial"
            style={{ "--angle": `${needle}deg` } as CSSProperties}
            role="img"
            aria-label={
              bearing === null
                ? t("tools.needLocation")
                : t("tools.bearing", { degrees: bearing.toFixed(1) })
            }
          >
            <span className="qibla-north" aria-hidden="true">
              N
            </span>
            <span className="qibla-needle" aria-hidden="true">
              <span className="qibla-marker">◆</span>
            </span>
            <span className="qibla-hub" aria-hidden="true" />
          </div>

          <div className="qibla-readout">
            {bearing === null ? (
              <p className="muted small">{t("tools.needLocation")}</p>
            ) : (
              <p>{t("tools.bearing", { degrees: bearing.toFixed(1) })}</p>
            )}

            <div className="tool-actions">
              <button className="pill-btn" onClick={locate} disabled={locating}>
                {locating ? t("tools.locating") : t("tools.locate")}
              </button>
              {bearing !== null && compass === "idle" && (
                <button
                  className="pill-btn"
                  onClick={() => void enableCompass()}
                >
                  {t("tools.enableCompass")}
                </button>
              )}
            </div>

            {locationError && (
              <p className="error small">
                {t(
                  locationError === "denied"
                    ? "prayer.geoDenied"
                    : "prayer.geoFailed"
                )}
              </p>
            )}
            {compass === "denied" && (
              <p className="muted small">{t("tools.compassDenied")}</p>
            )}
            {compass === "unsupported" && (
              <p className="muted small">{t("tools.compassUnsupported")}</p>
            )}
            {compass === "active" && (
              <p className="muted small">{t("tools.compassHint")}</p>
            )}
          </div>
        </div>
      </section>

      <section className="tool-block">
        <h3>
          <img
            className="tool-block-icon"
            src={assetUrl("images/tool-tasbih.jpg")}
            alt=""
            aria-hidden="true"
          />
          {t("tools.tasbih")}
        </h3>
        <p className="muted small">{t("tools.tasbihHint")}</p>

        <div
          className="dhikr-picker"
          role="group"
          aria-label={t("tools.tasbih")}
        >
          {DHIKR.map((item) => (
            <button
              key={item.id}
              className={
                tasbih.dhikr === item.id ? "chip-btn active" : "chip-btn"
              }
              aria-pressed={tasbih.dhikr === item.id}
              onClick={() => setTasbih({ ...tasbih, dhikr: item.id })}
            >
              {t(`tools.${item.id}`)}
            </button>
          ))}
        </div>

        <p className="tasbih-arabic" dir="rtl" lang="ar">
          {activeDhikr.arabic}
        </p>

        <button
          className="tasbih-count"
          onClick={countTap}
          aria-label={t("tools.tapToCount")}
        >
          <span>{tasbih.count}</span>
          <small>{reached ? t("tools.reached") : t("tools.tapToCount")}</small>
        </button>

        {progress > 0 && (
          <div className="tasbih-progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>
        )}

        <div className="tasbih-footer">
          <label className="tasbih-target">
            <span>{t("tools.target")}</span>
            <select
              value={tasbih.target}
              onChange={(e) =>
                setTasbih({ ...tasbih, target: Number(e.target.value) })
              }
            >
              <option value={0}>{t("tools.targetNone")}</option>
              {TARGETS.filter((value) => value > 0).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <button
            className="link-btn"
            onClick={() => setTasbih({ ...tasbih, count: 0 })}
          >
            {t("tools.reset")}
          </button>
        </div>
      </section>

      <section className="tool-block names-block">
        <h3>
          <img
            className="tool-block-icon"
            src={assetUrl("images/tool-names.jpg")}
            alt=""
            aria-hidden="true"
          />
          {t("names.title")}
        </h3>
        <p className="muted small">{t("names.intro")}</p>

        <input
          className="names-search"
          type="search"
          value={nameQuery}
          onChange={(e) => setNameQuery(e.target.value)}
          placeholder={t("names.search")}
          aria-label={t("names.search")}
        />
        <p className="muted small names-count">
          {t("names.count", {
            count: formatDigits(filteredNames.length, locale),
          })}
        </p>

        {filteredNames.length === 0 ? (
          <p className="muted small">{t("names.empty")}</p>
        ) : (
          <ul className="names-grid">
            {filteredNames.map((name) => {
              const urduMeaning =
                locale === "ur" ? NAME_MEANINGS_UR[name.number] : null;
              return (
                <li key={name.number} className="name-card">
                  <span className="name-number">
                    {formatDigits(name.number, locale)}
                  </span>
                  <span className="name-arabic" dir="rtl" lang="ar">
                    {name.arabic}
                  </span>
                  <span className="name-translit" dir="ltr" lang="en">
                    {name.transliteration}
                  </span>
                  <span
                    className="name-meaning"
                    dir={urduMeaning ? "rtl" : "ltr"}
                    lang={urduMeaning ? "ur" : "en"}
                  >
                    {urduMeaning ?? name.meaning}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <p className="names-source">{t("names.attribution")}</p>
      </section>

      <section className="tool-block about-block">
        <h3>{t("tools.about")}</h3>
        <p className="muted small">{t("tools.guest")}</p>

        <h4>{t("tools.sources")}</h4>
        <ul className="about-sources">
          <li>{t("tools.sourceQuran")}</li>
          <li>{t("tools.sourceAudio")}</li>
          <li>{t("tools.sourceDuas")}</li>
          <li>{t("tools.sourceNames")}</li>
        </ul>
        <p className="muted small">{t("tools.sourceNote")}</p>
      </section>
    </section>
  );
}
