import { existsSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// A service worker needs a secure context, so both the dev server and the
// production preview serve HTTPS as soon as `npm run cert` has created a
// certificate. Without one they fall back to plain HTTP on localhost.
const keyPath = ".certs/dev-key.pem";
const certPath = ".certs/dev-cert.pem";
const https =
  existsSync(keyPath) && existsSync(certPath)
    ? { key: readFileSync(keyPath), cert: readFileSync(certPath) }
    : undefined;

// The push server runs separately on 8090; the app only ever calls /api so it
// stays same-origin (and HTTPS-safe) in both dev and preview.
const proxy = {
  "/api": {
    target: "http://localhost:8090",
    changeOrigin: true,
  },
  "/audio": {
    target: "https://cdn.islamic.network",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/audio/, "/quran/audio"),
  },
};

/** Non-loopback IPv4 addresses, i.e. the ones a phone on the LAN can reach. */
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((entry) => entry && entry.family === "IPv4" && !entry.internal)
  .map((entry) => entry!.address);

/** True when the server was started on every interface (`--host`). */
function bindsEveryInterface(host: string | boolean | undefined) {
  return host === true || host === "0.0.0.0" || host === "::";
}

/**
 * The :lan scripts are opt-in, so the LAN URL and the certificate steps are
 * easy to miss. Print them once the server is listening.
 */
function lanGuidance(): Plugin {
  let announced = false;

  const announce = (port: number, secure: boolean) => {
    if (announced || lanAddresses.length === 0) return;
    announced = true;
    const scheme = secure ? "https" : "http";
    const lines = [
      "",
      "  LAN testing (opt-in)",
      "  " + "-".repeat(20),
      ...lanAddresses.map((ip) => `  Phone: ${scheme}://${ip}:${port}`),
      "",
      "  The phone only trusts this if the certificate covers that IP:",
      "    npm run cert -- --force    # regenerate after an IP change",
      "  then install .certs/dev-cert.pem as a trusted CA on the phone.",
      "",
    ];
    console.log(lines.join("\n"));
  };

  const listen = (
    server: { httpServer?: unknown },
    host: string | boolean | undefined,
    port: number,
    secure: boolean
  ) => {
    if (!bindsEveryInterface(host)) return;
    const httpServer = server.httpServer as
      { once: (event: "listening", cb: () => void) => void } | null | undefined;
    // A tick after listening lets Vite print its own address banner first.
    httpServer?.once("listening", () =>
      setTimeout(() => announce(port, secure), 0)
    );
  };

  return {
    name: "lan-guidance",
    configureServer(server) {
      const { host, https, port } = server.config.server;
      listen(server, host, port ?? 5173, Boolean(https));
    },
    configurePreviewServer(server) {
      const { host, https, port } = server.config.preview;
      listen(server, host, port ?? 4173, Boolean(https));
    },
  };
}

export default defineConfig({
  plugins: [react(), lanGuidance()],
  // A GitHub Pages project site is served from /<repo>/, so the deployment
  // build passes that prefix; every other build stays at the origin root.
  base: process.env.PAGES_BASE || "/",
  // One fixed address only: the PWA and its service worker are registered per
  // origin, so the app must not drift to another port or host name.
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
    https,
    proxy,
  },
  preview: {
    host: "localhost",
    port: 4173,
    strictPort: true,
    https,
    proxy,
  },
});
