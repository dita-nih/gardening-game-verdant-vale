// shoot.mjs — retake the 4 real 1280x720 screenshots with headless Chrome.
// Node stdlib only. Starts `node main.ts serve` on a local port, then uses
// the Playwright Chromium binary headless --screenshot for each ?shot= mode.
import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const CHROME = process.env.CHROME_PATH ||
  path.join(process.env.HOME || "/home/hatch", ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome");
const PORT = 8141;
const SHOTS = [
  ["01-spring.png", "spring"],
  ["02-summer.png", "summer"],
  ["03-harvest.png", "harvest"],
  ["04-autumn.png", "autumn"],
];

function waitForServer(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    (function poll() {
      http.get({ host: "127.0.0.1", port, path: "/healthz" }, (res) => {
        if (res.statusCode === 200) return resolve();
        retry();
      }).on("error", retry);
      function retry() {
        if (Date.now() - start > timeoutMs) return reject(new Error("server did not start"));
        setTimeout(poll, 200);
      }
    })();
  });
}

function shot(url, outPath) {
  return new Promise((resolve, reject) => {
    execFile(CHROME, ["--headless=new", `--screenshot=${outPath}`, "--window-size=1280,720",
      "--virtual-time-budget=8000", "--no-sandbox", "--hide-scrollbars", url],
      (err, stdout, stderr) => {
        if (err) return reject(new Error("chrome failed: " + stderr));
        resolve();
      });
  });
}

const server = spawn(process.execPath, ["main.ts", "serve", "--port", String(PORT)], { cwd: ROOT, stdio: "ignore" });
try {
  await waitForServer(PORT);
  fs.mkdirSync(path.join(ROOT, "screenshots"), { recursive: true });
  for (const [file, mode] of SHOTS) {
    const outPath = path.join(ROOT, "screenshots", file);
    await shot(`http://127.0.0.1:${PORT}/?shot=${mode}`, outPath);
    const size = fs.statSync(outPath).size;
    console.log(`shot ${file}: ${size} bytes`);
    if (size < 5000) throw new Error(`${file} looks empty (${size} bytes)`);
  }
  console.log("All 4 screenshots retaken.");
} finally {
  server.kill("SIGTERM");
}
