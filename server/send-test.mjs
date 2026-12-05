// Sends a test notification to every stored subscription (or one endpoint),
// so the push path can be checked without waiting for a prayer time.
//
//   npm run test-push --prefix server
//   npm run test-push --prefix server -- https://fcm.googleapis.com/fcm/send/...
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import webpush from "web-push";

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = join(here, "data", "subscriptions.json");
const vapidPath = join(here, "data", "vapid.json");

if (!existsSync(dbPath) || !existsSync(vapidPath)) {
  console.error("No subscriptions or VAPID keys yet. Start the server and enable push in the app first.");
  process.exit(1);
}

const db = JSON.parse(readFileSync(dbPath, "utf8"));
const vapid = JSON.parse(readFileSync(vapidPath, "utf8"));
const only = process.argv[2];

const targets = (db.subscriptions ?? []).filter(
  (record) => !only || record.endpoint === only
);

if (!targets.length) {
  console.error("No matching subscriptions in data/subscriptions.json.");
  process.exit(1);
}

webpush.setVapidDetails("mailto:quran-app@localhost", vapid.publicKey, vapid.privateKey);

const payload = JSON.stringify({
  title: "Test — prayer push",
  body: "If you can see this, push alerts work with the app closed.",
  tag: `test-${Date.now()}`,
});

for (const record of targets) {
  try {
    const response = await webpush.sendNotification(
      { endpoint: record.endpoint, keys: record.keys },
      payload
    );
    console.log(`sent -> ${record.endpoint.slice(0, 48)}… (status ${response.statusCode})`);
  } catch (error) {
    console.error(
      `failed -> ${record.endpoint.slice(0, 48)}… (status ${error?.statusCode ?? "?"}):`,
      error?.body ?? error?.message
    );
    if (error?.statusCode === 404 || error?.statusCode === 410) {
      console.error("  subscription is gone; the server will drop it on its next tick.");
    }
  }
}
