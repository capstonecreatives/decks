// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Live clock in the top bar (Qatar time).
(function () {
  const el = document.getElementById('clock');
  if (!el) return;
  const f = new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Qatar', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const tick = () => { el.textContent = f.format(new Date()) + ' · Doha'; };
  tick(); setInterval(tick, 1000);
})();
