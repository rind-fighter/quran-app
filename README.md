# Quran — read, listen, pray

React + TypeScript + Vite. Reads the Quran from AlQuran Cloud, recites from the
Islamic Network CDN, shows prayer times from AlAdhan, and can alert you at each
prayer time. The video creator turns selected surahs into customizable HD
recitation videos.

## Quran videos

Open **Video** in the top bar, choose one or more surahs, then set the reciter,
speed, layout, resolution, background, translation and text sizes. Reorder
surahs, limit each to an ayah range, preview the full recitation with play,
pause, seek and synchronized ayah highlighting, and add 3-second intro/outro
title cards, a watermark and fades between surahs. The reader and video use
grouped mushaf pages on a consistent A4-proportioned sheet, with the current
ayah highlighted throughout its recitation. Choose a theme, background pattern
and page frame independently; **Match current reader** starts with the reader's
theme, background pattern, frame style, font size and translation settings. Export
WebM at HD (1920×1080 landscape or 1080×1920 portrait) or 4K (3840×2160
landscape or 2160×3840 portrait), or export an MP3-only recitation using the
selected reciter, ayah ranges, order and playback speed. MP3 export does not
include video-only design, title cards or transitions. 4K recording uses
substantially more browser memory and storage. Video recording requires a
browser with MediaRecorder and media-capture support (current Chrome or Edge
recommended), an internet connection for recitation audio, and enough browser
memory for the selected verses. The local Vite server proxies recitation audio
through the same origin so the browser can include it in the recording.

## Offline Quran

The dashboard's offline status offers a one-time download of all Quran text and
translations; nothing is downloaded until you press it. After that it keeps
itself up to date in the background while online, waits for Wi-Fi on metered
connections, and retries whatever failed. Open the dashboard's offline status to
check progress or retry, or pause and resume the background download. Surah
names and the downloaded text remain available offline; recitation audio and
other live services still require a connection.

The surah reader keeps a consistent 1000px page frame across display presets;
the presets still adjust typography and reading density. The frame shrinks
responsively on smaller screens.

## Run

```bash
npm install
npm run dev          # https://localhost:5173 (or http:// without a certificate)
npm run dev:lan      # opt-in: also reachable at https://<lan-ip>:5173 for a phone
npm run server       # push service on :8090, see server/README.md
npm run build        # typecheck + production build into dist/
npm run typecheck    # TypeScript project check only
npm run lint         # oxlint (React hooks and accessibility rules included)
npm run format       # Prettier over src and the config files
npm run preview      # serve dist/ on https://localhost:4173
npm run preview:lan  # opt-in: also reachable at https://<lan-ip>:4173 for a phone
npm test             # vitest (app and push-server units)
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and the build on
Node 20. The app, tests and push server all require Node 20 or newer; `.nvmrc`
pins the branch default.

## Links

The reader uses hash routes, so a verse can be shared or bookmarked:

- `/#/s/2/255` opens Al-Baqara at ayah 255.
- `/#/prayer`, `/#/duas` and `/#/search` open those panels directly.

Opening a surah and changing reader pages update the address, and browser
back/forward and reload restore the same place.

## HTTPS

A service worker — and therefore push, installability, and background prayer
checks — needs a secure context. `localhost` counts, so the app is served at one
trusted local address only.

```bash
npm run cert         # writes .certs/dev-key.pem and .certs/dev-cert.pem
```

With those files present, both `npm run dev` and `npm run preview` serve HTTPS on
one fixed address: `https://localhost:5173` and `https://localhost:4173`. They
bind to localhost only and refuse to move to another port (`strictPort`), because
the installed PWA and its service worker are tied to that origin. The certificate
is self-signed, so a browser that does not trust it refuses the service worker.
Either:

```bash
certutil -user -addstore Root .certs/dev-cert.pem   # Windows, current user
```

or enable `chrome://flags/#allow-insecure-localhost` for a quick desktop test.

Other devices on the network cannot reach `npm run dev` or `npm run preview`:
both listen on localhost only. To test on a phone, start an opt-in variant —
`npm run dev:lan` or `npm run preview:lan` — which binds every interface so the
app is also served at `https://<lan-ip>:5173` or `https://<lan-ip>:4173`. The certificate includes the LAN addresses present when
it was generated; if the IP has changed since, regenerate it with
`npm run cert -- --force`. Install `.certs/dev-cert.pem` as a trusted CA on the
phone. The LAN address is a different origin, so it has its own service worker
and saved settings — it does not replace the fixed `https://localhost:5173`
install. Only one dev server per project can run at a time (Vite locks it), so
stop `npm run dev` before starting `npm run dev:lan`.

## Prayer alerts

The prayer panel saves whichever place produced the times: coordinates from
geolocation, or the city/country you type when location access is unavailable.
A city place is queried by name everywhere — dashboard, in-tab alerts, the
service worker and the push server — so no placeholder coordinates are invented.
Geolocation is only requested when no place has been saved yet.

Three layers, in increasing reliability:

1. **In-app banner and chime** while a tab is open (`usePrayerAlerts`).
2. **Periodic background sync** in an installed PWA — best effort, browsers run
   it on their own schedule, so a prayer can be late or missed (`public/sw.js`).
3. **Web Push from the local server** in `server/` — fires at the prayer time
   with everything closed. Requires `npm run server` and the HTTPS setup above.

While a device holds a push subscription, the in-app banner, chime and periodic
check are paused on that device so a prayer never announces itself twice; turning
push off resumes them. The prayer panel lists every registered device and can
remove one.
