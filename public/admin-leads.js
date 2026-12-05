// Super admin: every lead from every agent.
const $ = (s) => document.querySelector(s);
const { esc, when, dur, api, LEAD, pill } = window.UI;

async function load() {
  const q = encodeURIComponent($('#q').value.trim());
  const status = encodeURIComponent($('#status').value);
  const rows = await api(`/api/admin/leads?q=${q}&status=${status}`);
  $('#count').textContent = rows.length >= 500 ? 'Showing the newest 500. Use search, or download the CSV for everything.' : `${rows.length} lead(s)`;
  $('#leads').innerHTML = rows.map((l) => `<tr>
    <td class="small">${esc(when(l.received_at))}</td>
    <td><a href="/admin/agents/${l.agent_id}">${esc(l.agent_name)}</a></td>
    <td>${esc(l.ref || '–')}</td>
    <td>${esc(l.title || '')}<div class="muted small"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url.replace(/^https?:\/\//, '').slice(0, 50))}</a></div></td>
    <td>${pill(l.status, LEAD[l.status] || l.status)}${l.last_error && l.status !== 'opened' ? `<div class="muted small">${esc(l.last_error)}</div>` : ''}</td>
    <td class="num">${l.opened_at ? dur(Math.round((l.opened_at - l.msg_ts) / 1000)) : ''}</td>
    <td class="num">${l.charged ? '−' + l.charged : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No leads match.</td></tr>';
}
let t;
$('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 300); });
$('#status').addEventListener('change', load);
load();
setInterval(load, 30000);
