// main.ts — the Node 22 entrypoint for the VERDANT VALE make.fun entry.
//   node main.ts            build the entry into $MAKEFUN_OUTPUT_DIR (or ./out)
//   node main.ts build [dir]   build into [dir]
//   node main.ts serve [port]  serve game/ locally to play-test (default 8080)
//
// The build validates the entry, copies game/ and screenshots/ into the
// output directory, writes dossier.json with the kit's buildDossier, a
// deterministic manifest.json (sorted sha256 + byte sizes) and OUTLINE.md.
// Every run writes the same bytes: no timestamps, sorted file order.
import { chmodSync, copyFileSync, cpSync, createReadStream, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT = resolve(import.meta.dirname ?? '.');
const GAME_DIR = join(ROOT, 'game');
const SHOTS_DIR = join(ROOT, 'screenshots');
const OUTLINE_SRC = join(ROOT, 'OUTLINE.md');

// The gate caps from the competition (program/v1): 3-4 screenshots, each
// at most 256 KiB, game/ at most 993 entries and 48 MiB, paths at most
// 1,000 UTF-8 bytes, dossier text at most 160 KiB.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function fail(message: string): never {
  console.error('main.ts: ' + message);
  process.exit(1);
}

function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function listFiles(dir: string, base: string): string[] {
  const out: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const e of entries) {
    const p = join(dir, e.name);
    const rel = relative(base, p).split(sep).join('/');
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else if (e.isFile()) out.push(rel);
    else fail('not a regular file: ' + rel);
  }
  return out;
}

// Read a PNG's width and height from its IHDR chunk.
function pngSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) fail(path + ': not a PNG file');
  if (buf.toString('ascii', 12, 16) !== 'IHDR') fail(path + ': no IHDR chunk');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function validate(): void {
  if (!existsSync(join(GAME_DIR, 'index.html'))) fail('game/index.html is missing');
  const vendor = join(ROOT, 'vendor', 'makefun-game.ts');
  if (!existsSync(vendor)) fail('vendor/makefun-game.ts is missing');
  if (!readFileSync(vendor, 'utf8').includes('buildDossier')) fail('vendor/makefun-game.ts does not look like the kit library');
  if (!existsSync(OUTLINE_SRC)) fail('OUTLINE.md is missing');
  if (!existsSync(join(ROOT, 'README.md'))) fail('README.md is missing');

  // The game must load nothing over the network: no http(s) URLs anywhere
  // in game/, and no protocol-relative references either.
  const badUrl = /https?:\/\/|\/\/[a-z0-9-]+\.[a-z]{2,}/i;
  for (const rel of listFiles(GAME_DIR, GAME_DIR)) {
    const text = readFileSync(join(GAME_DIR, rel), 'utf8');
    if (badUrl.test(text)) fail('game/' + rel + ': contains an external URL');
  }

  // Screenshots: 3 or 4 PNGs, 1280x720 each, at most 256 KiB each.
  if (!existsSync(SHOTS_DIR)) fail('screenshots/ is missing');
  const shots = readdirSync(SHOTS_DIR).filter((n) => !n.startsWith('.')).sort();
  if (shots.length < 3 || shots.length > 4) fail('screenshots/ must hold 3 or 4 images, found ' + shots.length);
  for (const name of shots) {
    const p = join(SHOTS_DIR, name);
    if (extname(name).toLowerCase() !== '.png') fail('screenshots/' + name + ': must be a PNG');
    const size = statSync(p).size;
    if (size > CAPS.screenshots.max_bytes) fail('screenshots/' + name + ': ' + size + ' bytes, over 262144');
    const dims = pngSize(p);
    if (dims.width !== 1280 || dims.height !== 720) {
      fail('screenshots/' + name + ': ' + dims.width + 'x' + dims.height + ', must be 1280x720');
    }
  }
}

// Remove a path the build wrote earlier, making it writable first: the
// copies cpSync writes can be read-only (the grader stages /bot 0444 and
// cpSync keeps the source mode), and a read-only directory cannot be
// emptied by its owner without a chmod.
function clearTree(p: string): void {
  const st = lstatSync(p);
  if (st.isDirectory()) {
    // Writable BEFORE recursing: unlinking a file needs write
    // permission on its parent directory, not on the file itself.
    try { chmodSync(p, 0o755); } catch { /* not ours to chmod; rmSync reports it */ }
    for (const name of readdirSync(p)) clearTree(join(p, name));
  } else {
    try { chmodSync(p, 0o644); } catch { /* not ours to chmod; rmSync reports it */ }
  }
  rmSync(p, { recursive: true, force: true });
}

function build(outDir: string): void {
  validate();
  // Clear only the output directory's contents, never the directory
  // itself: the grader mounts /output and runs as uid 65534, so the mount
  // point cannot be removed (its parent / is read-only and the mount is
  // owned by someone else) — rmSync(outDir, {recursive: true}) dies with
  // EPERM and the grade run fails with exit 1. The directory itself is
  // always provided (fresh and empty) by the grader.
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) clearTree(join(outDir, name));
  cpSync(GAME_DIR, join(outDir, 'game'), { recursive: true });
  cpSync(SHOTS_DIR, join(outDir, 'screenshots'), { recursive: true });

  // dossier.json, exactly as the kit library writes it. Build it twice
  // and compare: the grader runs the entry twice and requires the same
  // bytes, so a non-deterministic dossier must fail here, not there.
  const dossier = buildDossier(outDir, CAPS);
  const dossierAgain = buildDossier(outDir, CAPS);
  if (!Buffer.from(dossier).equals(Buffer.from(dossierAgain))) {
    fail('dossier.json is not deterministic across builds');
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  // OUTLINE.md, byte for byte as in the repository.
  copyFileSync(OUTLINE_SRC, join(outDir, 'OUTLINE.md'));

  // manifest.json: every output file, sorted, with sha256 and byte size.
  // No timestamps, so two runs write the same bytes.
  const files = listFiles(outDir, outDir).map((rel) => {
    const p = join(outDir, rel);
    return { path: rel, bytes: statSync(p).size, sha256: sha256File(p) };
  });
  const manifest = { files: files, total_bytes: files.reduce((a, f) => a + f.bytes, 0) };
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('built ' + outDir + ': ' + files.length + ' files, ' + manifest.total_bytes + ' bytes');
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

function serve(port: number): void {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path === '/') path = '/index.html';
    const file = join(GAME_DIR, path);
    if (!file.startsWith(GAME_DIR) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found\n');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  server.listen(port, () => {
    console.log('VERDANT VALE at http://localhost:' + port + '/ (game only; ?shot=spring|summer|harvest|autumn for staged shots)');
  });
}

const args = process.argv.slice(2);
const cmd = args[0] ?? 'build';
if (cmd === 'serve') {
  serve(parseInt(args[1] ?? '8080', 10) || 8080);
} else if (cmd === 'build') {
  build(resolve(args[1] ?? process.env.MAKEFUN_OUTPUT_DIR ?? join(ROOT, 'out')));
} else if (cmd === 'check') {
  validate();
  console.log('check passed: game/, screenshots/ and required files are valid');
} else {
  console.error('usage: node main.ts [build [dir] | serve [port] | check]');
  process.exit(1);
}
