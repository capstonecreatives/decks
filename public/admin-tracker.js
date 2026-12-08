// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Super admin: onboarding tracker.
const $ = (s) => document.querySelector(s);
const { esc, num, kpi, api } = window.UI;
const STATE = { linked: ['Linked', 'connected'], needs_rescan: ['Needs re-scan', 'logged_out'], not_started: ['Not started', ''],
  invited: ['Invited', 'queued'], check: ['Check', 'waiting_qr'], duplicate: ['Duplicate profile', 'skipped'] };
let data = null;
let page = 1;
let only = '';
const KEY = 'aura-tracker-company';

async function load() {
  const company = $('#t-company').value || localStorage.getItem(KEY) || '';
  data = await (await fetch('/api/admin/tracker' + (company ? '?company=' + company : ''))).json();
  const opts = data.companies.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('#t-company').innerHTML = '<option value="">All companies</option>' + opts;
  $('#t-company').value = company;
  $('#t-new-company').innerHTML = '<option value="">No company</option>' + opts;
  $('#t-new-company').value = company;
  const S = data.summary;
  $('#t-kpis').innerHTML = [
    kpi('Agents on the list', num(S.total), S.duplicate ? `${num(S.duplicate)} duplicate profile(s)` : 'as listed on Property Finder'),
    kpi('Linked in Aura', num(S.linked), S.total ? `${Math.round((S.linked / Math.max(1, S.total - S.duplicate)) * 100)}% of agents` : ''),
    kpi('Needs re-scan', num(S.needs_rescan), S.needs_rescan ? '<span style="color:var(--err)">number disconnected</span>' : 'all linked numbers OK'),
    kpi('Still to set up', num(S.to_do), `${num(S.invited)} invited`),
  ].join('');
  const counts = {};
  for (const r of data.rows) counts[r.state] = (counts[r.state] || 0) + 1;
  $('#t-filter').innerHTML = `<div class="presets"><button class="btn ${only ? 'ghost' : ''} sm" data-only="">All ${num(data.rows.length)}</button>` +
    Object.entries(STATE).filter(([k]) => counts[k]).map(([k, [l]]) => `<button class="btn ${only === k ? '' : 'ghost'} sm" data-only="${k}">${l} ${num(counts[k])}</button>`).join('') + '</div>';
  render();
}

function numberLabel(n) { return `${n.label ? n.label + ' · ' : ''}${n.phone ? '+' + n.phone : 'not linked yet'} (${n.owner})`; }

function render() {
  const q = $('#t-q').value.trim().toLowerCase();
  const rows = data.rows.filter((r) => (!only || r.state === only) && (!q || (r.name + ' ' + r.notes + ' ' + (r.wa_label || '')).toLowerCase().includes(q)));
  const pg = UI.paginate(rows, page);
  page = pg.page;
  const used = new Set(data.rows.map((r) => r.wa_account_id).filter(Boolean));
  $('#t-rows').innerHTML = pg.rows.map((r) => {
    const [label, cls] = STATE[r.state] || [r.state, ''];
    const fixed = r.state === 'linked' || r.state === 'needs_rescan';
    const statusCell = fixed
      ? `<span class="pill ${cls}">${label}</span>`
      : `<select data-status="${r.id}" class="small-input" style="padding:5px 10px">${Object.entries(data.statuses).map(([k, l]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const numbers = data.numbers.filter((n) => n.id === r.wa_account_id || !used.has(n.id));
    return `<tr>
      <td><b>${esc(r.name)}</b>${r.superagent ? ' <span class="pill opened">SuperAgent</span>' : ''}${r.company_name && !$('#t-company').value ? `<div class="muted small">${esc(r.company_name)}</div>` : ''}</td>
      <td>${statusCell}</td>
      <td><select data-number="${r.id}" class="small-input" style="padding:5px 10px;max-width:260px"><option value="">— none —</option>${numbers.map((n) => `<option value="${n.id}" ${n.id === r.wa_account_id ? 'selected' : ''}>${esc(numberLabel(n))}</option>`).join('')}</select></td>
      <td class="num">${r.listings == null ? '–' : num(r.listings)}</td>
      <td><input data-notes="${r.id}" value="${esc(r.notes)}" placeholder="Add a note" style="width:220px;padding:6px 10px"></td>
      <td><button class="btn danger sm" data-del="${r.id}" title="Remove from the tracker">Remove</button></td></tr>`;
  }).join('') || `<tr><td colspan="6" class="muted">${data.rows.length ? 'No agents match.' : 'No agents on the tracker yet. Add them below.'}</td></tr>`;
  UI.pager($('#t-pager'), pg.page, pg.pages, (n) => { page = n; render(); });
}

const save = async (id, body) => { try { await api(`/api/admin/tracker/${id}`, body); } catch (e) { alert(e.message); } load(); };
document.addEventListener('change', (e) => {
  const d = e.target.dataset;
  if (d.status) save(d.status, { status: e.target.value });
  if (d.number) save(d.number, { wa_account_id: e.target.value || null });
  if (d.notes) save(d.notes, { notes: e.target.value });
});
document.addEventListener('click', async (e) => {
  const d = e.target.dataset || {};
  if ('only' in d) { only = d.only; page = 1; load(); }
  if (d.del) {
    const r = data.rows.find((x) => String(x.id) === d.del);
    if (!confirm(`Remove ${r.name} from the tracker? Their Aura account and numbers are not touched.`)) return;
    await api(`/api/admin/tracker/${d.del}/delete`, {}).catch((err) => alert(err.message));
    load();
  }
});
$('#t-company').addEventListener('change', () => { localStorage.setItem(KEY, $('#t-company').value); page = 1; load(); });
$('#t-q').addEventListener('input', () => { page = 1; render(); });
$('#t-new').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    await api('/api/admin/tracker', { name: f.get('name'), company_id: f.get('company_id') || null, listings: f.get('listings'), superagent: !!f.get('superagent'), verified: true });
    e.target.reset();
  } catch (err) { alert(err.message); }
  load();
});
load();
setInterval(() => { if (!document.activeElement?.matches('input, select')) load(); }, 30000);
