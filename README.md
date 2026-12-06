# Quran — read, listen, pray

React + TypeScript + Vite. Reads the Quran from AlQuran Cloud, recites from the
Islamic Network CDN, shows prayer times from AlAdhan, and can alert you at each
prayer time. The video creator turns selected surahs into customizable HD
recitation videos.

## Screenshots

| Dashboard | Reader |
| --- | --- |
| ![Dashboard with the greeting, start-reading card, reading goal and prayer status](public/screenshot-home.png) | ![Reader page for Al-Baqara with the Arabic text and its translations](public/screenshot-reader.png) |

## Stack and local setup

React 19 and TypeScript on Vite, with plain CSS and theme tokens rather than a
UI framework. Tests run on Vitest with Testing Library, linting on oxlint,
formatting on Prettier. There is no backend of its own: Quran text comes from
AlQuran Cloud, recitation audio from the Islamic Network CDN, prayer times from
AlAdhan, and the only local service is the optional Web Push server in
`server/`.

Requirements: **Node 22.22 or newer** (`.nvmrc` pins the version — the test
stack's jsdom dependency needs it) and npm.

```bash
npm ci                               # install exact dependency versions
npm run cert                         # self-signed cert, needed for the service worker
npm run dev                          # then open https://localhost:5173
```

`npm run dev` without a certificate still works over http, but service-worker
features (installability, background prayer checks, push) need the HTTPS setup
described under [HTTPS](#https). All other scripts are listed under [Run](#run).

Where things live:

| Path | Contents |
| --- | --- |
| `src/` | App shell, dashboard, reader, video creator, hooks and settings |
| `src/locales/` | Interface strings for English, Arabic and Urdu |
| `src/data/` | Bundled duas and Urdu name meanings |
| `public/` | Icons, fonts, images, manifest and the service worker |
| `scripts/` | Data build and certificate scripts |
| `server/` | Optional Web Push service, with its own README |
| `.github/workflows/` | CI: lint, typecheck, tests, build on Node 22 |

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
Node 22, and syntax-checks the push server. The app, tests and push server all
require Node 22.22 or newer; `.nvmrc` pins the branch default.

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

## Deployment

Every push to `master` publishes the app to GitHub Pages at
<https://rind-fighter.github.io/quran-app/> once the CI check passes. The
deploy job rebuilds with the repository prefix (`PAGES_BASE`) because a project
site lives under `/quran-app/`; asset URLs go through `import.meta.env.BASE_URL`
so the same code works at a domain root.

Two features still need the local server, since Pages only serves static files:
recording in the video creator (it depends on the dev server's `/audio` proxy for
cross-origin audio) and Web Push (it calls the `/api` push server). Reading,
recitation playback, prayer times and the offline text download all work from the
deployed site.

## License

[MIT](LICENSE) — use it, change it and share it, keeping the copyright notice.
Quran text, translations and recitation audio stay under the terms of the
services named above; check those before redistributing them.
