// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
const $ = (s) => document.querySelector(s);
const { esc, num, dur, kpi, pill, WA, when } = window.UI;
let agents = [];

const PAGE = document.body.dataset.page;
let topPage = 1;
let agentsPage = 1;
let topRows = [];

// Overview: what's true right now, then a report for the chosen days.
async function loadOverview() {
  if (PAGE !== 'overview') return;
  const o = await UI.api('/api/admin/overview?' + UI.reportQuery());
  const A = o.agents, L = o.leads, R = o.report, S = R.summary;
  $('#kpis-now').innerHTML = [
    kpi('Agents', num(A.agents), `${num(A.not_approved)} not approved · ${num(A.unlimited)} unlimited · ${num(A.opener_off)} switched off`),
    kpi('WhatsApp linked', num(A.wa_connected), A.wa_needs_attention ? `<span style="color:var(--err)">${num(A.wa_needs_attention)} need to re-scan</span>` : 'all linked accounts OK'),
    kpi('Waiting / queued now', `${num(L.waiting_now)} / ${num(L.queued_now)}`, L.waiting_now ? 'waiting = agent has no credits' : 'nothing stuck'),
    kpi('Credits held by agents', num(A.credits_outstanding), 'excluding unlimited accounts'),
  ].join('');
  const T = o.tracker;
  $('#tracker-card').hidden = !T.total;
  if (T.total) {
    $('#tracker-kpis').innerHTML = [
      kpi('Agents on the list', num(T.total), T.duplicate ? `${num(T.duplicate)} duplicate profile(s)` : ''),
      kpi('Linked in Aura', num(T.linked), `${Math.round((T.linked / Math.max(1, T.total - T.duplicate)) * 100)}% of agents`),
      kpi('Needs re-scan', num(T.needs_rescan), T.needs_rescan ? '<span style="color:var(--err)">number disconnected</span>' : 'all OK'),
      kpi('Still to set up', num(T.to_do), `${num(T.invited)} invited`),
    ].join('');
  }
  $('#kpis').innerHTML = [
    kpi('Leads received', num(S.total), UI.rangeLabel(R)),
    kpi('Opened', num(S.opened), S.success_rate == null ? '' : `${S.success_rate}% success · median ${dur(S.median_open_seconds)} to open`),
    kpi('Not opened', num(S.failed + S.waiting + S.not_opened), `${num(S.failed)} failed · ${num(S.waiting)} waiting for credits`),
    kpi('Credits used', num(R.credits.used), `${num(R.credits.topped_up)} topped up · ${num(R.credits.welcome)} welcome`),
  ].join('');
  UI.showRange(R);
  $('#chart-note').textContent = `· ${R.timeZone.split('/').pop().replace('_', ' ')} time`;
  UI.barChart($('#chart'), R.daily, { table: $('#chart-table') });
  $('#report-csv').href = `/admin/leads.csv?from=${R.from}&to=${R.to}`;
  topRows = R.top;
  renderTop();
}
function renderTop() {
  const pg = UI.paginate(topRows, topPage);
  topPage = pg.page;
  $('#top').innerHTML = pg.rows.map((a) => `<tr>
    <td><a href="/admin/agents/${a.id}"><b>${esc(a.name)}</b></a><div class="muted small">${esc(a.email)}</div></td>
    <td class="small">${esc(a.company_name || '–')}</td>
    <td class="num"><b>${num(a.received)}</b></td><td class="num">${num(a.opened)}</td><td class="num">${num(a.failed)}</td>
    <td class="num">${a.unlimited ? '∞' : num(a.credits)}</td><td>${pill(a.wa_status, WA[a.wa_status] || a.wa_status)}${a.opener_on ? '' : ' ' + pill('skipped', 'Auto-open off')}</td>
    <td class="small">${esc(when(a.last_lead_at)) || '–'}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">No leads in this period.</td></tr>';
  UI.pager($('#top-pager'), pg.page, pg.pages, (n) => { topPage = n; renderTop(); });
}

async function load() {
  if (PAGE !== 'accounts') return;
  const r = await fetch('/api/admin/agents');
  if (!r.ok) { $('#agents').innerHTML = '<tr><td colspan="8">Could not load agents.</td></tr>'; return; }
  agents = await r.json();
  render();
}

function render() {
  const q = $('#q').value.trim().toLowerCase();
  const co = $('#f-company').value;
  const companies = [...new Set(agents.map((a) => a.company_name).filter(Boolean))].sort();
  const cur = co;
  $('#f-company').innerHTML = '<option value="">All companies</option><option value="-">No company</option>' +
    companies.map((c) => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  $('#f-company').value = cur;
  const all = agents.filter((a) => (!q || (a.name + ' ' + a.email + ' ' + (a.company_name || '')).toLowerCase().includes(q))
    && (!co || (co === '-' ? !a.company_name : a.company_name === co)));
  const pg = UI.paginate(all, agentsPage);
  agentsPage = pg.page;
  UI.pager($('#agents-pager'), pg.page, pg.pages, (n) => { agentsPage = n; render(); });
  $('#agents').innerHTML = pg.rows.map((a) => `<tr>
    <td><a href="/admin/agents/${a.id}"><b>${esc(a.name)}</b></a>${a.is_admin ? ' <span class="pill opened">super admin</span>' : ''}<div class="muted small">${esc(a.email)} · ${esc(a.phone || '')}</div>${a.company_name ? `<div class="small">🏢 ${esc(a.company_name)}</div>` : ''}
      ${a.email_verified ? '' : '<div class="small" style="color:var(--warn)">email not verified</div>'}
      <div style="margin-top:6px">${a.approved
        ? (a.is_admin ? '' : `<button class="btn ghost sm" data-resetpw="${a.id}">Reset password</button> <button class="btn danger sm" data-suspend="${a.id}">Suspend</button>`)
        : `<span class="pill waiting_credits">Pending approval</span> <button class="btn sm" data-approve="${a.id}">Approve</button>`}</div></td>
    <td>${pill(a.wa_status, WA[a.wa_status] || a.wa_status)}${a.opener_on ? '' : ' ' + pill('skipped', 'Auto-open off')}<div class="muted small">${a.wa_phone ? '+' + esc(a.wa_phone) : ''}</div></td>
    <td class="num"><b>${a.unlimited ? '∞' : a.credits}</b>
      ${a.is_admin ? '' : `<div><button class="btn ghost sm" data-unlimited="${a.id}" data-on="${a.unlimited ? 0 : 1}">${a.unlimited ? 'Remove ∞' : 'Make ∞'}</button></div>`}</td>
    <td class="num">${a.opened || 0}</td><td class="num">${a.waiting || 0}</td><td class="num">${a.failed || 0}</td>
    <td class="small">${esc(a.created_at)}</td>
    <td><div class="adj"><input type="number" step="1" placeholder="+100" data-amt="${a.id}">
      <input placeholder="note" data-note="${a.id}" style="width:110px">
      <button class="btn sm" data-apply="${a.id}">Apply</button></div></td>
  </tr>`).join('') || '<tr><td colspan="8" class="muted">No agents.</td></tr>';
}

async function post(url, body = {}) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}

document.addEventListener('click', async (e) => {
  const ds = e.target.dataset || {};
  if (ds.unlimited) {
    const a = agents.find((x) => String(x.id) === ds.unlimited);
    const on = ds.on === '1';
    if (!confirm(on ? `Give ${a.name} unlimited credits? Leads will never be charged.` : `Remove unlimited credits from ${a.name}? Leads will use their balance (${a.credits}) again.`)) return;
    e.target.disabled = true;
    try {
      const r = await post(`/api/admin/agents/${ds.unlimited}/unlimited`, { on });
      if (r.released) alert(`${r.released} waiting lead(s) released.`);
    } catch (err) { alert(err.message); }
    load(); loadOverview().catch(() => {}); return;
  }
  if (ds.resetpw) {
    const a = agents.find((x) => String(x.id) === ds.resetpw);
    if (!confirm(`Reset the password for ${a.name} (${a.email})? They will be logged out everywhere.`)) return;
    try {
      const r = await post(`/api/admin/agents/${ds.resetpw}/reset-password`);
      prompt(`New temporary password for ${r.email}. Copy it and send it to them; they can log in with it right away.`, r.password);
    } catch (err) { alert(err.message); }
    return;
  }
  const approve = e.target.dataset?.approve;
  const suspend = e.target.dataset?.suspend;
  if (approve || suspend) {
    const a = agents.find((x) => String(x.id) === (approve || suspend));
    if (suspend && !confirm(`Suspend ${a.name}? Their WhatsApp is unlinked and leads stop opening. Credits are kept.`)) return;
    e.target.disabled = true;
    try {
      const r = await post(`/api/admin/agents/${approve || suspend}/${approve ? 'approve' : 'suspend'}`);
      if (approve) alert(`${a.name} approved.` + (r.credited ? ' Welcome credits added.' : ''));
    } catch (err) { alert(err.message); }
    return load();
  }
  const id = e.target.dataset?.apply;
  if (!id) return;
  const amount = Number(document.querySelector(`[data-amt="${id}"]`).value);
  const note = document.querySelector(`[data-note="${id}"]`).value;
  if (!amount) return alert('Enter a whole number, e.g. 100 or -5');
  e.target.disabled = true;
  const r = await fetch(`/api/admin/agents/${id}/credits`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount, note }) });
  const j = await r.json();
  e.target.disabled = false;
  if (!r.ok) return alert(j.error);
  alert(`Balance is now ${j.balance}.` + (j.released ? ` ${j.released} waiting lead(s) released.` : ''));
  load();
});
$('#q')?.addEventListener('input', () => { agentsPage = 1; render(); });
$('#f-company')?.addEventListener('change', () => { agentsPage = 1; render(); });
UI.reportRange(() => { topPage = 1; loadOverview().catch((e) => console.error(e)); });
load();
loadOverview().catch((e) => console.error(e));
setInterval(() => { if (document.activeElement?.matches('input, select')) return; load(); loadOverview().catch(() => {}); }, 30000);
