# HTML / canvas starter (director)

Deterministic renderer for code animations: every frame is a pure function of `t`, captured frame by frame and piped
into ffmpeg. Use it for canvas/SVG animations and for HTML animation prompts that must become an MP4.

```bash
cp -R "<skill>/templates/html-starter" "<project>/html" && cd "<project>/html"
npm install                      # installs the pinned puppeteer-core (uses your installed Chrome/Edge/Chromium)
node render.mjs --out out/full.mp4                                   # whole duration
node render.mjs --out out/range.mp4 --from 1.2 --to 2.4 --scale 0.5  # range, small
node render.mjs --out out/check.mp4 --to 1 --scale 0.25 --verify-seek --force   # determinism check
node render.mjs --help
```
Open `index.html?play=1` through any static server for a realtime look (preview only; the renderer never uses a clock).
Range previews with contact sheet + smooth check: `python3 "<skill>/scripts/preview.py" --engine html --project . --from 1 --to 3`.

## Contract between page and renderer
The page exposes `window.__director = { ready, renderFrame(t), seek(t) }`. `ready` resolves to
`{width, height, fps, duration}` after project.json, beats, transition data and fonts are loaded. The renderer calls
`renderFrame(i / fps)` for each output frame and reads `<canvas id="stage">` back losslessly. Pages without that canvas
(SVG/DOM) are captured with a viewport screenshot instead — same CLI.

| File | Job |
|---|---|
| `project.json` | size, fps, platform, beats file, transition file, fonts |
| `beats.json` | timing `{fps, duration_s?, beats:[{id, t_s}]}`; scenes ask `env.beat('swipe')` |
| `lib/curves.js` | plain-JS port of the library curves (same names/maths as `curves.ts`/`curves.py`, parity-tested) |
| `lib/transition.js` | plays a library transition JSON on canvas: `Transition.drawCanvas(ctx, spec, tLocal, drawOut, drawIn, opt)` incl. velocity-following directional smear |
| `lib/runtime.js` | loading, font verification (fails loudly), scale, `?safe=1` overlay, the `__director` API |
| `scene.js` | the example — replace with your content |
| `render.mjs` | headless renderer: Playwright if installed, else puppeteer-core + local Chrome. Serves only this folder on 127.0.0.1 |

## Rules for scene code
No `requestAnimationFrame`, `Date`, `performance.now`, `Math.random`, CSS animations or transitions in anything that
is captured: they make frames depend on wall-clock time. Use `Curves.hash/noise1` for seeded randomness.
Fonts: list them in `project.json` (`{family, url, weight}`); a font that does not load stops the render.
No browser? Install Chrome, or pass `--browser /path/to/chrome`, or `npm i playwright && npx playwright install chromium`.
