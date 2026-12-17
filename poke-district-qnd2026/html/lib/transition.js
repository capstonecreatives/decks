/* Data-driven transition player: a library transition JSON in, an animation out.
 * Classic script, needs Curves (lib/curves.js). Exposes `Transition` on globalThis.
 *
 *   Transition.sample(spec, tLocal, {fps, width})   -> {out, in, camera, active}
 *       each layer state: {x, y, scale, rotate, opacity, blur, vx, vy, smear}
 *       x/y/blur are in px of the OUTPUT width (library values are authored at 1080 px wide and scaled here),
 *       vx/vy are px per frame (used for velocity-following motion blur).
 *   Transition.drawCanvas(ctx, spec, tLocal, drawOut, drawIn, {fps, width, height, cache})
 *       draws both scenes with the transition applied. drawOut/drawIn(ctx2d) paint a full frame of each scene.
 *
 * Phase roles: "out" moves the outgoing scene, "in" the incoming scene, "camera" both together.
 * Each prop is [from, to]; before its phase starts it holds `from`, after the phase it holds `to`.
 * Several phases on the same role+prop: the latest-started phase wins (sequential keyframes).
 */
(function (g) {
  'use strict';
  const C = g.Curves;
  const DEFAULTS = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, blur: 0 };
  const PROPS = Object.keys(DEFAULTS);
  const BLUR_PER_VELOCITY = 0.12; // px of smear per px/frame of motion (library default for velocity-following blur)

  function phaseValue(ph, prop, t) {
    const [a, b] = ph.props[prop];
    if (ph.dur_s <= 0) return t >= ph.start_s ? b : a;
    const u = (t - ph.start_s) / ph.dur_s;
    if (u <= 0) return a;
    if (u >= 1) return b;
    return a + (b - a) * C.curveFrom(ph.curve, ph.dur_s)(u);
  }

  function roleState(spec, role, t) {
    const st = Object.assign({}, DEFAULTS);
    const phases = spec.phases.filter((p) => p.role === role && p.props);
    for (const prop of PROPS) {
      const own = phases.filter((p) => prop in p.props).sort((a, b) => a.start_s - b.start_s);
      if (!own.length) continue;
      let ph = own[0];
      for (const p of own) if (p.start_s <= t) ph = p;
      st[prop] = phaseValue(ph, prop, t);
    }
    return st;
  }

  function sample(spec, t, opt) {
    const fps = (opt && opt.fps) || 60, k = ((opt && opt.width) || 1080) / 1080, dt = 1 / fps;
    const res = { active: t >= 0 && t <= spec.duration_s };
    for (const role of ['out', 'in', 'camera']) {
      const s = roleState(spec, role, t);
      const prev = roleState(spec, role, t - dt);
      s.x *= k; s.y *= k; s.blur *= k;
      s.vx = (s.x - prev.x * k);
      s.vy = (s.y - prev.y * k);
      const mb = spec.motion_blur || {};
      s.smear = 0;
      if (mb.follows_velocity && mb.type === 'directional') {
        const cap = (mb.max_px != null ? mb.max_px : 27) * k;
        s.smear = Math.min(cap, Math.hypot(s.vx, s.vy) * BLUR_PER_VELOCITY);
      }
      res[role] = s;
    }
    // visibility: the outgoing scene exists until the transition ends, the incoming one from its start
    res.showOut = t < spec.duration_s;
    res.showIn = t >= 0;
    return res;
  }

  function layerCanvas(cache, key, w, h) {
    cache[key] = cache[key] || (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
    const c = cache[key];
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none';
    x.clearRect(0, 0, w, h);
    return [c, x];
  }

  // velocity-following directional blur: average `taps` copies shifted along the motion (equal weights
  // via running average: tap i is drawn with alpha 1/(i+1)), then place the result like a normal layer.
  function smearLayer(cache, layer, st, W, H) {
    const taps = st.smear >= 1 ? Math.min(16, Math.ceil(st.smear / 2) + 1) : 1;
    if (taps === 1) return layer;
    const len = Math.hypot(st.vx, st.vy) || 1, ux = st.vx / len, uy = st.vy / len;
    const [c, x] = layerCanvas(cache, 'smear', W, H);
    for (let i = 0; i < taps; i++) {
      const off = (i / (taps - 1) - 0.5) * st.smear / (st.scale || 1);
      x.globalAlpha = 1 / (i + 1);
      x.drawImage(layer, off * ux, off * uy);
    }
    x.globalAlpha = 1;
    return c;
  }

  function composite(ctx, cache, layer, st, cam, W, H) {
    const alpha = st.opacity * cam.opacity;
    if (alpha <= 0) return;
    const src = smearLayer(cache, layer, st, W, H);
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    const blur = st.blur + cam.blur;
    ctx.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
    ctx.translate(W / 2 + cam.x, H / 2 + cam.y);
    ctx.scale(cam.scale, cam.scale);
    ctx.rotate((cam.rotate * Math.PI) / 180);
    ctx.translate(st.x, st.y);
    ctx.scale(st.scale, st.scale);
    ctx.rotate((st.rotate * Math.PI) / 180);
    ctx.drawImage(src, -W / 2, -H / 2);
    ctx.restore();
  }

  function drawCanvas(ctx, spec, t, drawOut, drawIn, opt) {
    const W = opt.width, H = opt.height, cache = opt.cache || (opt.cache = {});
    const s = sample(spec, t, { fps: opt.fps, width: W });
    if (s.showOut) { const [c, x] = layerCanvas(cache, 'out', W, H); drawOut(x); composite(ctx, cache, c, s.out, s.camera, W, H); }
    if (s.showIn) { const [c, x] = layerCanvas(cache, 'in', W, H); drawIn(x); composite(ctx, cache, c, s.in, s.camera, W, H); }
    return s;
  }

  g.Transition = { sample, drawCanvas, phaseValue, BLUR_PER_VELOCITY };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.Transition;
})(typeof globalThis !== 'undefined' ? globalThis : this);
