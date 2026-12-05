import type { ComponentProps } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomeDashboard from "./HomeDashboard";
import { setLocale, translate, type MessageKey } from "./i18n";
import type { NextPrayer, PrayerDay } from "./prayerApi";
import type { SurahMeta } from "./quranApi";
import { BACKGROUND_STYLES, BORDER_STYLES, THEMES } from "./useSettings";

// The dashboard's prayer card must not reach for a location or the network in
// a unit test; each test can still supply ready times through this state.
const prayerState = vi.hoisted(() => ({
  current: {
    status: "no-location",
    day: null,
    next: null,
    now: new Date(2026, 11, 1, 9, 0, 0),
  } as {
    status: "no-location" | "loading" | "ready" | "error";
    day: PrayerDay | null;
    next: NextPrayer | null;
    now: Date;
  },
}));

vi.mock("./useNextPrayer", () => ({
  useNextPrayer: () => prayerState.current,
}));

// The daily verse is fetched by its own card; these tests cover the dashboard
// around it, so keep the card out of the render without a network request.
vi.mock("./useDailyAyah", () => ({
  useDailyAyah: () => ({
    status: "error",
    reference: { surah: 2, ayah: 255 },
  }),
}));

const t = (key: MessageKey, vars?: Record<string, string | number>) =>
  translate("en", key, vars);

function renderDashboard(
  overrides: Partial<ComponentProps<typeof HomeDashboard>> = {}
) {
  const props: ComponentProps<typeof HomeDashboard> = {
    lastRead: null,
    surahs: [],
    recent: [],
    bookmarks: 0,
    onOpenSurah: vi.fn(),
    onOpenPanel: vi.fn(),
    dailyGoal: 0,
    setDailyGoal: vi.fn(),
    goalProgress: 0,
    theme: "sand",
    setTheme: vi.fn(),
    borderStyle: "classic",
    setBorderStyle: vi.fn(),
    background: "plain",
    setBackground: vi.fn(),
    ...overrides,
  };

  return { ...render(<HomeDashboard {...props} />), props };
}

/** The tile that opens a picker sheet. */
function lookRow(label: string): HTMLButtonElement {
  const row = [
    ...document.querySelectorAll<HTMLButtonElement>(".look-row"),
  ].find((button) => button.textContent?.includes(label));
  if (!row) throw new Error(`No look row labelled "${label}"`);
  return row;
}

function option(dialog: HTMLElement, label: string): HTMLButtonElement {
  const button = [
    ...dialog.querySelectorAll<HTMLButtonElement>(".look-option"),
  ].find((item) => item.textContent?.includes(label));
  if (!button) throw new Error(`No option labelled "${label}"`);
  return button;
}

beforeEach(() => {
  localStorage.clear();
  prayerState.current = {
    status: "no-location",
    day: null,
    next: null,
    now: new Date(2026, 11, 1, 9, 0, 0),
  };
});

afterEach(() => {
  cleanup();
  setLocale("en");
  localStorage.clear();
  vi.clearAllMocks();
});

describe("drillable look picker", () => {
  it("shows three summary rows and no options until one is opened", () => {
    renderDashboard();

    const rows = document.querySelectorAll(".look-row");
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.getAttribute("aria-haspopup")).toBe("dialog");
    }

    // Progressive disclosure: the sheets stay out of the page until asked for.
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelectorAll(".look-option")).toHaveLength(0);
  });

  it("summarises the current theme, frame and background on the rows", () => {
    renderDashboard({
      theme: "forest",
      borderStyle: "royal",
      background: "mesh",
    });

    expect(lookRow(t("theme.title")).textContent).toContain(
      t("theme.name.forest")
    );
    expect(lookRow(t("border.title")).textContent).toContain(t("border.royal"));
    expect(lookRow(t("background.title")).textContent).toContain(
      t("background.mesh")
    );
  });

  it("opens the theme sheet with every palette and saves the pick", () => {
    const { props } = renderDashboard({ theme: "sand" });

    fireEvent.click(lookRow(t("theme.title")));
    const dialog = screen.getByRole("dialog", { name: t("theme.title") });

    for (const theme of THEMES) {
      expect(
        within(dialog).getByText(t(`theme.name.${theme.id}`))
      ).toBeTruthy();
    }

    const active = option(dialog, t("theme.name.sand"));
    expect(active.getAttribute("aria-pressed")).toBe("true");
    expect(active.textContent).toContain("✓");

    const ocean = option(dialog, t("theme.name.ocean"));
    expect(ocean.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(ocean);
    expect(props.setTheme).toHaveBeenCalledWith("ocean");

    fireEvent.click(within(dialog).getByText(t("dash.done")));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers the light and dark modes inside the theme sheet", () => {
    const { props } = renderDashboard({ theme: "dark" });

    fireEvent.click(lookRow(t("theme.title")));
    const dialog = screen.getByRole("dialog", { name: t("theme.title") });

    const light = within(dialog).getByRole("button", {
      name: t("theme.lightMode"),
    });
    const dark = within(dialog).getByRole("button", {
      name: t("theme.darkMode"),
    });
    expect(dark.getAttribute("aria-pressed")).toBe("true");
    expect(light.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(light);
    expect(props.setTheme).toHaveBeenCalledWith("sand");

    fireEvent.click(dark);
    expect(props.setTheme).toHaveBeenCalledWith("dark");
  });

  it("opens the frame sheet and applies the chosen frame", () => {
    const { props } = renderDashboard({ borderStyle: "classic" });

    fireEvent.click(lookRow(t("border.title")));
    const dialog = screen.getByRole("dialog", { name: t("border.title") });

    const options = dialog.querySelectorAll(".look-option");
    expect(options).toHaveLength(BORDER_STYLES.length);
    for (const id of BORDER_STYLES) {
      expect(option(dialog, t(`border.${id}`))).toBeTruthy();
    }
    expect(
      option(dialog, t("border.classic")).getAttribute("aria-pressed")
    ).toBe("true");

    fireEvent.click(option(dialog, t("border.royal")));
    expect(props.setBorderStyle).toHaveBeenCalledWith("royal");
  });

  it("opens the background sheet and applies the chosen backdrop", () => {
    const { props } = renderDashboard({ background: "plain" });

    fireEvent.click(lookRow(t("background.title")));
    const dialog = screen.getByRole("dialog", { name: t("background.title") });

    expect(dialog.querySelectorAll(".look-option")).toHaveLength(
      BACKGROUND_STYLES.length
    );
    expect(
      option(dialog, t("background.plain")).getAttribute("aria-pressed")
    ).toBe("true");

    fireEvent.click(option(dialog, t("background.aurora")));
    expect(props.setBackground).toHaveBeenCalledWith("aurora");
  });

  it("swaps the open sheet instead of stacking two", () => {
    renderDashboard();

    fireEvent.click(lookRow(t("theme.title")));
    fireEvent.click(lookRow(t("border.title")));

    const dialogs = screen.getAllByRole("dialog");
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0].getAttribute("aria-label")).toBe(t("border.title"));
  });

  it("closes on Escape, on the backdrop and by the Done button", () => {
    const previousOverflow = document.body.style.overflow;
    const { container } = renderDashboard();

    fireEvent.click(lookRow(t("background.title")));
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe(previousOverflow);

    fireEvent.click(lookRow(t("background.title")));
    fireEvent.click(container.querySelector(".look-overlay")!);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(lookRow(t("background.title")));
    const dialog = screen.getByRole("dialog", { name: t("background.title") });
    fireEvent.click(within(dialog).getByText(t("dash.done")));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

const surah: SurahMeta = {
  number: 1,
  name: "الفاتحة",
  englishName: "Al-Faatiha",
  englishNameTranslation: "The Opening",
  numberOfAyahs: 7,
  revelationType: "Meccan",
};

const day: PrayerDay = {
  dateLabel: "Tuesday, 1 December 2026",
  hijriLabel: "Jumada al-Awwal 21, 1448",
  hijriLabelAr: "جمادى الأولى ٢١، ١٤٤٨",
  timezone: "Europe/London",
  latitude: null,
  longitude: null,
  prayers: [
    { name: "Fajr", time: "05:12", minutes: 312 },
    { name: "Dhuhr", time: "12:30", minutes: 750 },
    { name: "Asr", time: "15:10", minutes: 910 },
    { name: "Maghrib", time: "17:20", minutes: 1040 },
    { name: "Isha", time: "18:40", minutes: 1120 },
  ],
};

describe("day overview", () => {
  it("greets the reader above the day cards", () => {
    renderDashboard();

    expect(screen.getByText(t("dash.salam"))).toBeTruthy();
    expect(screen.getByText(t("dash.greetingMorning"))).toBeTruthy();
  });

  it("states the surah length once before reading", () => {
    const { container } = renderDashboard({
      surahs: [surah],
      lastRead: null,
    });

    expect(container.querySelector(".dash-progress")).toBeNull();
    // No fake progress, and no second copy of the length either: the chip
    // above the verse line already says how long the surah is.
    expect(container.querySelector(".dash-sub")).toBeNull();
    const chips = container.querySelector(".dash-surah-meta") as HTMLElement;
    expect(
      within(chips).getByText(t("reader.ayahCount", { count: "7" }))
    ).toBeTruthy();
  });

  it("names the chapter in Arabic in the Arabic locale", () => {
    setLocale("ar");
    const { container } = renderDashboard({ surahs: [surah] });

    const main = container.querySelector(".dash-reading .dash-main");
    expect(main?.textContent).toContain("س");
    // The calligraphic line above already gives the Arabic name, so the
    // chapter line must not fall back to the Latin spelling.
    expect(main?.textContent).not.toContain("Al-Faatiha");
    expect(container.querySelector(".dash-arabic")?.textContent).toBe(
      surah.name
    );
  });

  it("leads the surah chips with the place in both reading directions", () => {
    const chipText = (root: HTMLElement) =>
      [...root.querySelectorAll(".dash-surah-chip")].map((chip) =>
        chip.textContent?.trim()
      );

    const { container } = renderDashboard({ surahs: [surah] });
    // The chip row flows right-to-left, so English reads it from its last chip.
    expect(chipText(container)).toEqual([
      t("reader.ayahCount", { count: "7" }),
      t("place.mecca"),
    ]);

    setLocale("ar");
    cleanup();
    const arabic = renderDashboard({ surahs: [surah] });
    expect(chipText(arabic.container)).toEqual([
      translate("ar", "place.mecca"),
      translate("ar", "reader.ayahCount", { count: "٧" }),
    ]);
  });

  it("reports the reader's position through the Quran", () => {
    const baqara: SurahMeta = {
      ...surah,
      number: 2,
      englishName: "Al-Baqara",
      numberOfAyahs: 286,
    };
    const { container } = renderDashboard({
      surahs: [surah, baqara],
      lastRead: {
        surah: 2,
        surahName: "Al-Baqara",
        ayah: 143,
        updatedAt: Date.now(),
      },
    });

    // Seven ayahs before Al-Baqara plus 143 of 293 makes 51.2%.
    expect(container.querySelector(".dash-journey-label")?.textContent).toBe(
      t("dash.quranProgress", { percent: "51.2" })
    );
    const fill = container.querySelector<HTMLElement>(
      ".dash-journey-track > span"
    );
    expect(parseFloat(fill?.style.width ?? "0")).toBeCloseTo(51.19, 1);
  });

  it("omits the position stat before anything has been read", () => {
    const { container } = renderDashboard({ surahs: [surah] });
    expect(container.querySelector(".dash-journey")).toBeNull();
  });

  it("draws the daily goal ring from today's progress", () => {
    const { container } = renderDashboard({
      dailyGoal: 20,
      goalProgress: 5,
    });

    const meter = container.querySelector(".dash-today [role='progressbar']");
    expect(meter?.getAttribute("aria-valuenow")).toBe("5");
    expect(container.querySelector(".dash-goal-ring-inner")?.textContent).toBe(
      "5"
    );
    expect(
      screen.getByText(t("dash.goalOf", { done: "5", goal: "20" }))
    ).toBeTruthy();
    expect(screen.getByText(t("dash.goalLeft", { count: "15" }))).toBeTruthy();

    const ring = container.querySelector(".dash-goal-value");
    const circumference = Number(ring?.getAttribute("stroke-dasharray"));
    const offset = Number(ring?.getAttribute("stroke-dashoffset"));
    expect(circumference).toBeGreaterThan(0);
    expect(offset).toBeCloseTo(circumference * 0.75, 5);
  });

  it("fills the ring and replaces the remainder when the goal is met", () => {
    const { container } = renderDashboard({
      dailyGoal: 20,
      goalProgress: 20,
    });

    expect(screen.getByText(t("dash.goalMet"))).toBeTruthy();
    const offset = Number(
      container
        .querySelector(".dash-goal-value")
        ?.getAttribute("stroke-dashoffset")
    );
    expect(offset).toBeCloseTo(0, 5);
  });

  it("offers a single bookmarks entry point", () => {
    const { props } = renderDashboard({ bookmarks: 3 });

    const entries = screen.getAllByText(t("dash.viewBookmarks"));
    expect(entries).toHaveLength(1);
    fireEvent.click(entries[0]);
    expect(props.onOpenPanel).toHaveBeenCalledWith("bookmarks");
  });

  it("lists the remaining prayers without repeating the next one", () => {
    prayerState.current = {
      status: "ready",
      now: new Date(2026, 11, 1, 13, 0, 0),
      day,
      next: {
        prayer: day.prayers[2],
        target: new Date(2026, 11, 1, 15, 10, 0),
        tomorrow: false,
      },
    };

    const { container } = renderDashboard();
    const rows = [...container.querySelectorAll(".dash-prayer-row")];

    expect(rows).toHaveLength(4);
    expect(rows[0].classList.contains("passed")).toBe(true);
    expect(rows[1].classList.contains("passed")).toBe(true);
    expect(rows[2].classList.contains("passed")).toBe(false);
    expect(container.querySelector(".dash-prayer-next")).toBeNull();
    expect(
      container.querySelector(".dash-prayer-headline .dash-main")?.textContent
    ).toBe("Asr");
  });

  it("shows recent surahs and opens the saved ayah", () => {
    const { container, props } = renderDashboard({
      recent: [
        { surah: 36, surahName: "Yaseen", ayah: 12, openedAt: 2 },
        { surah: 18, surahName: "Al-Kahf", ayah: 10, openedAt: 1 },
      ],
    });

    const chips = [
      ...container.querySelectorAll<HTMLButtonElement>(".recent-chip"),
    ];
    expect(chips).toHaveLength(2);
    expect(chips[0].textContent).toContain("Yaseen");

    fireEvent.click(chips[0]);
    expect(props.onOpenSurah).toHaveBeenCalledWith(36, "Yaseen", 12);
  });

  it("does not list the resumed verse again as recent activity", () => {
    const { container } = renderDashboard({
      lastRead: {
        surah: 1,
        surahName: "Al-Faatiha",
        ayah: 3,
        updatedAt: 5,
      },
      recent: [
        { surah: 1, surahName: "Al-Faatiha", ayah: 3, openedAt: 5 },
        { surah: 36, surahName: "Yaseen", ayah: 12, openedAt: 4 },
      ],
    });

    const chips = [
      ...container.querySelectorAll<HTMLButtonElement>(".recent-chip"),
    ];
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toContain("Yaseen");
  });

  it("explains the empty recent strip", () => {
    const { container } = renderDashboard();
    expect(container.querySelector(".dash-recent-empty")?.textContent).toBe(
      t("dash.recentEmpty")
    );
  });
});
