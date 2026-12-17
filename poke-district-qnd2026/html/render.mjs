#!/usr/bin/env node
// Deterministic frame-by-frame renderer for an HTML/canvas page -> MP4 (or PNG frames).
//
//   node render.mjs --out out/clip.mp4 [--from 0] [--to <dur>] [--fps <fps>] [--scale 1]
//                   [--page index.html] [--format png|jpeg] [--audio music.wav] [--frames-dir dir]
//                   [--safe] [--verify-seek] [--browser /path/to/chrome] [--force]
//
// The page must expose window.__director = { ready: Promise<{width,height,fps,duration}>, renderFrame(t) }.
// Each output frame i is rendered at t = i / fps by calling renderFrame(t) — the page never sees a clock.
// Capture: the <canvas id="stage"> is read back directly (fast, exact). Pages without that canvas are
// captured with a viewport screenshot (works for SVG/DOM scenes).
// A local static server serves ONLY this project folder (127.0.0.1, GET/HEAD, no dotfiles, no path escapes).
// Browser: Playwright if installed, else puppeteer-core with a locally found Chrome/Chromium/Edge.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

const HELP = `usage: node render.mjs --out <file.mp4> [options]

  --out <file>        output MP4 (required unless --frames-dir is given)
  --from <s>          start time in seconds (default 0)
  --to <s>            end time in seconds, exclusive (default: page duration)
  --fps <n>           output frame rate (default: page fps)
  --scale <f>         output size factor, e.g. 0.5 for previews (default 1)
  --page <file>       page inside the project folder (default index.html)
  --format png|jpeg   frame transport (default png = lossless; jpeg is faster)
  --audio <file>      mux this audio, trimmed to the same range
  --frames-dir <dir>  also write every frame as PNG/JPEG into this new folder
  --safe              draw the platform safe-zone overlay (page param ?safe=1)
  --verify-seek       render the middle frame, the first frame, then the middle frame again and
                      require bit-identical pixels (determinism check); exit 3 if they differ
  --browser <path>    Chrome/Chromium/Edge executable (else $CHROME_PATH, else auto-detect)
  --crf <n>           x264 quality (default 16)
  --force             overwrite an existing --out file
  -h, --help          this help`;

const CLEANUP = new Set();   // partial outputs removed on any exit, so a failed render never leaves a half file
process.on('exit', () => { for (const f of CLEANUP) { try { fs.unlinkSync(f); } catch { /* gone */ } } });
function die(msg, code = 2) { console.error(`render.mjs: ${msg}`); process.exit(code); }

function parseArgs(argv) {
  const o = { from: 0, to: null, fps: null, scale: 1, page: 'index.html', format: 'png', crf: 16, force: false, safe: false, verifySeek: false };
  const flags = { '--force': 'force', '--safe': 'safe', '--verify-seek': 'verifySeek' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { console.log(HELP); process.exit(0); }
    if (flags[a]) { o[flags[a]] = true; continue; }
    const key = { '--out': 'out', '--from': 'from', '--to': 'to', '--fps': 'fps', '--scale': 'scale', '--page': 'page', '--format': 'format',
      '--audio': 'audio', '--frames-dir': 'framesDir', '--browser': 'browser', '--crf': 'crf' }[a];
    if (!key) die(`unknown argument ${a} (see --help)`);
    if (i + 1 >= argv.length) die(`${a} needs a value`);
    o[key] = argv[++i];
  }
  for (const k of ['from', 'to', 'fps', 'scale', 'crf']) if (o[k] != null) { o[k] = Number(o[k]); if (!Number.isFinite(o[k])) die(`--${k} must be a number`); }
  if (!o.out && !o.framesDir) die('--out or --frames-dir is required (see --help)');
  if (o.from < 0) die('--from must be >= 0');
  if (o.to != null && o.to <= o.from) die('--to must be greater than --from');
  if (o.fps != null && (o.fps <= 0 || o.fps > 240)) die('--fps must be in (0, 240]');
  if (o.scale <= 0 || o.scale > 4) die('--scale must be in (0, 4]');
  if (!['png', 'jpeg'].includes(o.format)) die('--format must be png or jpeg');
  return o;
}

// ---------------------------------------------------------------- static server (project folder only)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm' };

function startServer(root) {
  const realRoot = fs.realpathSync(root);
  const srv = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
    if (rel.endsWith('/')) rel += 'index.html';
    const parts = rel.split('/').filter(Boolean);
    if (parts.some((p) => p.startsWith('.') || p === 'node_modules')) { res.writeHead(403); return res.end(); }
    const file = path.join(realRoot, ...parts);
    let real;
    try { real = fs.realpathSync(file); } catch { res.writeHead(404); return res.end(); }
    if (real !== realRoot && !real.startsWith(realRoot + path.sep)) { res.writeHead(403); return res.end(); }
    let st; try { st = fs.statSync(real); } catch { res.writeHead(404); return res.end(); }
    if (!st.isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(real).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(real).pipe(res);
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)));
}

// ---------------------------------------------------------------- browser
function findChrome(explicit) {
  const c = [explicit, process.env.CHROME_PATH, process.env.PUPPETEER_EXECUTABLE_PATH].filter(Boolean);
  if (process.platform === 'darwin') c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser');
  if (process.platform === 'win32') for (const base of [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean))
    c.push(path.join(base, 'Google/Chrome/Application/chrome.exe'), path.join(base, 'Microsoft/Edge/Application/msedge.exe'));
  if (process.platform === 'linux') for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
    const r = spawnSync('which', [n], { encoding: 'utf8' }); if (r.status === 0) c.push(r.stdout.trim());
  }
  return c.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}

async function tryImport(name) {
  // resolve from this project first, then from the working directory
  for (const base of [ROOT, process.cwd()]) {
    const p = path.join(base, 'node_modules', name, 'package.json');
    if (fs.existsSync(p)) { try { return await import(pathToFileURL(path.join(base, 'node_modules', name, resolveMain(p))).href); } catch { /* next */ } }
  }
  try { return await import(name); } catch { return null; }
}
function resolveMain(pkgJson) {
  const j = JSON.parse(fs.readFileSync(pkgJson, 'utf8'));
  const e = j.exports && (j.exports['.'] || j.exports);
  const imp = e && (e.import || (e.default) || (e.node && (e.node.import || e.node)));
  return (typeof imp === 'string' ? imp : (imp && (imp.default || imp.import))) || j.module || j.main || 'index.js';
}

async function launch(opts, W, H) {
  const exe = findChrome(opts.browser);
  const pw = (await tryImport('playwright')) || (await tryImport('playwright-core'));
  if (pw && pw.chromium) {
    const chromium = pw.chromium;
    let browser;
    try { browser = await chromium.launch(exe ? { executablePath: exe } : {}); } catch (e) {
      if (!exe) die('Playwright is installed but no browser was found. Run `npx playwright install chromium` or pass --browser.');
      throw e;
    }
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    return { kind: `playwright (${exe || 'bundled chromium'})`, browser, page,
      evaluate: (fn, arg) => page.evaluate(fn, arg), goto: (u) => page.goto(u, { waitUntil: 'load' }),
      setViewport: (w, h) => page.setViewportSize({ width: w, height: h }),
      screenshot: (type) => page.screenshot({ type, ...(type === 'jpeg' ? { quality: 92 } : {}) }), close: () => browser.close() };
  }
  const pp = await tryImport('puppeteer-core') || await tryImport('puppeteer');
  if (!pp) die('no browser driver: install one in this folder (`npm install` uses the pinned puppeteer-core) or install Playwright.');
  const puppeteer = pp.default || pp;
  if (!exe && !(await tryImport('puppeteer'))) die('puppeteer-core needs a Chrome/Chromium/Edge: none found. Install Chrome or pass --browser / set CHROME_PATH.');
  const browser = await puppeteer.launch({ executablePath: exe || undefined, headless: true,
    args: ['--hide-scrollbars', '--mute-audio', '--disable-gpu-vsync', '--force-color-profile=srgb', '--font-render-hinting=none'] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  return { kind: `puppeteer-core (${exe})`, browser, page,
    evaluate: (fn, arg) => page.evaluate(fn, arg), goto: (u) => page.goto(u, { waitUntil: 'load' }),
    setViewport: (w, h) => page.setViewport({ width: w, height: h, deviceScaleFactor: 1 }),
    screenshot: (type) => page.screenshot({ type, ...(type === 'jpeg' ? { quality: 92 } : {}) }), close: () => browser.close() };
}

// ---------------------------------------------------------------- capture
async function captureFrame(b, t, mode, format) {
  if (mode === 'canvas') {
    const url = await b.evaluate(([tt, fmt]) => {
      window.__director.renderFrame(tt);
      return document.getElementById('stage').toDataURL(fmt === 'jpeg' ? 'image/jpeg' : 'image/png', 0.92);
    }, [t, format]);
    return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  }
  await b.evaluate((tt) => window.__director.renderFrame(tt), t);
  return Buffer.from(await b.screenshot(format));
}

async function pixelHash(b, t, mode) {
  if (mode === 'canvas') return b.evaluate((tt) => {
    window.__director.renderFrame(tt);
    const c = document.getElementById('stage');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h1 = 0x811c9dc5, h2 = 0;   // FNV-1a over the raw RGBA pixels + checksum
    for (let i = 0; i < d.length; i++) { h1 ^= d[i]; h1 = Math.imul(h1, 16777619) >>> 0; h2 = (h2 + d[i] * (i % 251 + 1)) >>> 0; }
    return h1.toString(16) + ':' + h2.toString(16);
  }, t);
  return crypto.createHash('sha256').update(await captureFrame(b, t, mode, 'png')).digest('hex');
}

function writeAsync(stream, buf) {
  return new Promise((resolve, reject) => {
    const ok = stream.write(buf, (e) => (e ? reject(e) : null));
    if (ok) resolve(); else stream.once('drain', resolve);
  });
}

// ---------------------------------------------------------------- main
async function main() {
  const o = parseArgs(process.argv.slice(2));
  const pageFile = path.resolve(ROOT, o.page);
  if (!pageFile.startsWith(ROOT + path.sep) || !fs.existsSync(pageFile)) die(`page not found inside the project folder: ${o.page}`);
  if (o.out) {
    o.out = path.resolve(o.out);
    if (fs.existsSync(o.out) && !o.force) die(`${o.out} exists; pass --force to overwrite`);
    if (!fs.existsSync(path.dirname(o.out))) die(`output folder does not exist: ${path.dirname(o.out)}`);
    if (spawnSync('ffmpeg', ['-version']).status !== 0) die('ffmpeg not found on PATH');
  }
  if (o.audio && !fs.existsSync(o.audio)) die(`audio file not found: ${o.audio}`);
  if (o.framesDir) { o.framesDir = path.resolve(o.framesDir); if (fs.existsSync(o.framesDir)) die(`--frames-dir ${o.framesDir} exists (choose a new folder)`); }

  const srv = await startServer(ROOT);
  const port = srv.address().port;
  const b = await launch(o, 64, 64);
  let ff = null, tmpOut = null;
  const t0wall = Date.now();
  try {
    const url = `http://127.0.0.1:${port}/${path.relative(ROOT, pageFile).split(path.sep).join('/')}?scale=${o.scale}${o.safe ? '&safe=1' : ''}${process.env.LOOK ? '&look=' + process.env.LOOK : ''}${process.env.PROJECT ? '&project=' + process.env.PROJECT : ''}`;
    await b.goto(url);
    const info = await b.evaluate(async () => {
      if (!window.__director) return { error: 'page does not expose window.__director' };
      try { return await window.__director.ready; } catch (e) { return { error: String(e && e.message || e) }; }
    });
    if (!info || info.error) die(`page failed to initialise: ${info ? info.error : 'no info'}`, 4);
    await b.setViewport(info.width, info.height);
    const mode = (await b.evaluate(() => !!document.getElementById('stage') && document.getElementById('stage').tagName === 'CANVAS')) ? 'canvas' : 'screenshot';
    const fps = o.fps || info.fps;
    const to = o.to != null ? o.to : info.duration;
    if (o.from >= info.duration) die(`--from ${o.from} is past the page duration ${info.duration}`);
    const f0 = Math.round(o.from * fps), f1 = Math.round(to * fps);
    const n = f1 - f0;
    if (n <= 0) die('empty range');
    console.log(`render: ${info.width}x${info.height} @ ${fps} fps, frames ${f0}..${f1 - 1} (${n}), capture=${mode}, driver=${b.kind}`);

    if (o.verifySeek) {
      const mid = (f0 + Math.floor(n / 2)) / fps, first = f0 / fps;
      const h1 = await pixelHash(b, mid, mode), h0 = await pixelHash(b, first, mode), h2 = await pixelHash(b, mid, mode);
      const same = h1 === h2;
      console.log(`verify-seek: t=${mid.toFixed(4)} -> ${h1}; after seeking to t=${first.toFixed(4)} (${h0}) and back -> ${h2}: ${same ? 'IDENTICAL' : 'DIFFERENT'}`);
      if (!same) die('non-deterministic page: the same t produced different pixels', 3);
    }

    if (o.framesDir) fs.mkdirSync(o.framesDir, { recursive: true });
    if (o.out) {
      tmpOut = path.join(path.dirname(o.out), `.${path.basename(o.out)}.partial.mp4`);
      CLEANUP.add(tmpOut);
      const args = ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', o.format === 'jpeg' ? 'mjpeg' : 'png', '-i', '-'];
      if (o.audio) args.push('-ss', String(o.from), '-t', String(n / fps), '-i', path.resolve(o.audio));
      args.push('-map', '0:v:0');
      if (o.audio) args.push('-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k', '-shortest');
      args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(o.crf), '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', tmpOut);
      ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
      ff.on('error', (e) => die(`ffmpeg failed to start: ${e.message}`));
    }
    for (let i = f0; i < f1; i++) {
      const buf = await captureFrame(b, i / fps, mode, o.format);
      if (o.framesDir) await fsp.writeFile(path.join(o.framesDir, `f_${String(i).padStart(6, '0')}.${o.format === 'jpeg' ? 'jpg' : 'png'}`), buf);
      if (ff) await writeAsync(ff.stdin, buf);
      if ((i - f0) % Math.max(1, Math.round(fps)) === 0) process.stdout.write(`\r  frame ${i - f0 + 1}/${n}`);
    }
    process.stdout.write(`\r  frame ${n}/${n}\n`);
    if (ff) {
      ff.stdin.end();
      const code = await new Promise((r) => ff.on('close', r));
      if (code !== 0) die(`ffmpeg exited with ${code}`, 5);
      fs.renameSync(tmpOut, o.out);
      CLEANUP.delete(tmpOut); tmpOut = null;
      console.log(`done: ${o.out} (${n} frames, ${(n / fps).toFixed(3)} s) in ${((Date.now() - t0wall) / 1000).toFixed(1)} s`);
    } else console.log(`done: ${n} frames in ${o.framesDir}`);
  } finally {
    if (tmpOut && fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    await b.close().catch(() => {});
    srv.close();
  }
}

main().catch((e) => die(e && e.stack || String(e), 1));
