import type { RefObject } from "react";
import { formatDigits } from "./formatDigits";
import { useLocale, type MessageKey } from "./i18n";
import type { RepeatMode } from "./playback";
import type { PlaybackAyah } from "./playbackQueue";

interface Props {
  barRef: RefObject<HTMLDivElement | null>;
  audioRef: RefObject<HTMLAudioElement | null>;
  ayah: PlaybackAyah;
  surahName: string | null;
  index: number | null;
  queueLength: number;
  isPlaying: boolean;
  repeat: RepeatMode;
  rate: number;
  sleepMinutes: number;
  error: MessageKey | null;
  onPlayStateChange: (playing: boolean) => void;
  onAudioError: () => void;
  onEnded: () => void;
  onSkip: (delta: number) => void;
  onRepeatChange: (mode: RepeatMode) => void;
  onRateChange: (rate: number) => void;
  onSleepChange: (minutes: number) => void;
  onStop: () => void;
}

/** Fixed transport bar for the recitation queue. */
export default function PlayerBar({
  barRef,
  audioRef,
  ayah,
  surahName,
  index,
  queueLength,
  isPlaying,
  repeat,
  rate,
  sleepMinutes,
  error,
  onPlayStateChange,
  onAudioError,
  onEnded,
  onSkip,
  onRepeatChange,
  onRateChange,
  onSleepChange,
  onStop,
}: Props) {
  const { t, locale } = useLocale();

  return (
    <div className="player-bar" ref={barRef}>
      <span className="player-label">
        <span aria-hidden="true">{isPlaying ? "▶" : "❚❚"}</span>{" "}
        {surahName ?? t("reader.surahLabel")} ·{" "}
        {ayah.basmala ? (
          t("player.basmala")
        ) : (
          <>
            {t("player.ayah")} {formatDigits(ayah.numberInSurah, locale)}
          </>
        )}
        {!ayah.basmala && ayah.juz !== undefined && ayah.page !== undefined && (
          <span className="player-progress">
            {" · "}
            {t("ayah.juzPage", {
              juz: formatDigits(ayah.juz, locale),
              page: formatDigits(ayah.page, locale),
            })}
          </span>
        )}
        {index !== null && queueLength > 1 && (
          <span className="player-progress">
            {" "}
            ({formatDigits(index + 1, locale)}/
            {formatDigits(queueLength, locale)})
          </span>
        )}
      </span>

      <div className="player-skip">
        <button
          onClick={() => onSkip(-1)}
          aria-label={t("player.prev")}
          title={t("player.prev")}
          disabled={index === null || index === 0}
        >
          ⏮
        </button>
        <button
          onClick={() => onSkip(1)}
          aria-label={t("player.next")}
          title={t("player.next")}
          disabled={index === null || index >= queueLength - 1}
        >
          ⏭
        </button>
      </div>

      {error && (
        <span className="player-error" role="alert">
          {t(error)}
        </span>
      )}

      <audio
        ref={audioRef}
        controls
        autoPlay
        onPlay={() => onPlayStateChange(true)}
        onPause={() => onPlayStateChange(false)}
        onError={onAudioError}
        onEnded={onEnded}
      />

      <label className="repeat-select">
        <span>{t("player.repeat")}</span>
        <select
          value={repeat}
          onChange={(e) => onRepeatChange(e.target.value as RepeatMode)}
          aria-label={t("player.repeatAria")}
        >
          <option value="off">{t("repeat.off")}</option>
          <option value="one">{t("repeat.one")}</option>
          <option value="all">{t("repeat.all")}</option>
        </select>
      </label>

      <label className="repeat-select">
        <span>{t("player.speed")}</span>
        <select
          value={rate}
          onChange={(e) => onRateChange(Number(e.target.value))}
          aria-label={t("player.speedAria")}
        >
          {[0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4].map((value) => (
            <option key={value} value={value}>
              {value}×
            </option>
          ))}
        </select>
      </label>

      <label className="repeat-select">
        <span>{t("player.sleep")}</span>
        <select
          value={sleepMinutes}
          onChange={(e) => onSleepChange(Number(e.target.value))}
          aria-label={t("player.sleepAria")}
        >
          <option value={0}>{t("player.sleepOff")}</option>
          {[15, 30, 60].map((minutes) => (
            <option key={minutes} value={minutes}>
              {t("player.sleepMinutes", { count: minutes })}
            </option>
          ))}
        </select>
      </label>

      <button className="player-close" onClick={onStop}>
        {t("player.stop")}
      </button>
    </div>
  );
}
