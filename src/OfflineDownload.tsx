import { useEffect, useSyncExternalStore } from "react";
import { formatDigits } from "./formatDigits";
import { useLocale } from "./i18n";
import {
  disableOfflineAuto,
  enableOfflineAuto,
  ensureOfflineQuran,
  getOfflineQuranState,
  refreshOfflineQuran,
  subscribeOfflineQuran,
  TOTAL_SURAHS,
  isOfflineAutoEnabled,
} from "./offlineQuran";

/**
 * Dashboard status for the full-Quran offline download. Nothing downloads
 * until the reader accepts it here; afterwards it keeps itself up to date and
 * can be paused again.
 */
export default function OfflineDownload() {
  const { t, locale } = useLocale();
  const state = useSyncExternalStore(
    subscribeOfflineQuran,
    getOfflineQuranState,
    getOfflineQuranState
  );

  useEffect(() => {
    void refreshOfflineQuran();
  }, []);

  const allSaved = state.saved >= TOTAL_SURAHS;
  const running = state.status === "running";
  const percent = Math.round((state.saved / TOTAL_SURAHS) * 100);

  return (
    <div className="offline-block">
      <div className="dash-row offline-row">
        <span>{t("dash.offlineLabel")}</span>
        <strong className="dash-offline">
          {allSaved && state.status !== "error" ? (
            t("offline.allSaved")
          ) : state.saved === 0 ? (
            t("dash.offlineNone")
          ) : (
            // A fraction of two numerals has no strong character, so in
            // the RTL page it would be reversed to "114 / 24".
            <bdi dir="ltr">
              {formatDigits(state.saved, locale)} /{" "}
              {formatDigits(TOTAL_SURAHS, locale)}
            </bdi>
          )}
        </strong>
      </div>

      {(running || state.saved > 0) && (
        <span
          className="offline-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={TOTAL_SURAHS}
          aria-valuenow={state.saved}
          aria-label={t("offline.progressAria")}
        >
          <span style={{ width: `${percent}%` }} />
        </span>
      )}

      {running ? (
        <span className="offline-status" aria-live="polite">
          {t("offline.downloading", {
            done: formatDigits(state.done, locale),
            total: formatDigits(state.total, locale),
          })}
        </span>
      ) : allSaved && state.status !== "error" ? (
        <span className="offline-status">{t("offline.note")}</span>
      ) : state.status === "deferred" ? (
        <span className="offline-status">{t("offline.waiting")}</span>
      ) : (
        <span className="offline-status">
          {state.status === "error"
            ? t("offline.error")
            : t("offline.autoNote")}
        </span>
      )}

      {!running && (!allSaved || state.status === "error") && (
        <button
          type="button"
          className="link-gold dash-link"
          onClick={() =>
            isOfflineAutoEnabled()
              ? void ensureOfflineQuran({ force: true })
              : enableOfflineAuto()
          }
        >
          {state.status === "error"
            ? t("offline.retry")
            : state.saved > 0
              ? t("offline.resume")
              : t("offline.downloadAll")}
        </button>
      )}

      {isOfflineAutoEnabled() && !running && (
        <button
          type="button"
          className="link-gold dash-link"
          onClick={() => disableOfflineAuto()}
        >
          {t("offline.disableAuto")}
        </button>
      )}
    </div>
  );
}
