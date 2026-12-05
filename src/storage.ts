/**
 * localStorage access that cannot break the first render.
 *
 * Sites with cookies or site data blocked throw a SecurityError on `getItem`,
 * and quota errors can throw on `setItem`. Settings and progress are optional,
 * so every failure degrades to the caller's default instead of unmounting the
 * app.
 */
export function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSetting(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is optional; the value still applies for this session.
  }
}

export function removeSetting(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage failures.
  }
}

export function readStoredJson<T>(key: string): T | null {
  const raw = readSetting(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
