export const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

/** How many minutes after a prayer time a push is still worth sending */
export const DUE_WINDOW_MINUTES = 5;

/** "04:57 (PKT)" -> 297 */
export function timeToMinutes(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? "").trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** AlAdhan timings -> { Fajr: 297, ... } */
export function parseTimings(timings) {
  const parsed = {};
  for (const name of PRAYERS) {
    const minutes = timeToMinutes(timings?.[name]);
    if (minutes !== null) parsed[name] = minutes;
  }
  return parsed;
}

/** Current wall-clock date and minute-of-day in a specific timezone */
export function localNow(timeZone, date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    parts[part.type] = part.value;
  }

  // en-CA gives 24:xx for midnight in some ICU versions
  const hour = Number(parts.hour) % 24;

  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: hour * 60 + Number(parts.minute),
  };
}

/** Which prayers started within the due window and have not been sent yet */
export function duePrayers(minutes, timings, sent = []) {
  return PRAYERS.filter((name) => {
    const at = timings[name];
    if (at === undefined) return false;
    const elapsed = minutes - at;
    return elapsed >= 0 && elapsed < DUE_WINDOW_MINUTES && !sent.includes(name);
  });
}

export function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

/** "2026-11-29" -> "29-11-2026" (AlAdhan's date format) */
export function apiDate(dateKey) {
  const [year, month, day] = dateKey.split("-");
  return `${day}-${month}-${year}`;
}
