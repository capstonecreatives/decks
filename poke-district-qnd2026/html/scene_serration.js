/* Poke District · Qatar National Day 2026 — Direction A "The Serration".
 * One white 9-point serrated edge (Qatar flag) -> Poke Polynesian pattern band -> square frame around the logo.
 * Logical canvas 1080 x 1920. Every frame is a pure function of t. Look = ?look=A (Qatar canvas) | ?look=B (Poke canvas).
 */
(function () {
  const C = Curves;
  const W = 1080, H = 1920;
  const LOOK = (new URLSearchParams(location.search).get('look') || 'A').toUpperCase();

  const PAL = {
    maroon: '#8E1537', white: '#FFFFFF', cream: '#F2EEEA', gold: '#BC9653', goldBrown: '#86704D',
    petrol: '#006597', petrolDeep: '#00466A', salmon: '#F7AA9E', aqua: '#78CCD0',
  };
  const LOOKS = {
    A: { canvas: [PAL.cream, '#E9E2D8'], stroke: PAL.maroon, tiles: [PAL.petrol, PAL.maroon], tileInk: PAL.cream,
         rule: PAL.gold, ar: PAL.maroon, en: PAL.petrol, date: PAL.goldBrown, logo: 'petrol', thread: true, glint: '#FFF4D6' },
    B: { canvas: [PAL.petrol, PAL.petrolDeep], stroke: PAL.white, tiles: [PAL.white, PAL.aqua, PAL.salmon], tileInk: PAL.petrol,
         rule: PAL.gold, ar: PAL.white, en: PAL.aqua, date: PAL.gold, logo: 'white', thread: false, glint: '#FFFFFF' },
  };
  const L = LOOKS[LOOK] || LOOKS.A;

  // ---------- geometry ----------
  const CELL = 75;                         // pattern tile size
  const SQ = { x0: 257.5, y0: 737.5, side: 7 * CELL };   // tile-centre path of the square frame (outer 220..820)
  const CX = SQ.x0 + SQ.side / 2, CY = SQ.y0 + SQ.side / 2; // 520, 1000
  const NT = 28;                           // tiles around the square
  const FLAG = { bx: 300, d: 132, n: 9, y0: -40, y1: 1960 };  // vertical serration: base x, tooth depth, 9 points

  // timing (s)
  const T = { draw0: 0.0, draw1: 1.75, distill0: 1.75, distill1: 2.35, morph0: 2.25, morph1: 3.4, reveal0: 2.55, reveal1: 3.45,
              tiles0: 3.3, ar0: 3.55, wrap0: 5.15, logo0: 6.25, en0: 6.85, date0: 7.15, end: 12.0 };

  let logoImg = null;

  // ---------- helpers ----------
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const mixHex = (a, b, u) => {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ch = (s) => Math.round(C.lerp((pa >> s) & 255, (pb >> s) & 255, u));
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  };

  // serration points in local coords: vertical line from y0..y1, teeth pointing +x
  function serrationPts(y0, y1, bx, d, n) {
    const pts = [], h = (y1 - y0) / n;
    pts.push([bx, y0]);
    for (let i = 0; i < n; i++) { pts.push([bx + d, y0 + h * (i + 0.5)]); pts.push([bx, y0 + h * (i + 1)]); }
    return pts;
  }
  function polyUpTo(pts, yLimit) {
    // polyline truncated at y = yLimit (pts monotone in y)
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (y1 <= yLimit) { out.push(pts[i]); continue; }
      if (y0 < yLimit) { const u = (yLimit - y0) / (y1 - y0); out.push([C.lerp(x0, x1, u), yLimit]); }
      break;
    }
    return out;
  }

  // ---------- Polynesian-style tile motifs (Poke District brand patterns, geometric) ----------
  function motif(ctx, kind, s, ink) {
    // draws inside a square [-s/2, s/2], ink colour
    const h = s / 2, m = s * 0.16;
    ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = s * 0.07; ctx.lineJoin = 'miter';
    ctx.beginPath();
    switch (kind % 6) {
      case 0: { // stacked triangles (shark teeth)
        const n = 3, w = (s - 2 * m) / n;
        for (let i = 0; i < n; i++) { const x = -h + m + i * w; ctx.moveTo(x, h - m); ctx.lineTo(x + w / 2, -h + m); ctx.lineTo(x + w, h - m); }
        ctx.closePath(); ctx.fill(); break;
      }
      case 1: { // diamond in diamond
        const r = h - m;
        ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); const q = r * 0.42; ctx.moveTo(0, -q); ctx.lineTo(q, 0); ctx.lineTo(0, q); ctx.lineTo(-q, 0); ctx.closePath(); ctx.fill();
        break;
      }
      case 2: { // double wave
        for (let r = 0; r < 2; r++) {
          const y = -s * 0.12 + r * s * 0.26; ctx.moveTo(-h + m, y);
          for (let k = 0; k <= 16; k++) { const x = -h + m + (s - 2 * m) * k / 16; ctx.lineTo(x, y - Math.sin(k / 16 * Math.PI * 3) * s * 0.07); }
        }
        ctx.stroke(); break;
      }
      case 3: { // spiral key (Greek-key like hook)
        const r = h - m;
        ctx.moveTo(-r, r); ctx.lineTo(-r, -r); ctx.lineTo(r, -r); ctx.lineTo(r, r * 0.45); ctx.lineTo(-r * 0.35, r * 0.45);
        ctx.lineTo(-r * 0.35, -r * 0.3); ctx.lineTo(r * 0.3, -r * 0.3);
        ctx.stroke(); break;
      }
      case 4: { // hourglass / bow-tie
        const r = h - m;
        ctx.moveTo(-r, -r); ctx.lineTo(r, -r); ctx.lineTo(-r, r); ctx.lineTo(r, r); ctx.closePath(); ctx.fill(); break;
      }
      case 5: { // chevrons
        for (let r = 0; r < 3; r++) { const y = -h + m + r * (s - 2 * m) / 2.6; ctx.moveTo(-h + m, y + s * 0.12); ctx.lineTo(0, y); ctx.lineTo(h - m, y + s * 0.12); }
        ctx.stroke(); break;
      }
    }
  }
  function tile(ctx, k, x, y, rot, scale, alpha) {
    if (scale <= 0.001 || alpha <= 0.001) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale); ctx.globalAlpha *= alpha;
    const bg = L.tiles[k % L.tiles.length];
    ctx.fillStyle = bg; ctx.fillRect(-CELL / 2 + 2, -CELL / 2 + 2, CELL - 4, CELL - 4);
    motif(ctx, (k * 5 + 1) % 6, CELL - 10, L.tileInk);
    ctx.restore();
  }
  // square perimeter (tile centre path), clockwise from top-left corner. returns [x, y, angle]
  function perim(s) {
    const S = SQ.side; s = ((s % (4 * S)) + 4 * S) % (4 * S);
    if (s < S) return [SQ.x0 + s, SQ.y0, 0];
    if (s < 2 * S) return [SQ.x0 + S, SQ.y0 + (s - S), Math.PI / 2];
    if (s < 3 * S) return [SQ.x0 + S - (s - 2 * S), SQ.y0 + S, Math.PI];
    return [SQ.x0, SQ.y0 + S - (s - 3 * S), 1.5 * Math.PI];
  }

  // ---------- text ----------
  const AR_WORDS = ['كل', 'عام', 'وقطر', 'بخير'];
  function arabicHeadline(ctx, t) {
    const fam = LOOK === 'A' ? '"Ruqaa"' : '"PlexAr"';
    const px = LOOK === 'A' ? 150 : 118, wt = 700;
    ctx.font = `${wt} ${px}px ${fam}`; ctx.textBaseline = 'alphabetic'; ctx.direction = 'rtl'; ctx.textAlign = 'right';
    const space = px * 0.28, widths = AR_WORDS.map((w) => ctx.measureText(w).width);
    let total = widths.reduce((a, b) => a + b, 0) + space * (AR_WORDS.length - 1);
    const fit = Math.min(1, 660 / total);           // stay inside the 9:16 safe zone (x 120..930)
    ctx.save(); ctx.translate(CX, 600); ctx.scale(fit, fit); ctx.translate(-CX, -600);
    let x = CX + total / 2; const yBase = 600;
    AR_WORDS.forEach((w, i) => {
      const p = C.prog(t, T.ar0 + i * 0.09, 0.75);            // 2-4 f stagger at 30 fps-equivalent, right-to-left order
      const e = C.SETTLE_SOFT(p), a = C.easeOutCubic(C.prog(t, T.ar0 + i * 0.09, 0.4));
      const blur = (1 - C.easeOutCubic(C.prog(t, T.ar0 + i * 0.09, 0.45))) * 14;
      const dy = (1 - e) * 70 - Math.max(0, t - T.ar0 - 1) * 1.2;  // rise, then a slow creep upward
      if (a > 0.001) {
        ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
        ctx.fillStyle = L.ar; ctx.fillText(w, x, yBase + dy); ctx.restore();
      }
      x -= widths[i] + space;
    });
    ctx.restore();
  }
  function englishLines(ctx, t) {
    ctx.direction = 'ltr'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const words = ['HAPPY', 'QATAR', 'NATIONAL', 'DAY'];
    ctx.font = `800 46px "Inter Tight"`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    const sp = 16, ws = words.map((w) => ctx.measureText(w).width), tot = ws.reduce((a, b) => a + b, 0) + sp * 3;
    let x = CX - tot / 2;
    words.forEach((w, i) => {
      const t0 = T.en0 + i * 0.08, p = C.prog(t, t0, 0.7), a = C.easeOutCubic(C.prog(t, t0, 0.35));
      const dy = (1 - C.SETTLE_SOFT(p)) * 46, blur = (1 - C.easeOutCubic(C.prog(t, t0, 0.4))) * 10;
      if (a > 0.001) { ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
        ctx.textAlign = 'left'; ctx.fillStyle = L.en; ctx.fillText(w, x, 1408 + dy); ctx.restore(); }
      x += ws[i] + sp;
    });
    // date line: EN left of the dot, AR right
    const p = C.prog(t, T.date0, 0.8), a = C.easeOutCubic(C.prog(t, T.date0, 0.45));
    if (a > 0.001) {
      ctx.save(); ctx.globalAlpha = a; const dy = (1 - C.SETTLE_SOFT(p)) * 30;
      ctx.fillStyle = L.date;
      ctx.font = `600 34px "Inter Tight"`; if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
      ctx.textAlign = 'right'; ctx.fillText('18 DECEMBER', CX - 26, 1478 + dy);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      ctx.beginPath(); ctx.arc(CX, 1466 + dy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.font = `600 38px "PlexAr"`; ctx.direction = 'rtl'; ctx.textAlign = 'left';
      ctx.fillText('١٨ ديسمبر', CX + 26, 1480 + dy);
      ctx.restore();
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  // ---------- scene parts ----------
  function background(ctx, t) {
    // maroon field, then the canvas colour opens as a circle from the band centre
    ctx.fillStyle = PAL.maroon; ctx.fillRect(0, 0, W, H);
    const r = C.lerp(0, 2300, C.INOUT(C.prog(t, T.reveal0, T.reveal1 - T.reveal0)));
    if (r > 0.5) {
      ctx.save(); ctx.beginPath(); ctx.arc(CX, SQ.y0, r, 0, Math.PI * 2); ctx.clip();
      const g = ctx.createRadialGradient(CX, 980, 80, CX, 980, 1400);
      g.addColorStop(0, L.canvas[0]); g.addColorStop(1, L.canvas[1]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function flagWhite(ctx, t) {
    // white hoist field left of the serration, drawn behind the racing tip. Then the field distils into its own edge:
    // the left boundary follows the serration in from the left until only a thin zigzag ribbon is left (= the stroke).
    const tipY = C.lerp(FLAG.y0, FLAG.y1, C.easeOutQuart(C.prog(t, T.draw0 - 0.18, T.draw1 + 0.18)));
    const u = C.prog(t, T.distill0, T.distill1 - T.distill0);
    if (u >= 1) return tipY;
    const w = C.lerp(FLAG.bx + 60, 10, C.easeInOutCubic(u));          // ribbon width
    const edge = polyUpTo(serrationPts(FLAG.y0, FLAG.y1, FLAG.bx, FLAG.d, FLAG.n), tipY);
    ctx.save(); ctx.beginPath();
    edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = edge.length - 1; i >= 0; i--) ctx.lineTo(edge[i][0] - w, edge[i][1]);
    ctx.closePath(); ctx.fillStyle = PAL.white; ctx.fill(); ctx.restore();
    return tipY;
  }

  // the serration stroke: vertical flag edge -> horizontal band of 9 teeth along the frame's top row
  function serrationStroke(ctx, t, tipY) {
    const u = C.INOUT(C.prog(t, T.morph0, T.morph1 - T.morph0));
    const fade = 1 - C.easeInCubic(C.prog(t, T.tiles0 + 0.1, 0.9));       // teeth hand over to tiles
    if (fade <= 0.001 || t < T.distill1 - 0.12) return;
    // local frame: line along y, length 1920 (centre 960). end pose: rotated +90deg, length 9*75, centred on band
    const len0 = FLAG.y1 - FLAG.y0, len1 = 9 * CELL;
    const sc = C.lerp(1, len1 / len0, u);
    const ang = C.lerp(0, -Math.PI / 2, u) + 0.0;
    const px = C.lerp(FLAG.bx, SQ.x0 - CELL / 2 + len1 / 2, u);
    const py = C.lerp((FLAG.y0 + FLAG.y1) / 2, SQ.y0 + CELL * 0.18, u);
    const depth = C.lerp(FLAG.d, CELL * 0.72 / sc, u);
    const pts = serrationPts(-len0 / 2, len0 / 2, 0, depth, FLAG.n);
    const visible = u > 0 ? pts : polyUpTo(pts, tipY - (FLAG.y0 + FLAG.y1) / 2);
    const lw = C.lerp(10, 5, u) / sc;
    const drawPath = () => {
      ctx.beginPath(); visible.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    };
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.scale(sc, sc);
    ctx.globalAlpha = fade; ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    // on maroon the edge is white; inside the opened canvas it takes the look's stroke colour
    ctx.lineWidth = lw; ctx.strokeStyle = PAL.white; drawPath(); ctx.stroke();
    ctx.restore();
    const r = C.lerp(0, 2300, C.INOUT(C.prog(t, T.reveal0, T.reveal1 - T.reveal0)));
    if (r > 0.5) {
      ctx.save(); ctx.beginPath(); ctx.arc(CX, SQ.y0, r, 0, Math.PI * 2); ctx.clip();
      ctx.translate(px, py); ctx.rotate(ang); ctx.scale(sc, sc); ctx.globalAlpha = fade;
      ctx.lineWidth = lw; ctx.strokeStyle = L.stroke; ctx.lineJoin = 'miter'; drawPath(); ctx.stroke(); ctx.restore();
    }
    // gold glint on the racing tip (only while drawing)
    const ga = 1 - C.prog(t, T.draw1 - 0.1, 0.35);
    if (ga > 0 && u === 0) {
      const last = visible[visible.length - 1];
      const gx = px + last[0], gy = py + last[1];
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 90);
      g.addColorStop(0, rgba('#FFF1C9', 0.95 * ga)); g.addColorStop(0.25, rgba(PAL.gold, 0.55 * ga)); g.addColorStop(1, rgba(PAL.gold, 0));
      ctx.fillStyle = g; ctx.fillRect(gx - 90, gy - 90, 180, 180);
    }
  }

  function tiles(ctx, t) {
    for (let k = 0; k < NT; k++) {
      let x, y, rot, s, a = 1;
      if (k < 8) {                                   // the band = top row of the future frame
        const t0 = T.tiles0 + k * 0.07;
        s = C.SETTLE(C.prog(t, t0, 0.55)); a = C.easeOutCubic(C.prog(t, t0, 0.25));
        [x, y, rot] = perim(k * CELL);
      } else if (k === 8) {                          // 9th tooth's tile: sits at the band's end, then turns the corner
        const t0 = T.tiles0 + 8 * 0.07;
        s = C.SETTLE(C.prog(t, t0, 0.55)); a = C.easeOutCubic(C.prog(t, t0, 0.25));
        const w = C.INOUT(C.prog(t, T.wrap0, 0.5));
        const [qx, qy, qr] = perim(8 * CELL);
        x = C.lerp(SQ.x0 + 8 * CELL, qx, w); y = C.lerp(SQ.y0, qy, w); rot = C.lerp(0, qr, w);
      } else {                                       // the pattern keeps growing clockwise round the square
        const t0 = T.wrap0 + 0.22 + (k - 9) * 0.045;
        s = C.SETTLE(C.prog(t, t0, 0.5)); a = C.easeOutCubic(C.prog(t, t0, 0.22));
        [x, y, rot] = perim(k * CELL);
      }
      tile(ctx, k, x, y, rot, s, a);
    }
    // gold rules along the band, then along the whole frame
    const r1 = C.easeOutCubic(C.prog(t, T.tiles0 + 0.2, 0.9));
    if (r1 > 0) {
      ctx.save(); ctx.strokeStyle = L.rule; ctx.lineWidth = 3;
      const xL = SQ.x0 - CELL / 2, top = SQ.y0 - CELL / 2 - 12;
      const grow = C.easeOutCubic(C.prog(t, T.wrap0 + 0.2, 1.2));
      // outer rule: draws round the square as the tiles grow
      const outer = SQ.side + CELL + 24, per = 4 * outer;
      const lenTop = r1 * (9 * CELL + 12);
      const len = Math.max(lenTop, grow * per);
      ctx.beginPath(); walkSquare(ctx, xL - 12, top, outer, Math.min(len, per)); ctx.stroke();
      const inner = SQ.side - CELL - 24;
      const gi = C.easeOutCubic(C.prog(t, T.wrap0 + 0.45, 1.1));
      if (gi > 0) { ctx.beginPath(); walkSquare(ctx, SQ.x0 + CELL / 2 + 12, SQ.y0 + CELL / 2 + 12, inner, gi * 4 * inner); ctx.stroke(); }
      ctx.restore();
    }
  }
  function walkSquare(ctx, x0, y0, side, len) {
    const c = [[x0, y0], [x0 + side, y0], [x0 + side, y0 + side], [x0, y0 + side], [x0, y0]];
    ctx.moveTo(x0, y0); let left = len;
    for (let i = 1; i < c.length && left > 0; i++) {
      const seg = Math.min(side, left), u = seg / side;
      ctx.lineTo(C.lerp(c[i - 1][0], c[i][0], u), C.lerp(c[i - 1][1], c[i][1], u)); left -= seg;
    }
  }

  function glint(ctx, t) {
    // a soft light that travels once round the frame on the end card
    const p = C.prog(t, 7.6, 2.6); if (p <= 0 || p >= 1) return;
    const outer = SQ.side + CELL + 24, x0 = SQ.x0 - CELL / 2 - 12, y0 = SQ.y0 - CELL / 2 - 12;
    const s = C.easeInOutSine(p) * 4 * outer, side = Math.floor(s / outer), f = (s % outer);
    const pts = [[x0, y0], [x0 + outer, y0], [x0 + outer, y0 + outer], [x0, y0 + outer], [x0, y0]];
    const a0 = pts[Math.min(side, 3)], a1 = pts[Math.min(side, 3) + 1];
    const gx = C.lerp(a0[0], a1[0], f / outer), gy = C.lerp(a0[1], a1[1], f / outer);
    const al = Math.sin(Math.PI * p) * 0.9;
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 70);
    g.addColorStop(0, rgba(L.glint, al)); g.addColorStop(1, rgba(L.glint, 0));
    ctx.fillStyle = g; ctx.fillRect(gx - 70, gy - 70, 140, 140);
  }

  function logo(ctx, t) {
    if (!logoImg) return;
    const p = C.prog(t, T.logo0, 0.8), a = C.easeOutCubic(C.prog(t, T.logo0, 0.45));
    if (a <= 0.001) return;
    const w = 392, h = w * logoImg.height / logoImg.width;
    const s = C.lerp(0.86, 1, C.SETTLE_SOFT(p)), blur = (1 - C.easeOutCubic(C.prog(t, T.logo0, 0.5))) * 16;
    ctx.save(); ctx.globalAlpha = a; if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
    ctx.translate(CX, CY); ctx.scale(s, s);
    ctx.drawImage(logoImg, -w / 2, -h / 2, w, h); ctx.restore();
  }

  function thread(ctx, t) {
    // Look A: a thin gold thread on the left edge, drawn down as the canvas opens (nod to the QND look & feel)
    if (!L.thread) return;
    const u = C.easeOutCubic(C.prog(t, T.reveal1 - 0.2, 1.4)); if (u <= 0) return;
    ctx.save(); ctx.strokeStyle = PAL.gold; ctx.lineWidth = 4;
    const y = C.lerp(0, H, u);
    ctx.beginPath(); ctx.moveTo(44, 0); ctx.lineTo(44, y); ctx.moveTo(58, 0); ctx.lineTo(58, y * 0.985); ctx.stroke();
    ctx.lineWidth = 2; ctx.globalAlpha = 0.7;
    for (let yy = 30; yy < y - 20; yy += 46) { ctx.beginPath(); ctx.moveTo(44, yy); ctx.lineTo(58, yy + 14); ctx.stroke(); }
    ctx.restore();
  }

  function camera(ctx, t, env) {
    // opening push (1.07 -> 1.0, ease-out from frame 0), then a slow continuous drift in on the end card
    const s0 = C.lerp(1.07, 1.0, C.easeOutCubic(C.prog(t, 0, 2.2)));
    const s1 = 1 + 0.03 * C.easeInOutSine(C.prog(t, 6.6, 5.4));
    const s = s0 * s1;
    ctx.setTransform(env.scale, 0, 0, env.scale, 0, 0);
    ctx.translate(CX, 1000); ctx.scale(s, s); ctx.translate(-CX, -1000);
  }

  Director.scene({
    async setup(env) {
      logoImg = await new Promise((res, rej) => {
        const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('logo not found'));
        im.src = L.logo === 'white' ? 'img/poke_logo_white_alpha.png' : 'img/poke_logo_petrol.png';
      });
    },
    draw(ctx, t, env) {
      ctx.setTransform(env.scale, 0, 0, env.scale, 0, 0);
      background(ctx, t);
      camera(ctx, t, env);
      thread(ctx, t);
      const tipY = flagWhite(ctx, t);
      tiles(ctx, t);
      serrationStroke(ctx, t, tipY);
      logo(ctx, t);
      glint(ctx, t);
      arabicHeadline(ctx, t);
      englishLines(ctx, t);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1;
    },
  });
})();
