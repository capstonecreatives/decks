/* Poke District · Qatar National Day 2026 — v06: 15 s, 9:16 Reel + 4:5 feed (layout picked from project height).
 * Story: the Qatar flag's 9-point serrated edge sweeps off and leaves the cream QND card behind; the gold embroidered
 * border lands; QND logo + official slogan are revealed; then a Poke District pattern band is stitched out of the gold
 * embroidery across the card and the Poke District logo rises out of it.
 * Material: linen-paper texture, warm moving light, vignette, soft letterpress shadows, embossed border with light
 * sweeps, drifting gold dust in depth, slow camera push (content only: parallax against the paper and border).
 * Official artwork (QND logo, slogan, Poke logo) is used unaltered: only revealed, moved, scaled as a whole, shadowed.
 * Logical canvas 1080 x 1920. Every frame is a pure function of t.
 */
(function () {
  const C = Curves;
  const W = 1080;
  let H = 1920, L = null;
  // two layouts, same story: 9:16 Reel and 4:5 feed post
  const LAYOUTS = {
    916: { CX: 575, LOGO_H: 470, LOGO_TOP: 330, SLOGAN_W: 600, SLOGAN_TOP: 880, EN_Y: 1250, EN_PX: 34,
           END: { k: 0.8, ay: 300 }, BAND: { cy: 1300, h: 116 }, POKE: { w: 262, cy: 1300 } },
    45:  { CX: 585, LOGO_H: 370, LOGO_TOP: 150, SLOGAN_W: 520, SLOGAN_TOP: 585, EN_Y: 900, EN_PX: 31,
           END: { k: 0.74, ay: 110 }, BAND: { cy: 950, h: 104 }, POKE: { w: 226, cy: 950 } },
  };
  // 15 s timeline (seconds)
  const T = { flag: 0.25, flagDur: 1.1, border: 0.7, logo: 1.4, logoDur: 2.0, slogan: 3.3, sloganDur: 2.0, sig: 5.1,
              en: 5.8, rule: 6.25, end: 8.6, endDur: 1.6, band: 9.4, needleDur: 1.6, poke: 11.0, bandSheen: 12.2, total: 15 };
  const CREAM = '#F4F0EC';
  const MAROON = '#8E1537';
  const GOLDBROWN = '#86704D';
  let CX = 575;

  const img = {};
  let BS = 1920 / 4959, PIV = null;
  let LOGO_H, LOGO_TOP, SLOGAN_W, SLOGAN_TOP, EN_Y, END, BAND, POKE, FLAG;
  function layout(h) {
    H = h; L = LAYOUTS[h < 1600 ? 45 : 916];
    CX = L.CX; BS = H / 4959; PIV = { x: 178 * BS, y: (3180 + 205) * BS };
    LOGO_H = L.LOGO_H; LOGO_TOP = L.LOGO_TOP; SLOGAN_W = L.SLOGAN_W; SLOGAN_TOP = L.SLOGAN_TOP; EN_Y = L.EN_Y;
    END = { t0: T.end, dur: T.endDur, k: L.END.k, ay: L.END.ay };
    BAND = { cy: L.BAND.cy, h: L.BAND.h, t0: T.band };
    POKE = { w: L.POKE.w, cy: L.POKE.cy, t0: T.poke };
    FLAG = { t0: T.flag, dur: T.flagDur, e0: 250, e1: 1130, D: 92 * H / 1920 };
  }
  let sigOffsetX = 0;

  // ---------- helpers ----------
  function mulberry(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function canvas(env, key, w, h) {
    const c = env.cache[key] || (env.cache[key] = document.createElement('canvas'));
    const cw = Math.ceil(w), ch = Math.ceil(h);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, cw, ch);
    return [c, x];
  }
  function shadow(ctx, env, a, blur, oy) {
    const s = env.scale; ctx.shadowColor = `rgba(74,22,34,${a})`; ctx.shadowBlur = blur * s; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = oy * s;
  }
  function noShadow(ctx) { ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowOffsetX = 0; }

  // ---------- paper: linen texture (built once), warm drifting light, vignette ----------
  function paperTexture(env) {
    if (env.cache.paper) return env.cache.paper;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), d = x.createImageData(W, H), r = mulberry(18122026);
    const row = new Float32Array(H), col = new Float32Array(W);
    for (let i = 0; i < H; i++) row[i] = r() - 0.5;
    for (let i = 0; i < W; i++) col[i] = r() - 0.5;
    for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
      const v = 0.55 * row[y] + 0.55 * col[X] + 0.7 * (r() - 0.5), i = (y * W + X) * 4;
      const dark = v < 0; d.data[i] = dark ? 92 : 255; d.data[i + 1] = dark ? 70 : 252; d.data[i + 2] = dark ? 48 : 244;
      d.data[i + 3] = Math.min(255, Math.abs(v) * 24);
    }
    x.putImageData(d, 0, 0);
    return (env.cache.paper = c);
  }
  function paper(ctx, t, env) {
    ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(paperTexture(env), 0, 0, W, H);
    const lx = 860 + 70 * Math.sin(t * 0.32), ly = (300 + 90 * Math.sin(t * 0.21 + 1)) * H / 1920;
    let g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 1050);
    g.addColorStop(0, 'rgba(255,252,243,0.62)'); g.addColorStop(0.55, 'rgba(255,250,240,0.18)'); g.addColorStop(1, 'rgba(255,250,240,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(600, H * 0.47, 520 * H / 1920, 600, H * 0.47, 1350 * H / 1920);
    g.addColorStop(0, 'rgba(110,80,52,0)'); g.addColorStop(1, 'rgba(110,80,52,0.16)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // ---------- gold dust drifting in depth ----------
  const DUST = (() => { const r = mulberry(1812); return Array.from({ length: 30 }, () => ({
    x: 190 + r() * 860, y: r() * 1920, v: 6 + r() * 16, z: 0.25 + r() * 0.75, ph: r() * 6.28, sw: 8 + r() * 22 })); })();
  function dust(ctx, t) {
    const f = C.easeOutCubic(C.prog(t, 1.2, 1.6)); if (f <= 0) return;
    ctx.save();
    for (const p of DUST) {
      const y = ((p.y - t * p.v * p.z) % H + H) % H, x = p.x + Math.sin(t * 0.5 + p.ph) * p.sw;
      const tw = 0.55 + 0.45 * Math.sin(t * (1.1 + p.z) + p.ph * 3), a = f * tw * (0.12 + 0.36 * p.z), rad = 1.2 + 4.2 * p.z;
      const R = rad * (p.z < 0.5 ? 3.2 : 1.8);
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(214,182,112,${a})`); g.addColorStop(0.45, `rgba(200,164,96,${a * 0.55})`); g.addColorStop(1, 'rgba(200,164,96,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- hero: the flag's serrated edge sweeps off, leaving the cream card ----------
  function flagEdge(t) { return C.lerp(FLAG.e0, FLAG.e1, C.EXIT(C.prog(t, FLAG.t0, FLAG.dur))); }
  function flagPath(ctx, E, t) {
    const th = H / 9, wob = (y) => 6 * Math.sin(y / 240 - t * 2.4);
    ctx.beginPath(); ctx.moveTo(W + 400, -10); ctx.lineTo(E + wob(0), -10);
    for (let i = 0; i < 9; i++) {
      const y0 = i * th, ym = y0 + th / 2, y1 = y0 + th;
      ctx.lineTo(E + FLAG.D + wob(ym), ym); ctx.lineTo(E + wob(y1), y1);
    }
    ctx.lineTo(E + wob(H), H + 10); ctx.lineTo(W + 400, H + 10); ctx.closePath();
  }
  function flag(ctx, t, env) {
    if (t > FLAG.t0 + FLAG.dur + 0.05) return;
    const E = flagEdge(t), wa = 1 - C.easeOutCubic(C.prog(t, FLAG.t0 + 0.15, 0.8));
    if (wa > 0.001) {                                         // the flag's white hoist band turns into the cream card
      ctx.save(); ctx.fillStyle = `rgba(255,255,255,${wa * 0.9})`; ctx.fillRect(0, 0, Math.min(W, E + FLAG.D + 20), H); ctx.restore();
    }
    const z = 1 + 0.06 * (1 - C.easeOutCubic(C.prog(t, 0, 1.4)));          // slight settle-out zoom on the flag cloth
    ctx.save(); ctx.translate(540, H / 2); ctx.scale(z, z); ctx.translate(-540, -H / 2);
    const N = 7, sh = 0.5 / 30;                                   // motion blur: trailing edge over a half-frame shutter
    for (let k = N; k >= 1; k--) {
      const Ek = flagEdge(t - sh * k / N); if (Math.abs(Ek - E) < 0.5) continue;
      ctx.save(); ctx.globalAlpha = 0.16; flagPath(ctx, Ek, t); ctx.fillStyle = MAROON; ctx.fill(); ctx.restore();
    }
    ctx.save(); shadow(ctx, env, 0.38, 46, 0); ctx.shadowOffsetX = -14 * env.scale;
    flagPath(ctx, E, t); ctx.fillStyle = MAROON; ctx.fill(); noShadow(ctx);
    ctx.clip();                                                   // cloth folds travelling with the wind
    const g = ctx.createLinearGradient(E, 0, W + 200, 0);
    for (let i = 0; i <= 16; i++) { const v = Math.sin(i * 1.35 - t * 3.4) * 0.5 + Math.sin(i * 0.6 + t * 1.3) * 0.5;
      g.addColorStop(i / 16, v > 0 ? `rgba(255,220,225,${0.10 * v})` : `rgba(30,0,8,${-0.22 * v})`); }
    ctx.fillStyle = g; ctx.fillRect(E - 10, -10, W + 600, H + 20);
    ctx.restore();
    ctx.restore();
  }

  // ---------- gold embroidered border ----------
  function border(ctx, t, env) {
    const dx = -300 * (1 - C.LAND(C.prog(t, T.border, 1.05)));
    const bw = img.band.width * BS;
    ctx.save(); ctx.translate(dx, 0);
    let g = ctx.createLinearGradient(bw - 6, 0, bw + 46, 0);     // the raised border casts onto the paper
    g.addColorStop(0, 'rgba(70,48,24,0.26)'); g.addColorStop(1, 'rgba(70,48,24,0)');
    ctx.fillStyle = g; ctx.fillRect(bw - 6, 0, 52, H);
    ctx.drawImage(img.band, 0, 0, bw, H);
    for (const [t0, d, amp] of [[1.55, 1.7, 0.7], [7.3, 1.8, 0.5], [11.7, 1.8, 0.75]]) {   // light sweeps down the embroidery
      const sp = C.prog(t, t0, d); if (sp <= 0 || sp >= 1) continue;
      const y = C.lerp(-320, H + 320, C.easeInOutSine(sp)), a = Math.sin(Math.PI * sp) * amp;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, bw - 4, H); ctx.clip();
      g = ctx.createLinearGradient(0, y - 260, 0, y + 260);
      g.addColorStop(0, 'rgba(255,246,215,0)'); g.addColorStop(0.5, `rgba(255,246,215,${a})`); g.addColorStop(1, 'rgba(255,246,215,0)');
      ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = g; ctx.fillRect(0, y - 260, bw, 520);
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.35; ctx.fillRect(0, y - 260, bw, 520);
      ctx.restore();
    }
    const tt = Math.max(0, t - 0.9), om = 3.3, ze = 0.2, wd = om * Math.sqrt(1 - ze * ze);
    const swing = 0.2 * Math.exp(-ze * om * tt) * Math.cos(wd * tt) + 0.018 * Math.sin(1.25 * t + 0.6);
    ctx.translate(PIV.x, PIV.y); ctx.rotate(swing);
    shadow(ctx, env, 0.22, 10, 6);
    ctx.drawImage(img.tassel, 178 * BS - PIV.x, 3180 * BS - PIV.y, img.tassel.width * BS, img.tassel.height * BS);
    noShadow(ctx); ctx.restore();
  }

  // ---------- QND logo, slogan, English line ----------
  function qndLogo(ctx, t, env) {
    const t0 = T.logo, p = C.prog(t, t0, T.logoDur); if (p <= 0) return;
    const s = env.scale, im = img.logo, h = LOGO_H, w = h * im.width / im.height;
    const [c, x] = canvas(env, 'logoMask', w * s, h * s);
    x.drawImage(im, 0, 0, w * s, h * s);
    const feather = 140 * s, edge = C.lerp(h * s, -feather, C.INOUT(p));
    const g = x.createLinearGradient(0, edge, 0, edge + feather);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    const dy = (1 - C.SETTLE_SOFT(C.prog(t, t0, T.logoDur - 0.1))) * 46;
    ctx.save(); shadow(ctx, env, 0.2, 18, 8);
    ctx.translate(CX - w / 2, LOGO_TOP + dy); ctx.scale(1 / s, 1 / s); ctx.drawImage(c, 0, 0); ctx.restore();
  }

  function slogan(ctx, t, env) {
    const s = env.scale, w = SLOGAN_W, k = w / img.sloganFull.width, t0 = T.slogan;
    const h = img.slogan.height * k, fullH = img.sloganFull.height * k;
    const drift = -Math.max(0, t - t0) * 1.5;
    const p = C.prog(t, t0, T.sloganDur);
    if (p > 0) {
      const mw = img.slogan.width * k;
      const [c, x] = canvas(env, 'sloganMask', mw * s, h * s);
      x.drawImage(img.slogan, 0, 0, mw * s, h * s);
      const feather = 170 * s, edge = C.lerp(mw * s, -feather, C.easeInOutSine(p));
      const g = x.createLinearGradient(edge, 0, edge + feather, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      ctx.save(); shadow(ctx, env, 0.2, 14, 6);
      ctx.translate(CX - w / 2, SLOGAN_TOP + drift); ctx.scale(1 / s, 1 / s); ctx.drawImage(c, 0, 0); ctx.restore();
    }
    const ts = T.sig, q = C.prog(t, ts, 0.8), a = C.easeOutCubic(C.prog(t, ts, 0.5));
    if (a > 0.001) {
      const sw = img.signature.width * k, sh = img.signature.height * k;
      const sx = CX - w / 2 + sigOffsetX * k, sy = SLOGAN_TOP + fullH - sh;
      const dy = (1 - C.SETTLE_SOFT(q)) * 22 + drift, blur = (1 - C.easeOutCubic(C.prog(t, ts, 0.5))) * 8;
      ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
      ctx.drawImage(img.signature, sx, sy + dy, sw, sh); ctx.restore();
    }
  }

  function english(ctx, t, env) {
    const words = ['HAPPY', 'QATAR', 'NATIONAL', 'DAY'];
    ctx.save(); ctx.direction = 'ltr'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.font = `600 ${L.EN_PX}px "PlexAr"`; if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
    const sp = 16, ws = words.map((w) => ctx.measureText(w).width), tot = ws.reduce((a, b) => a + b, 0) + sp * 3;
    let x = CX - tot / 2;
    words.forEach((w, i) => {
      const t0 = T.en + i * 0.09, p = C.prog(t, t0, 0.75), a = C.easeOutCubic(C.prog(t, t0, 0.4));
      const dy = (1 - C.SETTLE_SOFT(p)) * 34, blur = (1 - C.easeOutCubic(C.prog(t, t0, 0.45))) * 9;
      if (a > 0.001) { ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
        shadow(ctx, env, 0.14, 6, 3); ctx.fillStyle = GOLDBROWN; ctx.fillText(w, x, EN_Y + dy); ctx.restore(); }
      x += ws[i] + sp;
    });
    const r = C.easeOutCubic(C.prog(t, T.rule, 0.9));
    if (r > 0) { ctx.strokeStyle = '#BC9653'; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(CX - 60 * r, EN_Y + L.EN_PX); ctx.lineTo(CX + 60 * r, EN_Y + L.EN_PX); ctx.stroke(); }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();
  }

  // ---------- Poke tie-in: brand pattern band stitched in gold out of the border ----------
  function goldPattern(env) {
    const s = env.scale, key = 'goldPat' + s;
    if (env.cache[key]) return env.cache[key];
    const ph = BAND.h - 26, k = ph / img.pattern.height, pw = Math.ceil(img.pattern.width * k);
    const c = document.createElement('canvas'); c.width = Math.ceil(pw * s); c.height = Math.ceil(ph * s);
    const x = c.getContext('2d');
    x.drawImage(img.pattern, 0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-in';
    const g = x.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, '#DCC184'); g.addColorStop(0.5, '#BC9653'); g.addColorStop(1, '#9C7A43');
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-atop';                 // satin-stitch threads
    x.lineWidth = 1.1 * s;
    for (let i = -c.height, n = 0; i < c.width; i += 3.2 * s, n++) {
      x.strokeStyle = (n & 1) ? 'rgba(255,240,200,0.30)' : 'rgba(90,62,26,0.22)';
      x.beginPath(); x.moveTo(i, c.height); x.lineTo(i + c.height * 0.55, 0); x.stroke();
    }
    return (env.cache[key] = { c, pw, ph });
  }
  function pokeBand(ctx, t, env) {
    if (t < BAND.t0) return;
    const s = env.scale, bx = img.band.width * BS - 40, top = BAND.cy - BAND.h / 2, bot = BAND.cy + BAND.h / 2;
    const rl = C.INOUT(C.prog(t, BAND.t0, 1.1)), xr = C.lerp(bx, W + 40, rl);
    ctx.save(); shadow(ctx, env, 0.18, 3, 1.5);                   // two couched gold threads lead the way
    ctx.strokeStyle = '#BC9653'; ctx.lineWidth = 2.6;
    for (const y of [top + 2, bot - 2]) { ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(xr, y); ctx.stroke(); }
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(188,150,83,0.7)';
    for (const y of [top + 7, bot - 7]) { ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(xr, y); ctx.stroke(); }
    ctx.restore();
    const ps = C.prog(t, BAND.t0 + 0.2, T.needleDur); if (ps <= 0) return;
    const nx = C.lerp(bx - 60, W + 120, C.easeInOutSine(ps));   // the needle's position
    const gp = goldPattern(env), off = -((t - BAND.t0) * 9);     // pattern creeps slowly, like fabric pulled through
    const bwid = W + 60 - bx;
    const [c, x] = canvas(env, 'bandMask', bwid * s, gp.ph * s);
    x.drawImage(gp.c, (off - 120) * s, 0);
    const fe = 70 * s, edge = (nx - bx) * s;
    const g = x.createLinearGradient(edge - fe, 0, edge, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    ctx.save(); shadow(ctx, env, 0.3, 4, 2.5);
    ctx.translate(bx, BAND.cy - gp.ph / 2); ctx.scale(1 / s, 1 / s); ctx.drawImage(c, 0, 0); ctx.restore();
    const na = Math.sin(Math.PI * Math.min(1, ps * 1.05));        // needle glint
    if (na > 0.01 && nx < W + 40) {
      const r = ctx.createRadialGradient(nx, BAND.cy, 0, nx, BAND.cy, 90);
      r.addColorStop(0, `rgba(255,244,210,${0.85 * na})`); r.addColorStop(0.25, `rgba(240,210,140,${0.35 * na})`); r.addColorStop(1, 'rgba(240,210,140,0)');
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = r; ctx.fillRect(nx - 90, BAND.cy - 90, 180, 180); ctx.restore();
    }
    const sp = C.prog(t, T.bandSheen, 1.4);                               // closing light sweep along the band
    if (sp > 0 && sp < 1) {
      const lx = C.lerp(bx - 200, W + 200, C.easeInOutSine(sp)), a = Math.sin(Math.PI * sp) * 0.55;
      ctx.save(); ctx.beginPath(); ctx.rect(bx, top, W + 60 - bx, BAND.h); ctx.clip();
      const lg = ctx.createLinearGradient(lx - 160, 0, lx + 160, 0);
      lg.addColorStop(0, 'rgba(255,244,210,0)'); lg.addColorStop(0.5, `rgba(255,244,210,${a})`); lg.addColorStop(1, 'rgba(255,244,210,0)');
      ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = lg; ctx.fillRect(lx - 160, top, 320, BAND.h); ctx.restore();
    }
  }

  function pokeLogo(ctx, t, env) {
    const p = C.prog(t, POKE.t0, 0.95), a = C.easeOutCubic(C.prog(t, POKE.t0, 0.45));
    if (a <= 0.001) return;
    const lift = C.SETTLE_SOFT(p), sc = C.lerp(0.93, 1, lift);
    const w = POKE.w * sc, h = w * img.poke.height / img.poke.width;
    const dy = (1 - lift) * 60 - Math.max(0, t - POKE.t0) * 1.2;
    const blur = (1 - C.easeOutCubic(C.prog(t, POKE.t0, 0.5))) * 14;
    ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
    const s = env.scale; ctx.shadowColor = `rgba(0,40,62,${0.32 * lift})`; ctx.shadowBlur = (8 + 26 * lift) * s; ctx.shadowOffsetY = (3 + 13 * lift) * s;
    ctx.drawImage(img.poke, CX - w / 2, POKE.cy - h / 2 + dy, w, h); ctx.restore();
  }

  const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('missing ' + src)); im.src = src; });

  Director.scene({
    async setup(env) {
      [img.band, img.tassel, img.logo, img.slogan, img.sloganFull, img.signature, img.poke, img.pattern] = await Promise.all([
        load('img/qnd_border_band.png'), load('img/qnd_border_tassel.png'), load('img/qnd_logo_maroon.png'),
        load('img/qnd_slogan_maroon.png'), load('img/qnd_slogan_full_maroon.png'), load('img/qnd_slogan_signature_maroon.png'),
        load('img/poke_logo_petrol.png'), load('img/poke_pattern_row.png')]);
      sigOffsetX = env.project.signature_offset_x || 0;
      layout(env.project.height);
    },
    draw(ctx, t, env) {
      const s = env.scale;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      paper(ctx, t, env);
      const cam = 1 + 0.025 * C.easeInOutSine(C.prog(t, 0, T.total)) + 0.02 * C.easeInOutSine(C.prog(t, T.band - 0.1, T.total - T.band + 0.1));
      const e = C.INOUT(C.prog(t, END.t0, END.dur)), k = C.lerp(1, END.k, e);
      ctx.save();
      ctx.translate(CX, H / 2); ctx.scale(cam, cam); ctx.translate(-CX, -H / 2);
      ctx.save(); ctx.translate(CX, END.ay); ctx.scale(k, k); ctx.translate(-CX, -END.ay);
      qndLogo(ctx, t, env); slogan(ctx, t, env); english(ctx, t, env);
      ctx.restore();
      pokeBand(ctx, t, env);
      pokeLogo(ctx, t, env);
      dust(ctx, t);
      ctx.restore();
      ctx.setTransform(s, 0, 0, s, 0, 0);
      flag(ctx, t, env);
      border(ctx, t, env);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1; noShadow(ctx);
    },
  });
})();
