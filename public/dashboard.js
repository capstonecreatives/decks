// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (ms) => (ms ? new Date(ms).toLocaleString() : '');
const api = async (url, body) => {
  const r = await fetch(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) { location.href = '/login'; throw new Error('logged out'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
};

const WA_LABEL = {
  connected: 'Connected', connecting: 'Connecting…', reconnecting: 'Reconnecting…', waiting_qr: 'Scan QR',
  not_linked: 'Not linked', logged_out: 'Logged out', replaced: 'Opened elsewhere',
};
const LEAD_LABEL = {
  queued: 'Queued', opening: 'Opening…', opened: 'Opened', waiting_credits: 'Waiting – no credits',
  failed: 'Failed', skipped: 'Skipped', expired: 'Expired',
};
const REASON = { signup_bonus: 'Welcome credits', lead_opened: 'Lead opened', admin_topup: 'Top-up', admin_deduct: 'Adjustment' };

let lastWa = '';
const accName = (a, i) => a.label || (a.phone ? '+' + a.phone : `WhatsApp ${i + 1}`);
let waAccounts = [];
let canMove = false;

// One block per linked number. Agents have one; the super admin can add more.
function renderWa(me) {
  const { accounts, max } = me.wa;
  waAccounts = accounts;
  canMove = !!me.wa.can_move;
  const multi = max > 1;
  const linked = accounts.filter((a) => a.status === 'connected');
  const status = me.wa.status;
  if ($('#wa-status')) {
    $('#wa-status').innerHTML = `<span class="pill ${status}">${esc(WA_LABEL[status] || status)}</span>`;
    $('#wa-phone').textContent = accounts.length > 1 ? `${linked.length} of ${accounts.length} numbers linked`
      : linked[0]?.phone ? '+' + linked[0].phone : '';
  }
  if (!$('#wa-body')) return;   // the numbers are managed on the Agents page
  $('#wa-title').textContent = multi ? 'WhatsApp numbers' : 'WhatsApp connection';
  const ready = me.agent.email_verified && me.agent.approved;
  $('#wa-add').hidden = !(multi && ready && accounts.length && accounts.length < max);

  const key = JSON.stringify([accounts.map((a) => [a.id, a.status, a.qr, a.lastError, a.label, a.phone]), ready, max]);
  if (key === lastWa) return;
  lastWa = key;
  const body = $('#wa-body');
  if (!me.agent.email_verified) {
    body.innerHTML = '<p class="alert warn">Check your inbox and click the verification link to receive your credits and connect WhatsApp.</p>';
    return;
  }
  if (!me.agent.approved) {
    body.innerHTML = '<p class="alert warn">Thanks for registering. Your account is waiting for approval by the admin. ' +
      'Once approved, your free credits are added and you can connect WhatsApp here.</p>';
    return;
  }
  const intro = '<p>Link your WhatsApp once, the same way you link WhatsApp Web. After that, leads are opened even when your laptop is off.</p>';
  if (!accounts.length) {
    body.innerHTML = `${intro}<button class="btn" data-wa="add">Connect WhatsApp</button>`;
    return;
  }
  body.innerHTML = (multi ? `<p class="muted small" style="margin-top:0">Leads from every linked number are opened. The same lead arriving on two numbers is opened (and counted) once. You can link up to ${max}.</p>` : '') +
    accounts.map((a, i) => waBlock(a, i, multi)).join('') +
    (accounts.some((a) => a.status === 'connected') ? '<p class="muted small">This app only reads incoming messages. It never sends, never opens a customer chat and never marks anything as read.</p>' : '');
}

function waBlock(a, i, multi) {
  const head = multi ? `<div class="wa-head"><div><b>${esc(accName(a, i))}</b>${a.label && a.phone ? ` <span class="muted small">+${esc(a.phone)}</span>` : ''}</div>
    <span class="pill ${a.status}">${esc(WA_LABEL[a.status] || a.status)}</span></div>` : '';
  const rename = multi ? `<button class="btn ghost sm" data-wa="label" data-id="${a.id}">Rename</button>` : '';
  const remove = (multi ? `<button class="btn ghost sm" data-wa="remove" data-id="${a.id}">Remove</button>` : '') +
    (canMove ? ` <button class="btn ghost sm" data-wa="move" data-id="${a.id}">Move to…</button>` : '');
  let inner;
  if (a.status === 'connected') {
    inner = `<p>${multi ? '✅ Leads sent to this number are opened automatically, 24/7.'
      : `✅ Linked${a.phone ? ' as <b>+' + esc(a.phone) + '</b>' : ''}. New Property Finder leads are opened automatically, 24/7 — your laptop can be off.`}</p>
      <div class="row"><button class="btn danger sm" data-wa="off" data-id="${a.id}">Disconnect</button>${rename}${remove}</div>`;
  } else if (a.status === 'waiting_qr' && a.qr) {
    inner = `<div class="qr"><img alt="WhatsApp QR code" src="${a.qr}">
      <ol class="steps"><li>Open WhatsApp on ${multi ? 'the phone you want to add' : 'your phone'}</li><li>Settings → <b>Linked devices</b> → <b>Link a device</b></li>
      <li>Scan this code</li></ol></div>
      <p class="muted small">The code refreshes by itself. If it stops, press Connect again.</p>${multi ? `<div class="row">${remove}</div>` : ''}`;
  } else if (['connecting', 'reconnecting'].includes(a.status)) {
    inner = '<p>Connecting to WhatsApp…</p>';
  } else {
    const why = a.status === 'logged_out' ? '<p class="alert err">WhatsApp was unlinked. Leads from this number are not being opened until you scan again.</p>'
      : a.status === 'replaced' ? '<p class="alert err">This WhatsApp session was opened somewhere else.</p>'
      : a.lastError ? `<p class="alert warn">Last attempt did not finish: ${esc(a.lastError)}. Press Connect to try again.</p>` : '';
    inner = `${why}${multi ? '' : '<p>Link your WhatsApp once, the same way you link WhatsApp Web. After that, leads are opened even when your laptop is off.</p>'}
      <div class="row"><button class="btn sm" data-wa="on" data-id="${a.id}">Connect${a.phone ? '' : ' (scan QR)'}</button>${rename}${remove}</div>`;
  }
  return multi ? `<div class="wa-acc">${head}${inner}</div>` : inner;
}

async function waAction(act, id, btn) {
  try {
    if (act === 'add') {
      let label = '';
      if (waAccounts.length) {
        label = prompt('Name for this number (optional), e.g. "Office line":', '');
        if (label === null) return;
      }
      if (btn) btn.disabled = true;
      await api('/api/whatsapp/accounts', { label });
    } else if (act === 'on') {
      if (btn) btn.disabled = true;
      await api(`/api/whatsapp/accounts/${id}/connect`, {});
    } else if (act === 'off') {
      if (!confirm('Unlink this WhatsApp number? Leads sent to it will stop being opened.')) return;
      await api(`/api/whatsapp/accounts/${id}/disconnect`, {});
    } else if (act === 'remove') {
      if (!confirm('Remove this WhatsApp number? It is unlinked and removed from the list.')) return;
      await api(`/api/whatsapp/accounts/${id}/remove`, {});
    } else if (act === 'move') {
      const a = waAccounts.find((x) => String(x.id) === String(id));
      const email = prompt(`Move ${a ? accName(a, 0) : 'this number'} to which account? Enter their login email.\nThe number stays linked (no new QR). New leads from it go to that account.`, '');
      if (!email) return;
      const r = await api(`/api/admin/wa-accounts/${id}/move`, { email });
      alert(`Moved to ${r.to.name} (${r.to.email}).`);
    } else if (act === 'label') {
      const a = waAccounts.find((x) => String(x.id) === String(id));
      const label = prompt('Name for this number:', a?.label || '');
      if (label === null) return;
      await api(`/api/whatsapp/accounts/${id}/label`, { label });
    }
  } catch (err) { alert(err.message); }
  lastWa = '';
  refresh();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-wa]');
  if (b) waAction(b.dataset.wa, b.dataset.id, b);
});
$('#wa-add')?.addEventListener('click', (e) => waAction('add', null, e.target));

// With several numbers, show which one the lead came in on.
function via(l) {
  if (waAccounts.length < 2 || !l.wa_account_id) return '';
  const i = waAccounts.findIndex((a) => a.id === l.wa_account_id);
  return i < 0 ? '' : `<div class="muted small">via ${esc(accName(waAccounts[i], i))}</div>`;
}
// ---------- filters: agent (WhatsApp number), dates, status, search ----------
function filterQuery() {
  const p = new URLSearchParams();
  for (const [k, id] of [['number', '#f-number'], ['from', '#f-from'], ['to', '#f-to'], ['status', '#f-status'], ['q', '#q']]) {
    const v = ($(id)?.value || '').trim();
    if (v) p.set(k, v);
  }
  return p.toString();
}
let lastNumbers = '';
function renderNumberFilter() {
  const key = JSON.stringify(waAccounts.map((a) => [a.id, a.label, a.phone]));
  if (key === lastNumbers) return;
  lastNumbers = key;
  $('#f-number-wrap').hidden = waAccounts.length < 2;
  const cur = $('#f-number').value;
  $('#f-number').innerHTML = '<option value="">All</option>' +
    waAccounts.map((a, i) => `<option value="${a.id}">${esc(accName(a, i))}</option>`).join('');
  $('#f-number').value = waAccounts.some((a) => String(a.id) === cur) ? cur : '';
}
const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
function setRange(r) {
  const now = new Date();
  if (r === 'clear') { for (const id of ['#f-number', '#f-from', '#f-to', '#f-status', '#q']) $(id).value = ''; }
  if (r === 'today') { $('#f-from').value = $('#f-to').value = ymd(now); }
  if (r === '7') { $('#f-from').value = ymd(new Date(now - 6 * 864e5)); $('#f-to').value = ymd(now); }
  if (r === 'month') { $('#f-from').value = ymd(new Date(now.getFullYear(), now.getMonth(), 1)); $('#f-to').value = ymd(now); }
  applyFilters();
}
function applyFilters() {
  leadsPage = 1;
  const q = filterQuery();
  $('#csv').href = '/leads.csv' + (q ? '?' + q : '');
  refresh();
}
for (const id of ['#f-number', '#f-from', '#f-to', '#f-status']) $(id)?.addEventListener('change', applyFilters);
document.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => { leadsPage = 1; setRange(b.dataset.range); }));

function renderSummary(s) {
  const filtered = !!filterQuery();
  const scope = PAGE === 'dashboard' ? ' in this period' : filtered ? ' match' : ' in total';
  $('#f-summary').innerHTML = `<span><b>${s.total}</b> lead${s.total === 1 ? '' : 's'}${scope}</span>
    <span><b>${s.opened}</b> opened</span>${s.waiting ? `<span><b>${s.waiting}</b> waiting for credits</span>` : ''}
    ${s.failed ? `<span><b>${s.failed}</b> failed</span>` : ''}${s.not_opened ? `<span><b>${s.not_opened}</b> skipped / expired</span>` : ''}
    <span><b>${s.credits}</b> credit${s.credits === 1 ? '' : 's'} used</span>`;
}

function renderLeads(data) {
  const leads = data.rows;
  renderSummary(data.summary);
  UI.pager($('#leads-pager'), data.page, data.pages, (n) => { leadsPage = n; refresh(); });
  $('#leads').innerHTML = leads.length ? leads.map((l) => `<tr>
    <td>${esc(when(l.received_at))}</td>
    <td>${esc(l.ref || '–')}${via(l)}</td>
    <td>${esc(l.title || '')}<div class="muted small"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url.replace(/^https?:\/\//, '').slice(0, 60))}</a></div></td>
    <td><span class="pill ${l.status}">${esc(LEAD_LABEL[l.status] || l.status)}</span>
      ${l.status === 'opened' ? `<div class="muted small">${esc(when(l.opened_at))}</div>` : ''}
      ${l.last_error && l.status !== 'opened' ? `<div class="muted small">${esc(l.last_error)}</div>` : ''}</td>
    <td class="num">${l.charged ? '−' + l.charged : ''}</td>
    <td>${['failed', 'expired', 'skipped'].includes(l.status) ? `<button class="btn ghost sm" data-retry="${l.id}">Retry</button>` : ''}</td>
  </tr>`).join('') : `<tr><td colspan="6" class="muted">${filterQuery() ? 'No leads match these filters.' : 'No leads yet. New Property Finder leads will appear here as they arrive.'}</td></tr>`;
}

function renderLedger(data) {
  $('#ledger').innerHTML = data.rows.map((r) => `<tr><td>${esc(when(r.created_at))}</td>
    <td class="num">${r.delta > 0 ? '+' : ''}${r.delta}</td><td class="num">${r.balance_after}</td>
    <td>${esc(REASON[r.reason] || r.reason)}${r.lead_ref ? ' · ' + esc(r.lead_ref) : ''}${r.note ? ' · ' + esc(r.note) : ''}</td></tr>`).join('')
    || '<tr><td colspan="4" class="muted">No credit changes in this period.</td></tr>';
  $('#c-used').textContent = UI.num(data.summary.used);
  $('#c-used-sub').textContent = `${UI.num(data.summary.leads)} lead${data.summary.leads === 1 ? '' : 's'} opened`;
  $('#c-added').textContent = UI.num(data.summary.added);
  UI.pager($('#ledger-pager'), data.page, data.pages, (n) => { ledgerPage = n; refresh(); });
}

async function renderNotices(unread) {
  const box = $('#notices');
  if (!unread) { box.hidden = true; return; }
  const items = (await api('/api/notifications')).filter((n) => !n.read_at);
  box.hidden = !items.length;
  box.innerHTML = '<div class="row between"><h2>Notifications</h2><button class="btn ghost sm" id="dismiss">Dismiss all</button></div>' +
    items.map((n) => `<div class="notice">${esc(n.message)} <span class="muted small">${esc(when(n.created_at))}</span></div>`).join('');
  $('#dismiss').onclick = async () => { await api('/api/notifications/read', {}); box.hidden = true; };
}

let openerBusy = false;
function renderOpener(a) {
  const on = a.opener_on;
  const live = document.getElementById('live');
  if (live) { live.textContent = on ? '● Opener running 24/7' : '● Opener off'; live.classList.toggle('off', !on); }
  const sw = $('#opener-switch');
  if (!sw) return;
  sw.setAttribute('aria-checked', String(on));
  sw.disabled = openerBusy || !a.approved;
  $('#opener-card').classList.toggle('off', !on);
  $('#opener-text').innerHTML = !a.approved ? 'Available once your account is approved.'
    : on ? '<b style="color:var(--ok)">On.</b> New Property Finder leads are opened automatically, 24/7.'
    : '<b>Off.</b> New leads are only listed — not opened and not charged. Turn on to resume.';
}
$('#opener-switch')?.addEventListener('click', async () => {
  const sw = $('#opener-switch');
  const turnOn = sw.getAttribute('aria-checked') !== 'true';
  if (!turnOn && !confirm('Turn auto-open off? New leads will not be opened (and not charged) until you turn it back on.')) return;
  openerBusy = true; sw.disabled = true;
  try {
    const r = await api('/api/opener', { on: turnOn });
    if (!turnOn && r.skipped) alert(`${r.skipped} lead(s) that were waiting were skipped.`);
  } catch (e) { alert(e.message); }
  openerBusy = false;
  refresh();
});

// ---------- what each page loads ----------
const PAGE = document.body.dataset.page;
let leadsPage = 1;
let ledgerPage = 1;

async function refresh() {
  try {
    const me = await api('/api/me');
    renderWa(me);
    renderOpener(me.agent);
    if ($('#credits')) $('#credits').textContent = me.agent.unlimited ? '∞ Unlimited' : me.agent.credits;
    if (PAGE === 'dashboard') {
      const s = me.stats;
      $('#opened24').textContent = s.opened_last_24h || 0;
      $('#stat-line').textContent = `${s.opened || 0} opened all time` +
        (s.waiting_credits ? ` · ${s.waiting_credits} waiting for credits` : '') + (s.failed ? ` · ${s.failed} failed` : '');
      renderNotices(me.unread);
      const r = await api(`/api/leads?${UI.reportQuery()}&page=${leadsPage}`);
      $('#leads-range').textContent = $('#r-from').value ? '· ' + UI.rangeLabel({ from: $('#r-from').value, to: $('#r-to').value }) : '';
      renderLeads(r);
    }
    if (PAGE === 'leads') {
      renderNumberFilter();
      renderLeads(await api(`/api/leads?${filterQuery()}&page=${leadsPage}`));
    }
    if (PAGE === 'credits') {
      const q = new URLSearchParams({ page: ledgerPage, from: $('#c-from').value, to: $('#c-to').value });
      renderLedger(await api('/api/ledger?' + q));
    }
    if ($('#stats-numbers') && (!lastStats || waKeyChanged())) statsLoop();   // first load, and when a number's status changes
  } catch (e) { console.error(e); }
}

document.addEventListener('click', async (e) => {
  const id = e.target.dataset?.retry;
  if (id) { e.target.disabled = true; await api(`/api/leads/${id}/retry`, {}).catch((err) => alert(err.message)); refresh(); }
});
$('#fresh')?.addEventListener('click', async () => {
  if (!confirm('Skip every lead that has not been opened yet? They will not be opened or charged.')) return;
  const r = await api('/api/leads/start-fresh', {});
  alert(`Skipped ${r.skipped} lead(s).`);
  refresh();
});
let qTimer;
$('#q')?.addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(applyFilters, 300); });
$('#sim')?.addEventListener('click', async () => {
  const r = await api('/api/dev/simulate', { text: $('#sim-text').value });
  alert(`Created ${r.created.length} lead(s).`);
  refresh();
});

// Credits page: dates
const monthRange = (back) => {
  const n = new Date();
  const f = new Date(n.getFullYear(), n.getMonth() - back, 1);
  const t = back ? new Date(n.getFullYear(), n.getMonth(), 0) : n;
  return [ymd(f), ymd(t)];
};
document.querySelectorAll('[data-crange]').forEach((b) => b.addEventListener('click', () => {
  const r = b.dataset.crange;
  [$('#c-from').value, $('#c-to').value] = r === 'month' ? monthRange(0) : r === 'lastmonth' ? monthRange(1) : ['', ''];
  ledgerPage = 1; refresh();
}));
for (const id of ['#c-from', '#c-to']) $(id)?.addEventListener('change', () => { ledgerPage = 1; refresh(); });

refresh();
setInterval(refresh, PAGE === 'agents' || PAGE === 'dashboard' ? 4000 : 15000);

// ---------- report: lead statistics for the chosen days ----------
let lastWaKey = '';
function waKeyChanged() {
  const k = JSON.stringify(waAccounts.map((a) => [a.id, a.status, a.label, a.phone]));
  if (k === lastWaKey) return false;
  lastWaKey = k;
  return true;
}
UI.reportRange(() => { lastStats = ''; leadsPage = 1; statsLoop(); refresh(); });
let lastStats = '';
async function renderStats() {
  const s = await api('/api/stats?' + UI.reportQuery());
  UI.showRange(s);
  const key = JSON.stringify([s, waAccounts.map((a) => [a.id, a.status, a.label, a.phone])]);
  if (key === lastStats) return;
  lastStats = key;
  const { kpi, barChart, num, dur } = window.UI;
  const t = s.summary;
  if ($('#stats-kpis')) {
    $('#stats-kpis').innerHTML = [
      kpi('Leads received', num(t.total), `${UI.rangeLabel(s)}`),
      kpi('Opened', num(t.opened), t.success_rate == null ? '' : `${t.success_rate}% success · median ${dur(t.median_open_seconds)} to open`),
      kpi('Not opened', num(t.failed + t.waiting + t.not_opened), `${num(t.failed)} failed · ${num(t.waiting)} waiting for credits`),
      kpi('Credits used', num(s.credits.used), s.credits.topped_up || s.credits.welcome ? `${num(s.credits.topped_up + s.credits.welcome)} added` : ''),
    ].join('');
    $('#stats-note').textContent = `· ${s.timeZone.split('/').pop().replace('_', ' ')} time`;
    barChart($('#stats-chart'), s.daily, { table: $('#stats-table') });
  }

  // Leads per agent (WhatsApp number) for the period.
  const rows = s.perNumber || [];
  const showNumbers = PAGE === 'agents' ? (waAccounts.length || rows.length) : (waAccounts.length > 1 || rows.length > 1);
  $('#numbers-card')?.toggleAttribute('hidden', !showNumbers);
  if (!showNumbers) { $('#stats-numbers').innerHTML = PAGE === 'agents' ? '<p class="muted">No leads in this period.</p>' : ''; return; }
  const name = (id) => {
    const i = waAccounts.findIndex((a) => a.id === id);
    if (i < 0) return `<b>${id == null ? 'Before numbers were tracked' : 'Removed number'}</b>`;
    const a = waAccounts[i];
    return `<b>${esc(accName(a, i))}</b>${a.label && a.phone ? `<div class="muted small">+${esc(a.phone)}</div>` : ''}`;
  };
  const status = (id) => {
    const a = waAccounts.find((x) => x.id === id);
    return a ? `<span class="pill ${a.status}">${esc(WA_LABEL[a.status] || a.status)}</span>` : '<span class="muted">–</span>';
  };
  const byId = new Map(rows.map((r) => [r.id, r]));
  const list = [...waAccounts.map((a) => byId.get(a.id) || { id: a.id }), ...rows.filter((r) => !waAccounts.some((a) => a.id === r.id))]
    .sort((x, y) => (y.received || 0) - (x.received || 0));
  $('#stats-numbers').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Agent / number</th><th>Status</th><th class="num">Leads</th><th class="num">Opened</th><th class="num">Failed</th><th class="num">Waiting</th><th>Last lead</th></tr></thead>
    <tbody>${list.map((r) => `<tr><td>${name(r.id)}</td><td>${status(r.id)}</td><td class="num"><b>${num(r.received || 0)}</b></td><td class="num">${num(r.opened || 0)}</td>
      <td class="num">${num(r.failed || 0)}</td><td class="num">${num(r.waiting || 0)}</td><td class="small">${r.last_at ? esc(when(r.last_at)) : '–'}</td></tr>`).join('')}</tbody></table></div>`;
}
const statsLoop = () => renderStats().catch((e) => console.error(e));
setInterval(statsLoop, 30000);
