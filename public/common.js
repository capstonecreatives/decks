// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Shared helpers for the super admin pages, plus a small SVG bar chart.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (ms) => (ms ? new Date(ms).toLocaleString() : '');
  const num = (n) => (n == null ? '–' : Number(n).toLocaleString());
  const dur = (sec) => {
    if (sec == null) return '–';
    if (sec < 60) return `${sec}s`;
    if (sec < 3600) return `${Math.round(sec / 60)} min`;
    return `${(sec / 3600).toFixed(1)} h`;
  };
  async function api(url, body) {
    const r = await fetch(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 401) { location.href = '/login'; throw new Error('logged out'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Request failed');
    return j;
  }
  const LEAD = { queued: 'Queued', opening: 'Opening…', opened: 'Opened', waiting_credits: 'Waiting – no credits', failed: 'Failed', skipped: 'Skipped', expired: 'Expired' };
  const WA = { connected: 'Connected', connecting: 'Connecting…', reconnecting: 'Reconnecting…', waiting_qr: 'Scan QR', not_linked: 'Not linked', logged_out: 'Logged out', replaced: 'Opened elsewhere' };
  const REASON = { signup_bonus: 'Welcome credits', lead_opened: 'Lead opened', admin_topup: 'Top-up', admin_deduct: 'Adjustment' };
  const pill = (cls, text) => `<span class="pill ${esc(cls)}">${esc(text)}</span>`;

  function kpi(label, value, sub = '') {
    return `<div class="card stat kpi"><div class="label">${esc(label)}</div><div class="big">${value}</div><div class="sub">${sub}</div></div>`;
  }

  const fmtDay = (d, opts) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, opts);

  // Single-series column chart: one hue, no legend (the title names it),
  // recessive grid, <=24px bars with 4px rounded tops, label on the peak only,
  // hover tooltip on every day, and a table view alongside.
  function barChart(el, data, { table } = {}) {
    const draw = () => {
      const W = el.clientWidth, H = el.clientHeight;
      const m = { t: 18, r: 8, b: 24, l: 34 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const max = Math.max(1, ...data.map((d) => d.opened));
      const step = Math.max(1, Math.ceil(max / 4 / (max > 20 ? 5 : 1)) * (max > 20 ? 5 : 1));
      const top = Math.ceil(max / step) * step;
      const y = (v) => m.t + ih - (v / top) * ih;
      const band = iw / data.length;
      const bw = Math.max(2, Math.min(24, band - 2));
      const peak = data.reduce((a, d, i) => (d.opened > data[a].opened ? i : a), 0);
      let g = '<g class="grid">';
      for (let v = step; v <= top; v += step) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
      g += `</g><line class="base" x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}"/><text x="${m.l - 6}" y="${y(0) + 4}" text-anchor="end">0</text>`;
      let bars = '', hits = '';
      const every = Math.ceil(data.length / Math.max(2, Math.floor(iw / 60)));
      data.forEach((d, i) => {
        const cx = m.l + band * i + band / 2, x = cx - bw / 2, h = y(0) - y(d.opened);
        hits += `<rect class="hit" data-i="${i}" x="${m.l + band * i}" y="${m.t}" width="${band}" height="${ih + m.b}"/>`;
        if (h > 0) {
          const r = Math.min(4, bw / 2, h);
          bars += `<path class="bar" data-i="${i}" d="M${x},${y(0)} V${y(d.opened) + r} Q${x},${y(d.opened)} ${x + r},${y(d.opened)} H${x + bw - r} Q${x + bw},${y(d.opened)} ${x + bw},${y(d.opened) + r} V${y(0)} Z"/>`;
        }
        if (i === peak && d.opened > 0) bars += `<text class="lbl" x="${cx}" y="${y(d.opened) - 5}" text-anchor="middle">${d.opened}</text>`;
        if ((data.length - 1 - i) % every === 0) bars += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${esc(fmtDay(d.day, { day: 'numeric', month: 'short' }))}</text>`;
      });
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${g}${bars}${hits}</svg><div class="tip"></div>`;
      const tip = el.querySelector('.tip');
      el.querySelectorAll('.hit').forEach((h) => {
        const i = Number(h.dataset.i), d = data[i];
        h.addEventListener('mouseenter', () => {
          el.querySelectorAll('.bar').forEach((b) => b.classList.toggle('hl', b.dataset.i === String(i)));
          tip.innerHTML = `${esc(fmtDay(d.day, { weekday: 'short', day: 'numeric', month: 'short' }))}: <b>${d.opened}</b> opened`;
          tip.style.left = `${m.l + band * i + band / 2}px`;
          tip.style.top = `${y(d.opened)}px`;
          tip.style.opacity = 1;
        });
        h.addEventListener('mouseleave', () => { tip.style.opacity = 0; el.querySelectorAll('.bar.hl').forEach((b) => b.classList.remove('hl')); });
      });
    };
    draw();
    if (!el._ro) { el._ro = new ResizeObserver(() => draw()); el._ro.observe(el); }
    if (table) {
      table.innerHTML = '<thead><tr><th>Day</th><th>Leads opened</th></tr></thead><tbody>' +
        data.slice().reverse().map((d) => `<tr><td>${esc(fmtDay(d.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</td><td class="num">${d.opened}</td></tr>`).join('') + '</tbody>';
    }
  }

  // ---------- 20 per page ----------
  function pager(el, page, pages, go) {
    if (!el) return;
    if (pages <= 1) { el.innerHTML = ''; return; }
    el.innerHTML = `<button class="btn ghost sm" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹ Previous</button>
      <span class="muted small">Page <b>${page}</b> of ${pages}</span>
      <button class="btn ghost sm" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>Next ›</button>`;
    el.onclick = (e) => { const n = Number(e.target.dataset?.p); if (n) go(n); };
  }
  // Client-side paging for lists the page already has in full.
  const PER = 20;
  function paginate(rows, page) {
    const pages = Math.max(1, Math.ceil(rows.length / PER));
    const p = Math.min(pages, Math.max(1, page));
    return { rows: rows.slice((p - 1) * PER, p * PER), page: p, pages };
  }

  // ---------- report date range (remembered across pages) ----------
  const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
  const KEY = 'aura-report-range';
  function reportQuery() {
    const f = document.getElementById('r-from')?.value || '';
    const t = document.getElementById('r-to')?.value || '';
    return new URLSearchParams({ from: f, to: t }).toString();
  }
  function reportRange(onChange) {
    const from = document.getElementById('r-from');
    const to = document.getElementById('r-to');
    if (!from) return;
    try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); from.value = saved.from || ''; to.value = saved.to || ''; } catch { /* ignore */ }
    // Default: the last 30 days, so every block on the page uses the same dates from the start.
    if (!from.value || !to.value) { const n = new Date(); from.value = ymd(new Date(n - 29 * 864e5)); to.value = ymd(n); }
    const changed = () => { localStorage.setItem(KEY, JSON.stringify({ from: from.value, to: to.value })); onChange(); };
    from.addEventListener('change', changed);
    to.addEventListener('change', changed);
    document.querySelectorAll('[data-rrange]').forEach((b) => b.addEventListener('click', () => {
      const n = new Date();
      const r = b.dataset.rrange;
      if (r === 'today') { from.value = to.value = ymd(n); }
      if (r === '7') { from.value = ymd(new Date(n - 6 * 864e5)); to.value = ymd(n); }
      if (r === '30') { from.value = ymd(new Date(n - 29 * 864e5)); to.value = ymd(n); }
      if (r === 'month') { from.value = ymd(new Date(n.getFullYear(), n.getMonth(), 1)); to.value = ymd(n); }
      if (r === 'lastmonth') { from.value = ymd(new Date(n.getFullYear(), n.getMonth() - 1, 1)); to.value = ymd(new Date(n.getFullYear(), n.getMonth(), 0)); }
      changed();
    }));
  }
  const longDay = (d) => fmtDay(d, { day: 'numeric', month: 'short', year: 'numeric' });
  const rangeLabel = (r) => (r.from === r.to ? longDay(r.from) : `${longDay(r.from)} – ${longDay(r.to)}`);
  // Show the range the server used (default: last 30 days) in empty inputs.
  function showRange(r) {
    const from = document.getElementById('r-from');
    const to = document.getElementById('r-to');
    if (from && !from.value) from.value = r.from;
    if (to && !to.value) to.value = r.to;
  }

  window.UI = { esc, when, num, dur, api, LEAD, WA, REASON, pill, kpi, barChart, pager, paginate, reportQuery, reportRange, rangeLabel, showRange };
})();
