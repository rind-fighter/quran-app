import type { PrayerLocation } from "./usePrayerAlerts";

const API = "/api";

export interface SubscribeResult {
  timezone: string | null;
  next: string | null;
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** VAPID keys are base64url; PushManager wants raw bytes */
function decodeKey(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

/** Push calls can hang (no push service, blocked network); fail with a reason */
function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(message)), ms)
    ),
  ]);
}

async function readyRegistration(): Promise<ServiceWorkerRegistration> {
  // Registering again is a no-op if the worker is already installed
  await navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .catch(() => undefined);

  return withTimeout(
    navigator.serviceWorker.ready,
    10_000,
    "The service worker did not become ready."
  );
}

export const PUSH_CHANGED_EVENT = "quran-push-changed";

function announcePushChange() {
  try {
    window.dispatchEvent(new Event(PUSH_CHANGED_EVENT));
  } catch {
    // Ignore environments without a real window.
  }
}

/** True when this browser already holds a push subscription for the app. */
export async function hasPushSubscription(): Promise<boolean> {
  return (await getPushSubscription()) !== null;
}

export async function getPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;

  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;

  try {
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToPush(
  location: PrayerLocation,
  locale: "en" | "ar" | "ur" = "en"
): Promise<SubscribeResult> {
  if (!pushSupported()) {
    throw new Error("This browser does not support push notifications.");
  }

  if (Notification.permission === "denied") {
    throw new Error(
      "Notifications are blocked for this site in your browser settings."
    );
  }

  if (Notification.permission !== "granted") {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      throw new Error("Notification permission was not granted.");
    }
  }

  const keyResponse = await fetch(`${API}/vapid-public-key`).catch(() => null);
  if (!keyResponse?.ok) {
    throw new Error(
      "The push server is not running. Start it with `npm run server`."
    );
  }
  const { publicKey } = (await keyResponse.json()) as { publicKey: string };

  const registration = await readyRegistration();
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await withTimeout(
      registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(publicKey),
      }),
      20_000,
      "The browser's push service did not respond. Push needs Chrome or Edge with Google services reachable."
    );
  }

  let saveResponse: Response;
  try {
    saveResponse = await withTimeout(
      fetch(`${API}/subscriptions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          location,
          locale,
        }),
      }),
      20_000,
      "The push server did not respond. Is `npm run server` running?"
    );
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        "The push server is not reachable. Start it with `npm run server`."
      );
    }
    throw error;
  }

  if (!saveResponse.ok) {
    const detail = (
      (await saveResponse.json().catch(() => null)) as {
        error?: string;
      } | null
    )?.error;
    throw new Error(
      detail ?? "The push server did not accept the subscription."
    );
  }

  announcePushChange();
  return (await saveResponse.json()) as SubscribeResult;
}

export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await getPushSubscription();
  if (!subscription) return;

  await fetch(`${API}/subscriptions`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => undefined);

  await subscription.unsubscribe().catch(() => undefined);
  announcePushChange();
}

export interface StoredSubscription {
  id: string;
  label: string | null;
  timezone: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export async function listSubscriptions(): Promise<StoredSubscription[]> {
  const response = await fetch(`${API}/subscriptions`).catch(() => null);
  if (!response?.ok) {
    throw new Error(
      "Could not reach the push server. Is `npm run server` running?"
    );
  }
  const body = (await response.json()) as {
    subscriptions?: StoredSubscription[];
  };
  return body.subscriptions ?? [];
}

/**
 * Same digest the push server displays: the first 12 hex characters of the
 * endpoint's SHA-256. Lets the client recognise its own row without ever
 * receiving endpoints from the server.
 */
async function matchesLocalSubscription(id: string): Promise<boolean> {
  const subscription = await getPushSubscription().catch(() => null);
  if (!subscription) return false;

  try {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(subscription.endpoint)
    );
    const hex = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    return hex.slice(0, 12) === id;
  } catch {
    return false;
  }
}

export async function removeSubscription(id: string): Promise<void> {
  // Removing this device's own row must also drop the local subscription;
  // otherwise in-app alerts stay suppressed for a push that no longer exists.
  if (await matchesLocalSubscription(id)) {
    await unsubscribeFromPush();
    return;
  }

  const response = await fetch(`${API}/subscriptions`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  }).catch(() => null);

  if (!response?.ok) {
    throw new Error("Could not remove that subscription.");
  }

  announcePushChange();
}
