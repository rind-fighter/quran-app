import { useEffect, useState } from "react";
import { assetUrl } from "./assetUrl";
import { formatDigits } from "./formatDigits";
import { prayerLabel, useLocale, type MessageKey } from "./i18n";
import {
  formatCountdown,
  prayerInstant,
  type NextPrayer,
  type PrayerEntry,
} from "./prayerApi";
import type { SurahMeta } from "./quranApi";
import type { LastRead } from "./useLastRead";
import type { RecentSurah } from "./useRecentSurahs";
import { useNextPrayer } from "./useNextPrayer";
import {
  BACKGROUND_STYLES,
  BORDER_STYLES,
  isDarkTheme,
  THEMES,
  type BackgroundStyle,
  type BorderStyle,
  type Theme,
} from "./useSettings";
import DailyInspiration from "./DailyInspiration";
import OfflineDownload from "./OfflineDownload";

/** Circular progress ring, used by the hero and the daily-goal card. */
function GoalRing({
  percent,
  done,
  locale,
  large = false,
}: {
  percent: number;
  done: number;
  locale: string;
  large?: boolean;
}) {
  const circumference = 2 * Math.PI * 18;

  return (
    <span
      className={`dash-goal-ring${large ? " dash-goal-ring-lg" : ""}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 44 44">
        <circle className="dash-goal-track" cx="22" cy="22" r="18" />
        <circle
          className="dash-goal-value"
          cx="22"
          cy="22"
          r="18"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
        />
      </svg>
      <span className="dash-goal-ring-inner">{formatDigits(done, locale)}</span>
    </span>
  );
}

/** How far the current interval between two prayers has run, in percent. */
function prayerIntervalPercent(
  now: Date,
  next: NextPrayer,
  prayers: PrayerEntry[],
  timeZone?: string
): number {
  const lastPrayer = Math.max(...prayers.map((entry) => entry.minutes));
  const previous = next.tomorrow
    ? lastPrayer
    : ([...prayers]
        .reverse()
        .find(
          (entry) =>
            entry.minutes <= next.prayer.minutes &&
            entry.name !== next.prayer.name
        )?.minutes ?? 0);

  // Compare absolute instants so a device in another timezone or a location
  // with its own clock still gets a truthful interval.
  const start = prayerInstant(previous, now, timeZone);
  const total = next.target.getTime() - start.getTime();
  if (!Number.isFinite(previous) || total <= 0) return 0;

  const elapsed = now.getTime() - start.getTime();
  return Math.min(100, Math.max(0, (elapsed / total) * 100));
}

/** Compact status board shown above the surah library. */
interface Props {
  lastRead: LastRead | null;
  surahs: SurahMeta[];
  recent: RecentSurah[];
  bookmarks: number;
  onOpenSurah: (surah: number, name: string, ayah?: number) => void;
  onOpenPanel: (panel: "prayer" | "bookmarks" | "more") => void;
  dailyGoal: number;
  setDailyGoal: (goal: number) => void;
  /** Ayahs reached today */
  goalProgress: number;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  borderStyle: BorderStyle;
  setBorderStyle: (style: BorderStyle) => void;
  background: BackgroundStyle;
  setBackground: (style: BackgroundStyle) => void;
}

export default function HomeDashboard({
  lastRead,
  surahs,
  recent,
  bookmarks,
  onOpenSurah,
  onOpenPanel,
  dailyGoal,
  setDailyGoal,
  goalProgress,
  theme,
  setTheme,
  borderStyle,
  setBorderStyle,
  background,
  setBackground,
}: Props) {
  const { t, locale } = useLocale();
  const prayer = useNextPrayer();
  const hour = prayer.now.getHours();
  const greetingKey: MessageKey =
    hour < 12
      ? "dash.greetingMorning"
      : hour < 17
        ? "dash.greetingAfternoon"
        : "dash.greetingEvening";
  const [picker, setPicker] = useState<"theme" | "frame" | "background" | null>(
    null
  );

  // The look picker behaves like a sheet: Escape closes it and the page behind
  // does not scroll while it is open.
  useEffect(() => {
    if (!picker) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicker(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [picker]);

  const goalPercent =
    dailyGoal > 0
      ? Math.min(100, Math.round((goalProgress / dailyGoal) * 100))
      : 0;

  const resumeSurah = lastRead?.surah ?? 1;
  const meta = surahs.find((surah) => surah.number === resumeSurah);
  const surahName = meta?.englishName ?? lastRead?.surahName ?? "Al-Faatiha";
  const ayah = lastRead?.ayah ?? 1;
  const total = meta?.numberOfAyahs ?? 0;
  const percent =
    lastRead && total > 0 ? Math.min(100, Math.round((ayah / total) * 100)) : 0;
  const goalRemaining = Math.max(0, dailyGoal - goalProgress);

  // Position in the mushaf, from the surahs before this one plus the current
  // ayah. This is where the reader is, not how much they have completed, so it
  // is presented as a position rather than a percentage read.
  const totalQuranAyahs = surahs.reduce(
    (sum, surah) => sum + surah.numberOfAyahs,
    0
  );
  const ayahsBeforeSurah = surahs.reduce(
    (sum, surah) =>
      surah.number < resumeSurah ? sum + surah.numberOfAyahs : sum,
    0
  );
  const quranPercent =
    lastRead && totalQuranAyahs > 0
      ? Math.min(
          100,
          ((ayahsBeforeSurah + Math.min(ayah, total || ayah)) /
            totalQuranAyahs) *
            100
        )
      : 0;
  const quranPercentText = formatDigits(
    quranPercent.toFixed(1).replace(/\.0$/, ""),
    locale
  );
  const palette = THEMES.find((item) => item.id === theme) ?? THEMES[0];

  // The hero resumes this exact position, so listing the same surah and ayah
  // again in the strip only repeats it. The chip stays when it is the only
  // history there is, since an empty strip would claim nothing was opened.
  const distinctRecent =
    lastRead && recent.length > 1
      ? recent.filter(
          (item) => item.surah !== lastRead.surah || item.ayah !== lastRead.ayah
        )
      : recent;
  const recentItems = distinctRecent.length > 0 ? distinctRecent : recent;

  // The chips sit in a right-to-left row, so the chip read first is the first
  // child in Arabic and the last in English. The place leads in both, matching
  // the reader masthead instead of leading English with the verse count.
  const surahChips = meta
    ? [
        {
          id: "place",
          text:
            meta.revelationType?.toLowerCase() === "medinan"
              ? t("place.medina")
              : t("place.mecca"),
        },
        {
          id: "ayahs",
          text: t("reader.ayahCount", {
            count: formatDigits(meta.numberOfAyahs, locale),
          }),
        },
      ]
    : [];
  const heroChips = locale === "en" ? [...surahChips].reverse() : surahChips;

  const gregorian = formatDigits(
    new Intl.DateTimeFormat(
      locale === "ar" ? "ar" : locale === "ur" ? "ur-PK-u-nu-arabext" : "en-GB",
      {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }
    ).format(prayer.now),
    locale
  );

  let hijri = "";
  try {
    hijri = formatDigits(
      new Intl.DateTimeFormat(
        locale === "ar"
          ? "ar-SA-u-ca-islamic-umalqura"
          : locale === "ur"
            ? "ur-PK-u-ca-islamic-umalqura-nu-arabext"
            : "en-GB-u-ca-islamic-umalqura",
        { day: "numeric", month: "long", year: "numeric" }
      ).format(prayer.now),
      locale
    );
  } catch {
    hijri = "";
  }

  const rtf = new Intl.RelativeTimeFormat(
    locale === "ar" ? "ar" : locale === "ur" ? "ur" : "en",
    { numeric: "auto" }
  );
  const minutesSinceRead = lastRead
    ? Math.max(
        0,
        Math.floor((prayer.now.getTime() - lastRead.updatedAt) / 60000)
      )
    : 0;
  const lastReadLabel = !lastRead
    ? ""
    : minutesSinceRead < 1
      ? t("dash.openedJustNow")
      : t("dash.lastReadAgo", {
          time:
            minutesSinceRead < 60
              ? rtf.format(-minutesSinceRead, "minute")
              : minutesSinceRead < 1440
                ? rtf.format(-Math.round(minutesSinceRead / 60), "hour")
                : rtf.format(-Math.round(minutesSinceRead / 1440), "day"),
        });

  const next = prayer.next;
  const prayerSpan =
    next && prayer.day && prayer.day.prayers.length > 0
      ? prayerIntervalPercent(
          prayer.now,
          next,
          prayer.day.prayers,
          prayer.day.timezone || undefined
        )
      : null;
  const prayersLeft =
    next && prayer.day
      ? next.tomorrow
        ? 0
        : prayer.day.prayers.filter((entry) => entry.time > next.prayer.time)
            .length
      : null;

  return (
    <section className="dashboard" id="start-reading">
      <div className="section-head dashboard-head">
        <div className="dashboard-heading">
          <p className="dash-eyebrow">{t("dash.salam")}</p>
          <h2>{t(greetingKey)}</h2>
          <p
            className="dash-dateline"
            dir={locale === "en" ? "ltr" : "rtl"}
            title={t("dash.hijriNote")}
          >
            <span>{gregorian}</span>
            {hijri && (
              <>
                <span className="dash-dot" aria-hidden="true">
                  ·
                </span>
                <span className="dash-hijri">{hijri}</span>
              </>
            )}
          </p>
        </div>
        {lastRead && totalQuranAyahs > 0 && (
          <div className="dash-journey">
            <span className="dash-journey-label" dir="auto">
              {t("dash.quranProgress", { percent: quranPercentText })}
            </span>
            <span className="dash-journey-track" aria-hidden="true">
              <span style={{ width: `${quranPercent}%` }} />
            </span>
          </div>
        )}
      </div>

      <div className="dash-group dash-group-today">
        <h3 className="dash-group-title">{t("dash.groupToday")}</h3>
        <div className="dash-grid">
          <button
            className="dash-card dash-reading"
            onClick={() =>
              onOpenSurah(resumeSurah, surahName, lastRead ? ayah : 1)
            }
          >
            <span className="dash-label dash-label-row">
              <span>{lastRead ? t("dash.continue") : t("dash.start")}</span>
              <span className="dash-hero-arrow" aria-hidden="true">
                ‹
              </span>
            </span>
            {meta && (
              <span className="dash-arabic" dir="rtl" lang="ar">
                {meta.name}
              </span>
            )}
            {/* In Arabic the calligraphic line above already carries the
                surah's name, so the chapter line stays Arabic-only instead of
                pairing it with the Latin spelling. */}
            <span className="dash-main">
              {t("reader.chapterShort")} {formatDigits(resumeSurah, locale)}
              {locale !== "en" && meta ? null : ` ${surahName}`}
            </span>
            {heroChips.length > 0 && (
              <span className="dash-surah-meta">
                {heroChips.map((chip) => (
                  <span className="dash-surah-chip" dir="auto" key={chip.id}>
                    {chip.text}
                  </span>
                ))}
              </span>
            )}
            {/* The verse line is only worth a row once there is progress to
                report; the chip above already gives the surah its length, so
                printing "7 ayahs" here just said the same thing twice. */}
            {lastRead && (
              <span className="dash-sub">
                {t("dash.verseOf", {
                  ayah: formatDigits(ayah, locale),
                  total: total ? formatDigits(total, locale) : "—",
                })}
                {total > 0 && ` · ${formatDigits(percent, locale)}%`}
              </span>
            )}
            {lastRead && (
              <span className="dash-ago">
                {formatDigits(lastReadLabel, locale)}
              </span>
            )}
            {lastRead && total > 0 && (
              <span
                className="dash-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-label={t("dash.progressAria")}
              >
                <span style={{ width: `${percent}%` }} />
              </span>
            )}
          </button>

          <button
            className="dash-card dash-prayer dash-badged"
            aria-label={
              prayer.status === "ready" && next
                ? `${t("dash.nextPrayer")}: ${prayerLabel(next.prayer.name, t)} ${next.prayer.time}`
                : undefined
            }
            onClick={() => onOpenPanel("prayer")}
          >
            <span className="dash-card-badge" aria-hidden="true">
              <img src={assetUrl("images/card-prayer.jpg")} alt="" />
            </span>
            <span className="dash-label">{t("dash.nextPrayer")}</span>

            {prayer.status === "ready" && next ? (
              <>
                <span className="dash-prayer-headline">
                  <span className="dash-main">
                    {next.tomorrow
                      ? t("dash.tomorrow", {
                          prayer: prayerLabel(next.prayer.name, t),
                        })
                      : prayerLabel(next.prayer.name, t)}
                  </span>
                  <span className="dash-sub">
                    {formatDigits(next.prayer.time, locale)}
                  </span>
                </span>
                <span className="dash-countdown">
                  <span className="dash-countdown-label">
                    {t("dash.remaining")}
                  </span>
                  <span className="dash-countdown-value">
                    {formatDigits(
                      formatCountdown(
                        next.target.getTime() - prayer.now.getTime()
                      ),
                      locale
                    )}
                  </span>
                </span>
                {prayerSpan !== null && (
                  <span className="dash-prayer-span" aria-hidden="true">
                    <span style={{ width: `${prayerSpan}%` }} />
                  </span>
                )}
                {prayersLeft !== null && (
                  <span className="dash-meta">
                    {t("dash.prayersLeft", {
                      count: formatDigits(prayersLeft, locale),
                    })}
                  </span>
                )}
                {/* The dashboard summarises the whole day, not just the next
                    prayer; this list is visual, the panel holds the details. */}
                <span className="dash-prayer-list" aria-hidden="true">
                  <span className="dash-prayer-caption">
                    {t("dash.todayPrayers")}
                  </span>
                  {prayer.day?.prayers
                    // The headline already names the next prayer, so the
                    // list below carries the rest of the day instead of
                    // repeating that row with a NEXT badge.
                    .filter(
                      (entry) =>
                        next.tomorrow || entry.name !== next.prayer.name
                    )
                    .map((entry) => {
                      const passed =
                        next.tomorrow || entry.time < next.prayer.time;
                      return (
                        <span
                          key={entry.name}
                          className={`dash-prayer-row${passed ? " passed" : ""}`}
                        >
                          <span>{prayerLabel(entry.name, t)}</span>
                          <span className="dash-prayer-time">
                            {formatDigits(entry.time, locale)}
                          </span>
                        </span>
                      );
                    })}
                </span>
              </>
            ) : prayer.status === "no-location" ? (
              <>
                <span className="dash-main">{t("dash.prayerSetup")}</span>
                <span className="dash-action">{t("dash.openPrayer")} ›</span>
              </>
            ) : prayer.status === "error" ? (
              <>
                <span className="dash-main">{t("dash.prayerError")}</span>
                <span className="dash-action">{t("dash.openPrayer")} ›</span>
              </>
            ) : (
              <span className="dash-loading">
                <span className="dash-loading-dot" aria-hidden="true" />
                {t("dash.prayerLoading")}
              </span>
            )}
          </button>

          <div className="dash-card dash-library dash-badged">
            <span className="dash-card-badge" aria-hidden="true">
              <img src={assetUrl("images/card-library.jpg")} alt="" />
            </span>
            <span className="dash-label">{t("dash.library")}</span>
            <span className="dash-stats">
              <span className="dash-stat">
                <strong>{formatDigits(surahs.length, locale)}</strong>
                <span>{t("dash.surahsLabel")}</span>
              </span>
              <span className="dash-stat">
                <strong>{formatDigits(bookmarks, locale)}</strong>
                <span>{t("dash.bookmarksLabel")}</span>
              </span>
            </span>
            <OfflineDownload />
            <button
              className="link-gold dash-link"
              onClick={() => onOpenPanel("bookmarks")}
            >
              {t("dash.viewBookmarks")}
            </button>
          </div>

          <div className="dash-card dash-today dash-badged">
            <span className="dash-card-badge" aria-hidden="true">
              <img src={assetUrl("images/card-today.jpg")} alt="" />
            </span>
            <span className="dash-label">{t("dash.goal")}</span>
            {dailyGoal > 0 ? (
              <span
                className="dash-goal-hero"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={dailyGoal}
                aria-valuenow={Math.min(goalProgress, dailyGoal)}
                aria-label={t("dash.goalRingAria")}
              >
                <GoalRing
                  percent={goalPercent}
                  done={goalProgress}
                  locale={locale}
                  large
                />
                <span className="dash-goal-hero-copy">
                  <span className="dash-main">
                    {t("dash.goalOf", {
                      done: formatDigits(goalProgress, locale),
                      goal: formatDigits(dailyGoal, locale),
                    })}
                  </span>
                  <span className="dash-sub">
                    {goalRemaining === 0
                      ? t("dash.goalMet")
                      : t("dash.goalLeft", {
                          count: formatDigits(goalRemaining, locale),
                        })}
                  </span>
                </span>
              </span>
            ) : (
              <span className="dash-main">{t("dash.goalOff")}</span>
            )}
            <div className="dash-row dash-goal-row">
              <span>{t("dash.goalTarget")}</span>
              <div
                className="dash-stepper"
                role="group"
                aria-label={t("dash.goalAria")}
              >
                <button
                  type="button"
                  onClick={() => setDailyGoal(Math.max(0, dailyGoal - 5))}
                  disabled={dailyGoal <= 0}
                  aria-label={t("dash.goalLess")}
                >
                  −
                </button>
                <strong>
                  {dailyGoal > 0
                    ? formatDigits(dailyGoal, locale)
                    : t("dash.goalOff")}
                </strong>
                <button
                  type="button"
                  onClick={() => setDailyGoal(Math.min(100, dailyGoal + 5))}
                  disabled={dailyGoal >= 100}
                  aria-label={t("dash.goalMore")}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <DailyInspiration surahs={surahs} onOpenSurah={onOpenSurah} />

      <div className="dash-group dash-group-recent">
        <h3 className="dash-group-title">{t("dash.groupRecent")}</h3>
        {recentItems.length > 0 ? (
          <div className="recent-strip">
            {recentItems.map((item) => {
              const name =
                locale !== "en"
                  ? (surahs.find((surah) => surah.number === item.surah)
                      ?.name ?? item.surahName)
                  : item.surahName;
              const minutesAgo = Math.max(
                0,
                Math.floor((prayer.now.getTime() - item.openedAt) / 60000)
              );
              const ago =
                minutesAgo < 60
                  ? rtf.format(-minutesAgo, "minute")
                  : minutesAgo < 1440
                    ? rtf.format(-Math.round(minutesAgo / 60), "hour")
                    : rtf.format(-Math.round(minutesAgo / 1440), "day");

              return (
                <button
                  key={item.surah}
                  type="button"
                  className="recent-chip"
                  aria-label={t("continue.target", {
                    surah: name,
                    ayah: item.ayah,
                  })}
                  onClick={() =>
                    onOpenSurah(item.surah, item.surahName, item.ayah)
                  }
                >
                  <span className="recent-chip-name">{name}</span>
                  <span className="recent-chip-meta">
                    <span>
                      {t("dash.ayahLabel", {
                        ayah: formatDigits(item.ayah, locale),
                      })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDigits(ago, locale)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="dash-recent-empty" dir="auto">
            {t("dash.recentEmpty")}
          </p>
        )}
      </div>

      <div className="dash-group dash-group-look">
        <h3 className="dash-group-title">{t("dash.groupLook")}</h3>
        <div className="dash-card dash-look dash-badged">
          <span className="dash-card-badge" aria-hidden="true">
            <img src={assetUrl("images/card-look.jpg")} alt="" />
          </span>
          <button
            type="button"
            className="look-row"
            onClick={() => setPicker("theme")}
            aria-haspopup="dialog"
          >
            <span
              className="look-swatch look-swatch-palette"
              style={{ background: palette.bg, borderColor: palette.accent }}
              aria-hidden="true"
            >
              <span
                className="look-palette-page"
                style={{
                  background: palette.surface,
                  borderColor: palette.accent,
                }}
              >
                <span
                  className="look-palette-line"
                  style={{ background: palette.accent }}
                />
              </span>
            </span>
            <span className="look-copy">
              <span className="look-label">{t("theme.title")}</span>
              <span className="look-value">{t(`theme.name.${theme}`)}</span>
            </span>
            <span className="look-chevron" aria-hidden="true">
              ‹
            </span>
          </button>

          <button
            type="button"
            className="look-row"
            onClick={() => setPicker("frame")}
            aria-haspopup="dialog"
          >
            <span
              className={`look-swatch look-swatch-frame frame-${borderStyle}`}
              aria-hidden="true"
            />
            <span className="look-copy">
              <span className="look-label">{t("border.title")}</span>
              <span className="look-value">{t(`border.${borderStyle}`)}</span>
            </span>
            <span className="look-chevron" aria-hidden="true">
              ‹
            </span>
          </button>

          <button
            type="button"
            className="look-row"
            onClick={() => setPicker("background")}
            aria-haspopup="dialog"
          >
            <span
              className={`look-swatch look-swatch-bg bg-${background}`}
              aria-hidden="true"
            />
            <span className="look-copy">
              <span className="look-label">{t("background.title")}</span>
              <span className="look-value">
                {t(`background.${background}`)}
              </span>
            </span>
            <span className="look-chevron" aria-hidden="true">
              ‹
            </span>
          </button>
        </div>
      </div>

      {picker !== null && (
        <div
          className="look-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPicker(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setPicker(null);
          }}
          role="presentation"
        >
          <div
            className="look-sheet"
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-label={
              picker === "theme"
                ? t("theme.title")
                : picker === "frame"
                  ? t("border.title")
                  : t("background.title")
            }
          >
            <div className="look-sheet-head">
              <h3>
                <img
                  className="look-sheet-icon"
                  src={assetUrl("images/card-look.jpg")}
                  alt=""
                  aria-hidden="true"
                />
                {picker === "theme"
                  ? t("theme.title")
                  : picker === "frame"
                    ? t("border.title")
                    : t("background.title")}
              </h3>
              <button
                type="button"
                className="look-sheet-done"
                onClick={() => setPicker(null)}
              >
                {t("dash.done")}
              </button>
            </div>

            {picker === "theme" && (
              <>
                <div
                  className="look-mode"
                  role="group"
                  aria-label={t("theme.mode")}
                >
                  <button
                    type="button"
                    className={!isDarkTheme(theme) ? "active" : ""}
                    onClick={() => setTheme("sand")}
                    aria-pressed={!isDarkTheme(theme)}
                  >
                    <span aria-hidden="true">☀</span> {t("theme.lightMode")}
                  </button>
                  <button
                    type="button"
                    className={isDarkTheme(theme) ? "active" : ""}
                    onClick={() => setTheme("dark")}
                    aria-pressed={isDarkTheme(theme)}
                  >
                    <span aria-hidden="true">☾</span> {t("theme.darkMode")}
                  </button>
                </div>
                <div className="look-options look-options-grid">
                  {THEMES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`look-option${
                        item.id === theme ? " active" : ""
                      }`}
                      onClick={() => setTheme(item.id)}
                      aria-pressed={item.id === theme}
                    >
                      <span
                        className="look-theme-chip"
                        style={{
                          background: item.bg,
                          borderColor: item.accent,
                        }}
                        aria-hidden="true"
                      >
                        <span style={{ background: item.surface }} />
                        <span style={{ background: item.accent }} />
                      </span>
                      <span className="look-option-name">
                        {t(`theme.name.${item.id}`)}
                      </span>
                      {item.id === theme && (
                        <span className="look-check" aria-hidden="true">
                          ✓
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}

            {picker === "frame" && (
              <div className="look-options look-options-grid">
                {BORDER_STYLES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`look-option${
                      id === borderStyle ? " active" : ""
                    }`}
                    onClick={() => setBorderStyle(id)}
                    aria-pressed={id === borderStyle}
                  >
                    <span
                      className={`frame-sample frame-${id}`}
                      aria-hidden="true"
                    >
                      <span className="frame-sample-line" />
                      <span className="frame-sample-dot" />
                    </span>
                    <span className="look-option-name">
                      {t(`border.${id}`)}
                    </span>
                    {id === borderStyle && (
                      <span className="look-check" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {picker === "background" && (
              <div className="look-options look-options-grid">
                {BACKGROUND_STYLES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`look-option${
                      id === background ? " active" : ""
                    }`}
                    onClick={() => setBackground(id)}
                    aria-pressed={id === background}
                  >
                    <span className={`bg-sample bg-${id}`} aria-hidden="true" />
                    <span className="look-option-name">
                      {t(`background.${id}`)}
                    </span>
                    {id === background && (
                      <span className="look-check" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="dash-group dash-group-tools">
        <h3 className="dash-group-title">{t("dash.groupTools")}</h3>
        <div className="dash-grid">
          <button
            className="dash-card dash-qibla"
            onClick={() => onOpenPanel("more")}
            aria-label={t("dash.qiblaAria")}
          >
            <span className="dash-label dash-label-icon">
              <span className="dash-icon" aria-hidden="true">
                <img src={assetUrl("images/tool-qibla.jpg")} alt="" />
              </span>
              {t("dash.qibla")}
            </span>
            <span className="dash-main" lang="en">
              {t("dash.qiblaHint")}
            </span>
            <span className="dash-chevron" aria-hidden="true">
              ‹
            </span>
          </button>

          <button
            className="dash-card dash-tasbih"
            onClick={() => onOpenPanel("more")}
            aria-label={t("dash.tasbihAria")}
          >
            <span className="dash-label dash-label-icon">
              <span className="dash-icon" aria-hidden="true">
                <img src={assetUrl("images/tool-tasbih.jpg")} alt="" />
              </span>
              {t("dash.tasbih")}
            </span>
            <span className="dash-main" lang="en">
              {t("dash.tasbihHint")}
            </span>
            <span className="dash-chevron" aria-hidden="true">
              ‹
            </span>
          </button>

          <button
            className="dash-card dash-names"
            onClick={() => onOpenPanel("more")}
            aria-label={t("dash.namesAria")}
          >
            <span className="dash-label dash-label-icon">
              <span className="dash-icon" aria-hidden="true">
                <img src={assetUrl("images/tool-names.jpg")} alt="" />
              </span>
              {t("dash.names")}
            </span>
            <span className="dash-main" lang="en">
              {t("dash.namesHint")}
            </span>
            <span className="dash-chevron" aria-hidden="true">
              ‹
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
