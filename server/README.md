# Prayer push server

Sends Web Push messages at each prayer time so adhan alerts arrive with the app
closed — no tab, no browser window.

## Run it

```bash
npm install --prefix server    # once
npm run server                 # from the project root, listens on 127.0.0.1:8090
```

The server binds loopback only. It has no authentication, so exposing it would
let anyone who can reach it read saved places and delete devices. For a LAN or
container setup, opt in explicitly:

```bash
PUSH_HOST=0.0.0.0 npm run server
```

The app talks to `/api`, which Vite proxies to `http://localhost:8090` in both
`npm run dev` and `npm run preview`, so the browser only ever sees one origin.
That also means the app needs no CORS grant: the server sends no
`Access-Control-Allow-Origin` header unless the caller's origin is listed in
`PUSH_ALLOWED_ORIGINS`, which keeps an unrelated page in the same browser from
listing or deleting subscriptions.

```bash
PUSH_ALLOWED_ORIGINS=https://app.example npm run server
```

On first start the server writes `data/vapid.json` (VAPID key pair) and
`data/subscriptions.json`. Both are gitignored. Delete `data/vapid.json` only if
you are happy to have every client re-subscribe.

Test the delivery path without waiting for a prayer:

```bash
npm run test-push --prefix server
```

## Endpoints

| Method | Path                     | Purpose                                          |
| ------ | ------------------------ | ------------------------------------------------ |
| GET    | `/api/health`            | Liveness plus the stored subscription count      |
| GET    | `/api/vapid-public-key`  | Public key the browser subscribes with           |
| GET    | `/api/subscriptions`     | List subscriptions (id, label, timezone, dates)  |
| POST   | `/api/subscriptions`     | Store/update a subscription with its location    |
| DELETE | `/api/subscriptions`     | Remove one by `endpoint` or by listed `id`       |

The list endpoint never returns endpoints or keys — those behave as bearer
credentials. Each entry gets a short hash `id` that the app uses to remove it.

`POST /api/subscriptions` body:

```json
{
  "subscription": { "endpoint": "https://…", "keys": { "p256dh": "…", "auth": "…" } },
  "location": {
    "lat": 24.86, "lng": 67.0,
    "method": 3, "school": 0,
    "tune": "0,0,0,0,0,0,0,0,0",
    "latitudeAdjustmentMethod": 3,
    "label": "Karachi"
  }
}
```

A location is either a coordinate pair (`lat`/`lng`) or a city lookup
(`city`/`country`). AlAdhan returns no usable coordinates for a city lookup, so
the server accepts the name and queries `timingsByCity`; it never stores
invented coordinates. `method`, `school`, `tune` and `latitudeAdjustmentMethod`
are the subscriber's own calculation settings, so pushes match the times the app
shows.

The server looks up the location's timezone from AlAdhan on subscribe and stores
it, so prayer times are evaluated in the reader's own timezone rather than the
server's.

## How the scheduler works

Every 30 seconds the server reads each subscription, computes the current
minute-of-day in that subscription's timezone, and sends a push for any prayer
that started within the last 5 minutes and has not already been sent that day.
Expired endpoints (404/410 from the push service) are dropped automatically.

## Limits worth knowing

- **HTTPS is required.** Push needs a secure context. `npm run cert` gives the
  Vite servers a self-signed certificate; the browser must trust it, otherwise
  service worker and push registration are refused. See the project README.
- **Storage is a JSON file**, rewritten on change (write to a temp file, then
  rename, so a crash cannot truncate it). Fine for one household or a demo; not
  a multi-tenant service and not safe to run as a public endpoint. There is no
  authentication: a direct client (`curl`, another process on the machine) can
  still register or delete a subscription — only browser origins are restricted
  by CORS.
- **No retry queue.** If the push service rejects a send, the prayer is marked
  as sent so a broken device is not hammered every 30 seconds; a transient
  failure means that one alert is lost.
- The payload is plain JSON with title/body/tag; the service worker
  (`public/sw.js`) renders it, so notification wording lives there.
