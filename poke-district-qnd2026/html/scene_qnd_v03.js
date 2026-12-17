/* Poke District · Qatar National Day 2026 — official QND look (client confirmed QND logo permission).
 * Built on the QND 2026 social template: cream canvas, gold embroidered border with tassel on the left, maroon QND logo
 * and the official slogan «أنتم ذخر الوطن». The Poke District logo joins on the end card.
 * Logical canvas 1080 x 1920. Every frame is a pure function of t. Official artwork is used unaltered (no recolour,
 * no distortion, no separated elements in the end state); animation only reveals or moves each artwork as a whole.
 */
(function () {
  const C = Curves;
  const W = 1080, H = 1920;
  const CREAM = '#F4F0EC';               // measured from the guide's own canvas
  const GOLDBROWN = '#86704D';
  const CX = 575;                        // content column centre (right of the border, inside the 930 px safe edge)

  const img = {};
  const BS = 1920 / 4959;                // border artwork scale (600 dpi render -> 1920 px tall)
  const PIV = { x: 178 * BS, y: (3180 + 205) * BS };   // tassel attachment point on the band

  const LOGO_H = 470, LOGO_TOP = 330;
  const SLOGAN_W = 600, SLOGAN_TOP = 880;
  const EN_Y = 1250;
  const END = { t0: 6.9, dur: 1.55, k: 0.8, ay: 300 };   // QND group scales to 0.8 about (CX, 300)
  const POKE = { w: 262, cy: 1300, t0: 7.75 };
  let sigOffsetX = 0;

  function mask(env, key, w, h) {
    const c = env.cache[key] || (env.cache[key] = document.createElement('canvas'));
    const cw = Math.ceil(w), ch = Math.ceil(h);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, cw, ch);
    return [c, x];
  }

  function border(ctx, t) {
    const dx = -150 * (1 - C.LAND(C.prog(t, 0, 0.95)));   // slides in from the left edge, moving from frame 0
    ctx.save(); ctx.translate(dx, 0);
    ctx.drawImage(img.band, 0, 0, img.band.width * BS, H);
    const sp = C.prog(t, 8.7, 1.8);                          // one soft sheen down the embroidery on the end card
    if (sp > 0 && sp < 1) {
      const y = C.lerp(-300, H + 300, C.easeInOutSine(sp)), a = Math.sin(Math.PI * sp) * 0.55;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 126, H); ctx.clip();
      const g = ctx.createLinearGradient(0, y - 220, 0, y + 220);
      g.addColorStop(0, 'rgba(255,248,225,0)'); g.addColorStop(0.5, `rgba(255,248,225,${a})`); g.addColorStop(1, 'rgba(255,248,225,0)');
      ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = g; ctx.fillRect(0, y - 220, 126, 440);
      ctx.restore();
    }
    // tassel: damped pendulum kicked by the slide-in, then a faint idle sway that never stops
    const tt = Math.max(0, t - 0.15), om = 3.3, ze = 0.2, wd = om * Math.sqrt(1 - ze * ze);
    const swing = 0.2 * Math.exp(-ze * om * tt) * Math.cos(wd * tt) + 0.018 * Math.sin(1.25 * t + 0.6);
    ctx.translate(PIV.x, PIV.y); ctx.rotate(swing);
    ctx.drawImage(img.tassel, 178 * BS - PIV.x, 3180 * BS - PIV.y, img.tassel.width * BS, img.tassel.height * BS);
    ctx.restore();
  }

  // QND logo rises with a bottom-to-top reveal: the hands come first, the flag is raised last
  function qndLogo(ctx, t, env) {
    const p = C.prog(t, 0.55, 1.7); if (p <= 0) return;
    const s = env.scale, im = img.logo, h = LOGO_H, w = h * im.width / im.height;
    const [c, x] = mask(env, 'logoMask', w * s, h * s);
    x.drawImage(im, 0, 0, w * s, h * s);
    const feather = 140 * s, edge = C.lerp(h * s, -feather, C.INOUT(p));
    const g = x.createLinearGradient(0, edge, 0, edge + feather);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    const dy = (1 - C.SETTLE_SOFT(C.prog(t, 0.55, 1.6))) * 46;
    ctx.save(); ctx.translate(CX - w / 2, LOGO_TOP + dy); ctx.scale(1 / s, 1 / s); ctx.drawImage(c, 0, 0); ctx.restore();
  }

  // slogan written in right-to-left with a soft edge, then the signature settles under it
  function slogan(ctx, t, env) {
    const s = env.scale, w = SLOGAN_W, k = w / img.sloganFull.width;
    const h = img.slogan.height * k, fullH = img.sloganFull.height * k;
    const drift = -Math.max(0, t - 2.25) * 1.5;
    const p = C.prog(t, 2.25, 1.75);
    if (p > 0) {
      const mw = img.slogan.width * k;
      const [c, x] = mask(env, 'sloganMask', mw * s, h * s);
      x.drawImage(img.slogan, 0, 0, mw * s, h * s);
      const feather = 170 * s, edge = C.lerp(mw * s, -feather, C.easeInOutSine(p));
      const g = x.createLinearGradient(edge, 0, edge + feather, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      ctx.save(); ctx.translate(CX - w / 2, SLOGAN_TOP + drift); ctx.scale(1 / s, 1 / s); ctx.drawImage(c, 0, 0); ctx.restore();
    }
    const q = C.prog(t, 3.75, 0.8), a = C.easeOutCubic(C.prog(t, 3.75, 0.5));
    if (a > 0.001) {
      const sw = img.signature.width * k, sh = img.signature.height * k;
      const sx = CX - w / 2 + sigOffsetX * k, sy = SLOGAN_TOP + fullH - sh;
      const dy = (1 - C.SETTLE_SOFT(q)) * 22 + drift, blur = (1 - C.easeOutCubic(C.prog(t, 3.75, 0.5))) * 8;
      ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
      ctx.drawImage(img.signature, sx, sy + dy, sw, sh); ctx.restore();
    }
  }

  // English line — Bahij TheSans substitute: IBM Plex Sans Arabic (humanist Latin included)
  function english(ctx, t) {
    const words = ['HAPPY', 'QATAR', 'NATIONAL', 'DAY'];
    ctx.save(); ctx.direction = 'ltr'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.font = `600 34px "PlexAr"`; if ("letterSpacing" in ctx) ctx.letterSpacing = "5px";
    const sp = 16, ws = words.map((w) => ctx.measureText(w).width), tot = ws.reduce((a, b) => a + b, 0) + sp * 3;
    let x = CX - tot / 2;
    words.forEach((w, i) => {
      const t0 = 4.35 + i * 0.09, p = C.prog(t, t0, 0.75), a = C.easeOutCubic(C.prog(t, t0, 0.4));
      const dy = (1 - C.SETTLE_SOFT(p)) * 34, blur = (1 - C.easeOutCubic(C.prog(t, t0, 0.45))) * 9;
      if (a > 0.001) { ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
        ctx.fillStyle = GOLDBROWN; ctx.fillText(w, x, EN_Y + dy); ctx.restore(); }
      x += ws[i] + sp;
    });
    const r = C.easeOutCubic(C.prog(t, 4.75, 0.9));
    if (r > 0) { ctx.strokeStyle = '#BC9653'; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(CX - 60 * r, EN_Y + 34); ctx.lineTo(CX + 60 * r, EN_Y + 34); ctx.stroke(); }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();
  }

  function pokeLogo(ctx, t) {
    const p = C.prog(t, POKE.t0, 0.9), a = C.easeOutCubic(C.prog(t, POKE.t0, 0.45));
    if (a <= 0.001) return;
    const w = POKE.w, h = w * img.poke.height / img.poke.width;
    const dy = (1 - C.SETTLE_SOFT(p)) * 70 - Math.max(0, t - POKE.t0) * 1.2;
    const blur = (1 - C.easeOutCubic(C.prog(t, POKE.t0, 0.5))) * 14;
    ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
    ctx.drawImage(img.poke, CX - w / 2, POKE.cy - h / 2 + dy, w, h); ctx.restore();
  }

  const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('missing ' + src)); im.src = src; });

  Director.scene({
    async setup(env) {
      [img.band, img.tassel, img.logo, img.slogan, img.sloganFull, img.signature, img.poke] = await Promise.all([
        load('img/qnd_border_band.png'), load('img/qnd_border_tassel.png'), load('img/qnd_logo_maroon.png'),
        load('img/qnd_slogan_maroon.png'), load('img/qnd_slogan_full_maroon.png'), load('img/qnd_slogan_signature_maroon.png'),
        load('img/poke_logo_petrol.png')]);
      sigOffsetX = env.project.signature_offset_x || 0;
    },
    draw(ctx, t, env) {
      const s = env.scale;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H);
      const cam = 1 + 0.025 * C.easeInOutSine(C.prog(t, 0, 12)) + 0.02 * C.easeInOutSine(C.prog(t, 7.6, 4.4));     // slow continuous push on the content column
      const e = C.INOUT(C.prog(t, END.t0, END.dur)), k = C.lerp(1, END.k, e);
      ctx.save();
      ctx.translate(CX, 960); ctx.scale(cam, cam); ctx.translate(-CX, -960);
      ctx.save(); ctx.translate(CX, END.ay); ctx.scale(k, k); ctx.translate(-CX, -END.ay);
      qndLogo(ctx, t, env); slogan(ctx, t, env); english(ctx, t);
      ctx.restore();
      pokeLogo(ctx, t);
      ctx.restore();
      ctx.setTransform(s, 0, 0, s, 0, 0);
      border(ctx, t);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1;
    },
  });
})();
