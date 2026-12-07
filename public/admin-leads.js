// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Super admin: every lead from every agent, filtered by agent, dates, status.
const $ = (s) => document.querySelector(s);
const { esc, when, dur, api, num, LEAD, pill } = window.UI;

function query() {
  const p = new URLSearchParams();
  for (const [k, id] of [['agent', '#f-agent'], ['from', '#f-from'], ['to', '#f-to'], ['status', '#status'], ['q', '#q']]) {
    const v = $(id).value.trim();
    if (v) p.set(k, v);
  }
  return p.toString();
}

let page = 1;
async function load() {
  const q = query();
  $('#csv').href = '/admin/leads.csv' + (q ? '?' + q : '');
  const data = await api(`/api/admin/leads?${q}&page=${page}`);
  const { rows, summary: s } = data;
  UI.pager($('#leads-pager'), data.page, data.pages, (n) => { page = n; load(); });
  $('#count').innerHTML = `<span><b>${num(s.total)}</b> lead${s.total === 1 ? '' : 's'}${q ? ' match' : ' in total'}</span>
    <span><b>${num(s.opened)}</b> opened</span>${s.waiting ? `<span><b>${num(s.waiting)}</b> waiting for credits</span>` : ''}
    ${s.failed ? `<span><b>${num(s.failed)}</b> failed</span>` : ''}${s.not_opened ? `<span><b>${num(s.not_opened)}</b> skipped / expired</span>` : ''}
    <span><b>${num(s.credits)}</b> credits used</span>
`;
  $('#leads').innerHTML = rows.map((l) => `<tr>
    <td class="small">${esc(when(l.received_at))}</td>
    <td><a href="/admin/agents/${l.agent_id}">${esc(l.agent_name)}</a>${l.wa_label || l.wa_phone ? `<div class="muted small">via ${esc(l.wa_label || '+' + l.wa_phone)}</div>` : ''}</td>
    <td>${esc(l.ref || '–')}</td>
    <td>${esc(l.title || '')}<div class="muted small"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url.replace(/^https?:\/\//, '').slice(0, 50))}</a></div></td>
    <td>${pill(l.status, LEAD[l.status] || l.status)}${l.last_error && l.status !== 'opened' ? `<div class="muted small">${esc(l.last_error)}</div>` : ''}</td>
    <td class="num">${l.opened_at ? dur(Math.round((l.opened_at - l.msg_ts) / 1000)) : ''}</td>
    <td class="num">${l.charged ? '−' + l.charged : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No leads match.</td></tr>';
}

async function loadAgents() {
  const agents = await api('/api/admin/agents');
  $('#f-agent').innerHTML = '<option value="">All agents</option>' + agents
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => `<option value="${a.id}">${esc(a.name)}${a.company_name ? ' · ' + esc(a.company_name) : ''}</option>`).join('');
  const pre = new URLSearchParams(location.search).get('agent');
  if (pre) $('#f-agent').value = pre;
}

const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
document.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => {
  const now = new Date();
  const r = b.dataset.range;
  if (r === 'clear') for (const id of ['#f-agent', '#f-from', '#f-to', '#status', '#q']) $(id).value = '';
  if (r === 'today') $('#f-from').value = $('#f-to').value = ymd(now);
  if (r === '7') { $('#f-from').value = ymd(new Date(now - 6 * 864e5)); $('#f-to').value = ymd(now); }
  if (r === 'month') { $('#f-from').value = ymd(new Date(now.getFullYear(), now.getMonth(), 1)); $('#f-to').value = ymd(now); }
  page = 1; load();
}));
let t;
$('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { page = 1; load(); }, 300); });
for (const id of ['#f-agent', '#f-from', '#f-to', '#status']) $(id).addEventListener('change', () => { page = 1; load(); });
loadAgents().then(load);
setInterval(load, 30000);
