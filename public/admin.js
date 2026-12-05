const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let agents = [];

async function load() {
  const r = await fetch('/api/admin/agents');
  if (!r.ok) { $('#agents').innerHTML = '<tr><td colspan="8">Could not load agents.</td></tr>'; return; }
  agents = await r.json();
  render();
}

function render() {
  const q = $('#q').value.trim().toLowerCase();
  const rows = agents.filter((a) => !q || (a.name + ' ' + a.email).toLowerCase().includes(q));
  $('#agents').innerHTML = rows.map((a) => `<tr>
    <td><b>${esc(a.name)}</b>${a.is_admin ? ' <span class="pill opened">super admin</span>' : ''}<div class="muted small">${esc(a.email)} · ${esc(a.phone || '')}</div>
      ${a.email_verified ? '' : '<div class="small" style="color:var(--warn)">email not verified</div>'}
      <div style="margin-top:6px">${a.approved
        ? (a.is_admin ? '' : `<button class="btn ghost sm" data-resetpw="${a.id}">Reset password</button> <button class="btn danger sm" data-suspend="${a.id}">Suspend</button>`)
        : `<span class="pill waiting_credits">Pending approval</span> <button class="btn sm" data-approve="${a.id}">Approve</button>`}</div></td>
    <td><span class="pill ${a.wa_status}">${esc(a.wa_status)}</span><div class="muted small">${a.wa_phone ? '+' + esc(a.wa_phone) : ''}</div></td>
    <td class="num"><b>${a.unlimited ? '∞' : a.credits}</b>
      <div><button class="btn ghost sm" data-unlimited="${a.id}" data-on="${a.unlimited ? 0 : 1}">${a.unlimited ? 'Remove ∞' : 'Make ∞'}</button></div></td>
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
    return load();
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
$('#q').addEventListener('input', render);
load();
setInterval(load, 15000);
