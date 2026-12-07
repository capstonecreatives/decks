// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Super admin: everything about one account.
const $ = (s) => document.querySelector(s);
const { esc, when, num, dur, api, LEAD, WA, REASON, pill, kpi } = window.UI;
const ID = Number($('#profile').dataset.id);

async function load() {
  const d = await api(`/api/admin/agents/${ID}`);
  const a = d.agent, L = d.leads;
  const wa = a.wa_status;
  const accs = d.wa_accounts || [];
  const waLine = accs.length <= 1
    ? `${pill(wa, WA[wa] || wa)} ${a.wa_phone ? '+' + esc(a.wa_phone) : ''}${a.wa_connected_at ? ' · linked ' + esc(new Date(a.wa_connected_at).toLocaleString()) : ''}${accs[0]?.lastError ? ' · last error: ' + esc(accs[0].lastError) : ''}`
    : accs.map((x, i) => `${esc(x.label || (x.phone ? '+' + x.phone : 'WhatsApp ' + (i + 1)))}${x.label && x.phone ? ' (+' + esc(x.phone) + ')' : ''} ${pill(x.status, WA[x.status] || x.status)}`).join(' · ');
  document.title = `${a.name} · Aura by Capstone Property`;
  $('#profile').innerHTML = `
    <div class="row between">
      <div><h1 style="margin:0">${esc(a.name)} ${a.is_admin ? pill('opened', 'super admin') : ''} ${a.approved ? '' : pill('waiting_credits', 'not approved')}</h1>
        <div class="muted">${esc(a.email)} · ${esc(a.phone || '')} · joined ${esc(a.created_at)}</div>
        <div class="muted small">Auto-open: ${a.opener_on ? pill('opened', 'On') : pill('skipped', 'Off (switched off by agent)')} · WhatsApp${accs.length > 1 ? ` (${accs.length} numbers)` : ''}: ${waLine}
          · email ${a.email_verified ? 'verified' : 'not verified'}${d.last_login_at ? ' · last login ' + esc(when(d.last_login_at)) : ''}</div></div>
      <div class="row">
        ${a.approved ? '' : `<button class="btn" data-act="approve">Approve</button>`}
        ${a.is_admin ? '' : `<button class="btn ghost" data-act="unlimited" data-on="${a.unlimited ? 0 : 1}">${a.unlimited ? 'Remove ∞ unlimited' : 'Make ∞ unlimited'}</button>`}
        ${a.is_admin ? '' : `<form method="post" action="/admin/agents/${a.id}/login-as" style="margin:0"><button class="btn">Log in as ${esc(a.name.split(' ')[0])}</button></form>`}
        ${a.is_admin ? '' : `<button class="btn ghost" data-act="resetpw">Reset password</button>`}
        ${a.is_admin || !a.approved ? '' : `<button class="btn danger" data-act="suspend">Suspend</button>`}
      </div>
    </div>
    ${a.is_admin ? '' : `<div class="row" style="margin-top:12px"><b>Company:</b>&nbsp;
      <select id="company" class="small-input"><option value="">— No company —</option>${(d.companies || []).map((c) =>
        `<option value="${c.id}" ${c.id === a.company_id ? 'selected' : ''}>${esc(c.name)} (${c.used}/${c.max_agents} seats)</option>`).join('')}</select>
      <button class="btn sm" data-act="company">Save</button> <a class="small" href="/admin/companies">Manage companies</a></div>`}
    <div class="row" style="margin-top:12px"><b>Credits:</b>&nbsp;${a.unlimited ? '∞ unlimited' : num(a.credits)}
      <span class="adj" style="margin-left:12px"><input type="number" step="1" placeholder="+100" id="amt"><input placeholder="note" id="note" style="width:140px">
      <button class="btn sm" data-act="credits">Apply</button></span></div>`;
  $('#kpis').innerHTML = [
    kpi('Opened today', num(L.opened_24h), `${num(L.opened_7d)} in 7 days · ${num(L.opened_30d)} in 30 days`),
    kpi('Opened all time', num(L.opened_all), `${num(L.received_all)} leads received`),
    kpi('Success rate (30d)', L.success_rate_30d == null ? '–' : L.success_rate_30d + '%', `${num(L.failed_30d)} failed · ${num(L.expired_30d)} expired`),
    kpi('Median time to open', dur(L.median_open_seconds_30d), `${num(L.waiting_now)} waiting · ${num(L.queued_now)} queued now`),
    kpi('Credits used (all time)', num(d.credits_used_all), a.unlimited ? 'unlimited: not charged' : `${num(a.credits)} left`),
  ].join('');
  UI.barChart($('#chart'), d.daily, { table: $('#chart-table') });
  data = d;
  renderTables();
}
let data = null;
let leadsPage = 1;
let ledgerPage = 1;
function renderTables() {
  const d = data;
  const lp = UI.paginate(d.recent_leads, leadsPage);
  leadsPage = lp.page;
  UI.pager($('#leads-pager'), lp.page, lp.pages, (n) => { leadsPage = n; renderTables(); });
  const gp = UI.paginate(d.ledger, ledgerPage);
  ledgerPage = gp.page;
  UI.pager($('#ledger-pager'), gp.page, gp.pages, (n) => { ledgerPage = n; renderTables(); });
  $('#leads').innerHTML = lp.rows.map((l) => `<tr>
    <td class="small">${esc(when(l.received_at))}</td><td>${esc(l.ref || '–')}</td>
    <td>${esc(l.title || '')}<div class="muted small"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url.replace(/^https?:\/\//, '').slice(0, 60))}</a></div></td>
    <td>${pill(l.status, LEAD[l.status] || l.status)}${l.last_error && l.status !== 'opened' ? `<div class="muted small">${esc(l.last_error)}</div>` : ''}</td>
    <td class="num">${l.opened_at ? dur(Math.round((l.opened_at - l.msg_ts) / 1000)) : ''}</td>
    <td class="num">${l.charged ? '−' + l.charged : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No leads yet.</td></tr>';
  $('#ledger').innerHTML = gp.rows.map((r) => `<tr><td class="small">${esc(when(r.created_at))}</td>
    <td class="num">${r.delta > 0 ? '+' : ''}${r.delta}</td><td class="num">${r.balance_after}</td>
    <td>${esc(REASON[r.reason] || r.reason)}${r.lead_ref ? ' · ' + esc(r.lead_ref) : ''}${r.note ? ' · ' + esc(r.note) : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No credit changes.</td></tr>';
  $('#alerts').innerHTML = d.notifications.map((n) => `<div class="notice">${esc(n.message)}
    <div class="muted small">${esc(when(n.created_at))}${n.read_at ? ' · seen' : ''}</div></div>`).join('') || '<p class="muted">None.</p>';
}

document.addEventListener('click', async (e) => {
  const act = e.target.dataset?.act;
  if (!act) return;
  try {
    if (act === 'approve') await api(`/api/admin/agents/${ID}/approve`, {});
    if (act === 'company') await api(`/api/admin/agents/${ID}/company`, { company_id: $('#company').value ? Number($('#company').value) : null });
    if (act === 'unlimited') {
      const on = e.target.dataset.on === '1';
      if (!confirm(on ? 'Give this account unlimited credits? Leads will never be charged.' : 'Remove unlimited credits? Leads will use the balance again.')) return;
      await api(`/api/admin/agents/${ID}/unlimited`, { on });
    }
    if (act === 'resetpw') {
      if (!confirm('Reset this password? The agent is logged out everywhere.')) return;
      const r = await api(`/api/admin/agents/${ID}/reset-password`, {});
      prompt(`New temporary password for ${r.email}. Copy it and send it to them.`, r.password);
    }
    if (act === 'suspend') {
      if (!confirm('Suspend this agent? WhatsApp is unlinked and leads stop opening. Credits are kept.')) return;
      await api(`/api/admin/agents/${ID}/suspend`, {});
    }
    if (act === 'credits') {
      const amount = Number($('#amt').value);
      if (!amount) return alert('Enter a whole number, e.g. 100 or -5');
      const r = await api(`/api/admin/agents/${ID}/credits`, { amount, note: $('#note').value });
      alert(`Balance is now ${r.balance}.` + (r.released ? ` ${r.released} waiting lead(s) released.` : ''));
    }
  } catch (err) { alert(err.message); }
  load();
});

load().catch((e) => { $('#profile').innerHTML = `<p class="alert err">${esc(e.message)}</p>`; });
setInterval(() => { if (!document.activeElement?.matches('input, select')) load().catch(() => {}); }, 30000);
