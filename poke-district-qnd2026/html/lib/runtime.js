/* Page runtime for deterministic rendering.
 * Loads project.json, beats.json, the transition data and the fonts, then exposes
 *   window.__director = { ready: Promise<{width,height,fps,duration,scale}>, renderFrame(t), seek(t), beat(id) }
 * The renderer (render.mjs) waits for `ready`, then calls renderFrame(t) once per output frame.
 * URL params: ?scale=0.5 (output size factor), ?safe=1 (draw the platform safe-zone overlay), ?play=1 (realtime preview).
 * Scene code registers itself with Director.scene({ draw(ctx, t, env) }).
 */
(function (g) {
  'use strict';
  const params = new URLSearchParams(location.search);
  const scale = Math.max(0.05, Math.min(4, parseFloat(params.get('scale') || '1')));
  const showSafe = params.get('safe') === '1';
  let sceneDef = null, env = null;

  function fail(msg) {
    const el = document.getElementById('err');
    if (el) { el.style.display = 'block'; el.textContent = 'director: ' + msg; }
    throw new Error(msg);
  }

  async function getJSON(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) fail(`cannot load ${url} (HTTP ${r.status})`);
    return r.json();
  }

  async function loadFonts(fonts) {
    // Explicit loading + verification: a font that silently falls back is a known failure mode.
    for (const f of fonts || []) {
      const face = new FontFace(f.family, `url(${f.url})`, { weight: f.weight || 'normal', style: f.style || 'normal' });
      try { await face.load(); } catch (e) { fail(`font "${f.family}" failed to load from ${f.url}: ${e.message || e}`); }
      document.fonts.add(face);
      const probe = `${f.style || 'normal'} ${f.weight || 'normal'} 64px "${f.family}"`;
      if (!document.fonts.check(probe)) fail(`font "${f.family}" loaded but is not usable (${probe})`);
    }
    await document.fonts.ready;
  }

  function normBeats(b, fps) {
    // accepts {fps, beats:[{id,t_s}|{id,frame}]} or a bare array
    const list = Array.isArray(b) ? b : (b.beats || []);
    const f = (!Array.isArray(b) && b.fps) || fps;
    return list.map((x) => ({ id: String(x.id), t_s: x.t_s != null ? Number(x.t_s) : Number(x.frame) / f }));
  }

  async function init() {
    const project = await getJSON(params.get('project') || 'project.json');
    const beatsRaw = project.beats ? await getJSON(project.beats) : { beats: [] };
    const transition = project.transition ? await getJSON(project.transition) : null;
    await loadFonts(project.fonts);
    const fps = project.fps || beatsRaw.fps || 60;
    const beats = normBeats(beatsRaw, fps);
    const duration = beatsRaw.duration_s || project.duration_s || (beats.length ? beats[beats.length - 1].t_s + 1 : 3);
    const W = Math.round(project.width * scale / 2) * 2, H = Math.round(project.height * scale / 2) * 2;
    const cv = document.getElementById('stage');
    cv.width = W; cv.height = H;
    const fontFamily = (project.fonts && project.fonts[0] && `"${project.fonts[0].family}", `) || '';
    env = { project, beats, transition, fps, duration, width: W, height: H, scale, cache: {},
            font: (px, weight = 800) => `${weight} ${Math.round(px * scale)}px ${fontFamily}system-ui, -apple-system, Helvetica, Arial, sans-serif`,
            beat: (id) => { const b = beats.find((x) => x.id === id); if (!b) fail(`beat "${id}" not in beats file`); return b.t_s; } };
    if (!sceneDef) fail('scene.js did not call Director.scene({...})');
    if (sceneDef.setup) await sceneDef.setup(env);
    return { width: W, height: H, fps, duration, scale };
  }

  function drawSafe(ctx) {
    if (!showSafe || !env || !zones()) return;
    const z = zones(), k = env.width / 1080;
    ctx.save();
    ctx.fillStyle = 'rgba(255,0,80,0.28)';
    ctx.fillRect(0, 0, env.width, z.top * k);
    ctx.fillRect(0, env.height - z.bottom * k, env.width, z.bottom * k);
    ctx.fillRect(0, 0, z.left * k, env.height);
    ctx.fillRect(env.width - z.right * k, 0, z.right * k, env.height);
    ctx.restore();
  }
  let zonesCache;
  function zones() { return zonesCache; }

  function renderFrame(t) {
    if (!env) fail('renderFrame called before ready');
    const ctx = document.getElementById('stage').getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none';
    ctx.clearRect(0, 0, env.width, env.height);
    sceneDef.draw(ctx, t, env);
    drawSafe(ctx);
    return true;
  }

  const ready = (async () => {
    await new Promise((r) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r()));
    const info = await init();
    try { const z = await getJSON('safezones.json'); zonesCache = z.platforms[env.project.platform || 'reels']; } catch (e) { zonesCache = null; }
    renderFrame(0);
    if (params.get('play') === '1') { // realtime preview only; the renderer never uses this path
      const t0 = performance.now();
      const loop = () => { renderFrame(((performance.now() - t0) / 1000) % info.duration); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    return info;
  })();
  ready.catch((e) => { g.__directorError = String(e && e.message || e); });

  g.Director = { scene: (def) => { sceneDef = def; } };
  g.__director = { ready, renderFrame, seek: renderFrame, beat: (id) => env && env.beat(id) };
})(window);
