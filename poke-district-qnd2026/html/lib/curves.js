/* Timing curves for the director toolkit — plain-JS port of the library runtime (runtime/curves.ts / curves.py).
 * Same names, same maths, same conventions: a curve maps u in [0,1] to progress (springs may exceed 1).
 * Pure functions only (no state, no clock), so every frame is a function of t.
 * Loaded as a classic script: exposes `Curves` on globalThis. Parity with the Python mirror is tested by
 * scripts/selftest_render.py. */
(function (g) {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (t, start, dur) => (dur <= 0 ? (t >= start ? 1 : 0) : clamp((t - start) / dur));

  const linear = (u) => clamp(u);
  const easeInQuad = (u) => clamp(u) ** 2;
  const easeInCubic = (u) => clamp(u) ** 3;
  const easeOutQuad = (u) => 1 - (1 - clamp(u)) ** 2;
  const easeOutCubic = (u) => 1 - (1 - clamp(u)) ** 3;
  const easeOutQuart = (u) => 1 - (1 - clamp(u)) ** 4;
  const easeOutQuint = (u) => 1 - (1 - clamp(u)) ** 5;
  const easeOutExpo = (u) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(u)));
  const easeInExpo = (u) => (u <= 0 ? 0 : Math.pow(2, 10 * clamp(u) - 10));
  const easeInOutQuad = (u) => { u = clamp(u); return u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; };
  const easeInOutCubic = (u) => { u = clamp(u); return u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; };
  const easeInOutSine = (u) => -(Math.cos(Math.PI * clamp(u)) - 1) / 2;
  const smoothstep = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
  const fall = (u) => clamp(u) ** 2;
  const backOut = (s = 1.5) => (u) => { u = clamp(u); return 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2; };

  // CSS cubic-bezier solved with a fixed number of Newton steps (identical to the TS/Python versions)
  const bezier = (x1, y1, x2, y2) => {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    return (x) => {
      x = clamp(x);
      let t = x;
      for (let i = 0; i < 8; i++) {
        const d = (3 * ax * t + 2 * bx) * t + cx;
        if (Math.abs(d) < 1e-6) break;
        t = clamp(t - ((((ax * t + bx) * t + cx) * t) - x) / d);
      }
      return ((ay * t + by) * t + cy) * t;
    };
  };

  const LAND = bezier(0.22, 0.08, 0.0, 1.0);
  const INOUT = bezier(0.45, 0.0, 0.15, 1.0);
  const EXIT = bezier(0.55, 0.0, 0.85, 0.4);
  const WHIP = bezier(0.5, 0.0, 0.08, 1.0);
  const DIVE = bezier(0.7, 0.0, 0.95, 0.6);
  const MORPH = bezier(0.4, 0.0, 0.2, 1.0);
  const SWIPE = bezier(0.75, 0.0, 0.15, 1.0);

  // settle(os): from rest to 1 with exactly `os` overshoot, at rest at u=1. Objects only, never the camera.
  const settle = (os) => {
    const l = Math.log(os);
    const z = -l / Math.sqrt(Math.PI * Math.PI + l * l);
    const wn = 5.5 / z, wd = wn * Math.sqrt(1 - z * z), c = z / Math.sqrt(1 - z * z);
    return (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-z * wn * u) * (Math.cos(wd * u) + c * Math.sin(wd * u)));
  };
  const SETTLE = settle(0.08);
  const SETTLE_SOFT = settle(0.035);

  const spring = (t, omega = 14, zeta = 0.45) => {
    if (t <= 0) return 0;
    if (zeta >= 1) return 1 - (1 + omega * t) * Math.exp(-omega * t);
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
  };
  const wobble = (t, amp, omega = 12, zeta = 0.4) => {
    if (t <= 0) return 0;
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    return amp * Math.exp(-zeta * omega * t) * Math.sin(wd * t);
  };

  // monotone cubic (Fritsch-Carlson) through measured points [[t, v], ...]
  const pchip = (pts) => {
    const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (n === 1) return () => ys[0];
    const h = xs.slice(1).map((x, i) => x - xs[i]);
    const d = h.map((hi, i) => (ys[i + 1] - ys[i]) / hi);
    const m = new Array(n).fill(0);
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
    return (t) => {
      if (t <= xs[0]) return ys[0];
      if (t >= xs[n - 1]) return ys[n - 1];
      let i = 0; while (t > xs[i + 1]) i++;
      const s = (t - xs[i]) / h[i], s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * ys[i] + (s3 - 2 * s2 + s) * h[i] * m[i] + (-2 * s3 + 3 * s2) * ys[i + 1] + (s3 - s2) * h[i] * m[i + 1];
    };
  };

  // deterministic noise (handheld drift, flicker) — seeded by the argument, never by a clock
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise1 = (x, seed = 0) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return lerp(hash(i + seed * 57), hash(i + 1 + seed * 57), u) * 2 - 1;
  };

  const NAMED = {
    LAND, INOUT, EXIT, WHIP, DIVE, MORPH, SWIPE, SETTLE, SETTLE_SOFT, linear, smoothstep, fall,
    easeInQuad, easeInCubic, easeOutQuad, easeOutCubic, easeOutQuart, easeOutQuint, easeOutExpo, easeInExpo,
    easeInOutQuad, easeInOutCubic, easeInOutSine,
  };

  // resolve a curve object from the library transition schema
  const curveFrom = (spec, durS = 1) => {
    const p = spec.params || [];
    switch (spec.type) {
      case 'named': { const c = NAMED[spec.name || '']; if (!c) throw new Error('unknown curve ' + spec.name); return c; }
      case 'bezier': return bezier(p[0], p[1], p[2], p[3]);
      case 'settle': return settle(p[0] != null ? p[0] : 0.08);
      case 'spring': return (u) => spring(u * durS, p[0] != null ? p[0] : 14, p[1] != null ? p[1] : 0.45);
      case 'wobble': return (u) => wobble(u * durS, p[0] != null ? p[0] : 1, p[1] != null ? p[1] : 12, p[2] != null ? p[2] : 0.4);
      case 'linear': return linear;
      case 'expo-out': return easeOutExpo;
      case 'pchip': return pchip(spec.points || [[0, 0], [1, 1]]);
      case 'hold': return () => 0;
      default: throw new Error('unknown curve type ' + spec.type);
    }
  };

  g.Curves = {
    clamp, lerp, prog, linear, easeInQuad, easeInCubic, easeOutQuad, easeOutCubic, easeOutQuart, easeOutQuint,
    easeOutExpo, easeInExpo, easeInOutQuad, easeInOutCubic, easeInOutSine, smoothstep, fall, backOut, bezier,
    LAND, INOUT, EXIT, WHIP, DIVE, MORPH, SWIPE, settle, SETTLE, SETTLE_SOFT, spring, wobble, pchip, hash, noise1,
    NAMED, curveFrom,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.Curves;
})(typeof globalThis !== 'undefined' ? globalThis : this);
