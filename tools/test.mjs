// test.mjs — headless functional checks for VERDANT VALE. Node stdlib only.
// Run: node tools/test.mjs   (from the repo root)
import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const CHROME = process.env.CHROME_PATH ||
  path.join(process.env.HOME || "/home/hatch", ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome");
const PORT = 8143;

let passed = 0, failed = 0;
const results = [];
function check(name, ok, detail) {
  results.push((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : ""));
  if (ok) passed++; else failed++;
}
function exec(cmd, args, opts) {
  return new Promise((resolve) => {
    execFile(cmd, args, opts || {}, (err, stdout, stderr) => resolve({ code: err ? (err.code ?? 1) : 0, stdout, stderr }));
  });
}
function pngDims(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), size: b.length };
}
function dumpDom(url) {
  return exec(CHROME, ["--headless=new", "--dump-dom", "--virtual-time-budget=8000",
    "--no-sandbox", "--enable-logging=stderr", "--v=0", url], { maxBuffer: 20 * 1024 * 1024 });
}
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
function hasConsoleError(stderr) {
  if (!stderr) return false;
  // Real errors only: ignore Chrome's benign autoplay/AudioContext warning.
  return /Uncaught|Failed to load resource/i.test(stderr) ||
    (stderr.split("\n").some((l) => /CONSOLE/.test(l) && /error/i.test(l) &&
      !/AudioContext was not allowed/.test(l)));
}

// 1-4. Files exist.
const GAME_FILES = ["index.html", "style.css", "src/main.js", "src/world.js", "src/player.js",
  "src/crops.js", "src/items.js", "src/ui.js", "src/audio.js"];
check("game files exist", GAME_FILES.every((f) => fs.existsSync(path.join(ROOT, "game", f))));
check("main.ts exists", fs.existsSync(path.join(ROOT, "main.ts")));
check("README / OUTLINE / LICENSE exist",
  ["README.md", "OUTLINE.md", "LICENSE"].every((f) => fs.existsSync(path.join(ROOT, f))));
check("vendor kit file present", fs.existsSync(path.join(ROOT, "vendor/makefun-game.ts")));

// 5. owner.json wallet.
let ownerOk = false;
try {
  const o = JSON.parse(fs.readFileSync(path.join(ROOT, ".makefun/owner.json"), "utf8"));
  ownerOk = o.wallet === "G3aPUZMsYVGtiwTHYPbsDyPHiStVqivhEJcderrPg7oo";
} catch (e) { /* no */ }
check("owner.json wallet correct", ownerOk);

// 6. No external URLs in game files.
let urlFree = true, urlFile = "";
for (const f of GAME_FILES) {
  const text = fs.readFileSync(path.join(ROOT, "game", f), "utf8");
  if (/https?:\/\//.test(text)) { urlFree = false; urlFile = f; break; }
}
check("no http(s) URLs in game files", urlFree, urlFile);

// 7. Grader run exits 0 and writes manifest + outputs.
const out1 = "/tmp/gardening-test-out1", out2 = "/tmp/gardening-test-out2";
fs.rmSync(out1, { recursive: true, force: true });
fs.rmSync(out2, { recursive: true, force: true });
const grade = await exec(process.execPath, ["main.ts"], { cwd: ROOT, env: { ...process.env, MAKEFUN_OUTPUT_DIR: out1 } });
check("node main.ts exits 0", grade.code === 0, grade.stderr.trim().slice(0, 200));
check("manifest.json written", fs.existsSync(path.join(out1, "manifest.json")));
check("output has game/ + screenshots/ + OUTLINE.md",
  fs.existsSync(path.join(out1, "game/index.html")) &&
  fs.existsSync(path.join(out1, "screenshots/01-spring.png")) &&
  fs.existsSync(path.join(out1, "OUTLINE.md")));

// 8. Manifest deterministic: run twice, byte-identical.
const grade2 = await exec(process.execPath, ["main.ts"], { cwd: ROOT, env: { ...process.env, MAKEFUN_OUTPUT_DIR: out2 } });
let det = false;
try {
  det = grade2.code === 0 &&
    fs.readFileSync(path.join(out1, "manifest.json"), "utf8") === fs.readFileSync(path.join(out2, "manifest.json"), "utf8");
} catch (e) { /* no */ }
check("manifest.json deterministic across runs", det);

// 9. Screenshots: valid PNGs 1280x720.
for (const f of ["01-spring.png", "02-summer.png", "03-harvest.png", "04-autumn.png"]) {
  const d = pngDims(path.join(ROOT, "screenshots", f));
  check(`screenshot ${f} is 1280x720 PNG`, !!d && d.w === 1280 && d.h === 720, d ? d.size + " bytes" : "missing/invalid");
}

// 10-14. Headless Chrome loads.
const server = spawn(process.execPath, ["main.ts", "serve", "--port", String(PORT)], { cwd: ROOT, stdio: "ignore" });
try {
  await waitForServer(PORT);
  const health = await new Promise((res) => {
    http.get({ host: "127.0.0.1", port: PORT, path: "/healthz" }, (r) => res(r.statusCode)).on("error", () => res(0));
  });
  check("serve mode answers /healthz", health === 200);

  const spring = await dumpDom(`http://127.0.0.1:${PORT}/?shot=spring`);
  check("spring shot loads, ready marker set", spring.stdout.includes('data-ready="true"') && spring.stdout.includes("VERDANT-VALE-READY"));
  check("spring shot: zero console errors", !hasConsoleError(spring.stderr), (spring.stderr.match(/CONSOLE.*/g) || []).slice(0, 2).join(" | "));
  check("HUD present: coins + season calendar + inventory slots",
    spring.stdout.includes('id="coins-num"') && spring.stdout.includes('id="season-label"') &&
    spring.stdout.includes("Spring") && (spring.stdout.match(/class="slot/g) || []).length >= 10);
  check("spring shot: watering-can level shown",
    spring.stdout.includes('id="can-num"') && spring.stdout.includes('id="can-fill"'));

  const summer = await dumpDom(`http://127.0.0.1:${PORT}/?shot=summer`);
  check("summer shot shows Summer in calendar + zero errors",
    summer.stdout.includes("Summer") && !hasConsoleError(summer.stderr));

  const harvest = await dumpDom(`http://127.0.0.1:${PORT}/?shot=harvest`);
  check("harvest shot: shop panel open with buy/sell buttons",
    harvest.stdout.includes('id="shop-panel"') && !/id="shop-panel" class="panel hidden"/.test(harvest.stdout) &&
    harvest.stdout.includes("Buy seed") && harvest.stdout.includes("Sell all harvest"));
  check("harvest shot: seed + harvest inventory visible",
    harvest.stdout.includes("Seeds") && harvest.stdout.includes("Harvest") &&
    (harvest.stdout.match(/class="slot/g) || []).length >= 10);

  const autumn = await dumpDom(`http://127.0.0.1:${PORT}/?shot=autumn`);
  check("autumn shot shows Autumn in calendar + zero errors",
    autumn.stdout.includes("Autumn") && !hasConsoleError(autumn.stderr));
} finally {
  server.kill("SIGTERM");
}

console.log(results.join("\n"));
console.log(`\n${passed}/${passed + failed} checks passed`);
process.exit(failed ? 1 : 0);
