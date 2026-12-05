import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate } from "./i18n";
import PlayerBar from "./PlayerBar";

afterEach(cleanup);

function renderBar(overrides: Partial<Parameters<typeof PlayerBar>[0]> = {}) {
  const props = {
    barRef: createRef<HTMLDivElement>(),
    audioRef: createRef<HTMLAudioElement>(),
    ayah: {
      numberInSurah: 255,
      globalNumber: 262,
      arabic: "",
      translation: "",
    },
    surahName: "Al-Baqara",
    index: 0,
    queueLength: 3,
    isPlaying: true,
    repeat: "off" as const,
    rate: 1,
    sleepMinutes: 0,
    error: null,
    onPlayStateChange: vi.fn(),
    onAudioError: vi.fn(),
    onEnded: vi.fn(),
    onSkip: vi.fn(),
    onRepeatChange: vi.fn(),
    onRateChange: vi.fn(),
    onSleepChange: vi.fn(),
    onStop: vi.fn(),
    ...overrides,
  };
  render(<PlayerBar {...props} />);
  return props;
}

describe("PlayerBar", () => {
  it("shows the current ayah and disables skip at the queue start", () => {
    renderBar();
    expect(screen.getByText(/Al-Baqara/)).toBeTruthy();
    expect(screen.getByText(/255/)).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: translate("en", "player.prev"),
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: translate("en", "player.next"),
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });

  it("forwards transport and setting changes", () => {
    const props = renderBar();
    fireEvent.click(
      screen.getByRole("button", { name: translate("en", "player.next") })
    );
    expect(props.onSkip).toHaveBeenCalledWith(1);

    fireEvent.change(
      screen.getByRole("combobox", {
        name: translate("en", "player.repeatAria"),
      }),
      { target: { value: "one" } }
    );
    expect(props.onRepeatChange).toHaveBeenCalledWith("one");

    fireEvent.change(
      screen.getByRole("combobox", {
        name: translate("en", "player.speedAria"),
      }),
      { target: { value: "2" } }
    );
    expect(props.onRateChange).toHaveBeenCalledWith(2);

    fireEvent.click(
      screen.getByRole("button", { name: translate("en", "player.stop") })
    );
    expect(props.onStop).toHaveBeenCalled();
  });

  it("announces audio errors", () => {
    renderBar({ error: "player.error" });
    expect(screen.getByRole("alert").textContent).toContain(
      translate("en", "player.error")
    );
  });
});
