// Generates a self-signed certificate for local HTTPS.
// Service workers need a secure context, so this exists to run the PWA at its
// one fixed address (https://localhost:5173).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";

const dir = ".certs";
const keyPath = `${dir}/dev-key.pem`;
const certPath = `${dir}/dev-cert.pem`;
const force = process.argv.includes("--force");

mkdirSync(dir, { recursive: true });

if (existsSync(keyPath) && existsSync(certPath) && !force) {
  console.log(`Certificate already present in ${dir}/ (pass --force to regenerate).`);
  process.exit(0);
}

const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((entry) => entry && entry.family === "IPv4")
  .map((entry) => entry.address);

const sans = ["DNS:localhost", "IP:127.0.0.1", ...addresses.map((ip) => `IP:${ip}`)].join(",");

console.log(`Creating certificate for: ${sans}`);

try {
  execFileSync(
    "openssl",
    [
      "req", "-x509",
      "-newkey", "rsa:2048",
      "-sha256",
      "-days", "825",
      "-nodes",
      "-keyout", keyPath,
      "-out", certPath,
      "-subj", "/CN=localhost",
      "-addext", `subjectAltName=${sans}`,
      "-addext", "basicConstraints=critical,CA:TRUE",
    ],
    { stdio: "inherit" }
  );
} catch (error) {
  console.error("\nopenssl failed. Install OpenSSL (Git for Windows ships it) and retry.");
  console.error(error.message);
  process.exit(1);
}

console.log(`
Certificate written to ${dir}/.

Browsers only treat this as secure once they trust it, otherwise service
workers are refused. Pick one:

  Windows Chrome/Edge, current user only (no admin needed):
    certutil -user -addstore Root ${certPath}

  Chrome quick test flag:
    chrome://flags/#allow-insecure-localhost -> Enabled -> Relaunch

  The app listens on localhost only, so other devices cannot reach it.
`);
