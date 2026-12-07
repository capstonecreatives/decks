// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Super admin: companies and how many agents each may have.
const $ = (s) => document.querySelector(s);
const { esc, num, api } = window.UI;
let companies = [];

async function load() {
  companies = await (await fetch('/api/admin/companies')).json();
  $('#companies').innerHTML = companies.map((c) => {
    const full = c.used >= c.max_agents;
    const over = c.used > c.max_agents;
    return `<tr>
      <td><b>${esc(c.name)}</b>${c.pending ? `<div class="muted small">${num(c.pending)} waiting for approval</div>` : ''}</td>
      <td class="num"><b style="color:${over ? 'var(--err)' : full ? 'var(--warn)' : 'inherit'}">${num(c.used)} / ${num(c.max_agents)}</b>
        <div class="muted small">${over ? 'over the limit' : full ? 'full' : `${num(c.max_agents - c.used)} free`}</div></td>
      <td><div class="adj"><input type="number" min="1" max="10000" step="1" value="${c.max_agents}" data-max="${c.id}" style="width:80px">
        <button class="btn sm" data-save="${c.id}">Save</button></div></td>
      <td><div class="adj"><input readonly value="${esc(c.invite_url)}" data-url="${c.id}" style="width:260px">
        <button class="btn ghost sm" data-copy="${c.id}">Copy</button>
        <button class="btn ghost sm" data-newlink="${c.id}" title="The old link stops working">New link</button></div></td>
      <td>${c.contact_email ? `<b>${esc(c.contact_name)}</b><div class="muted small">${esc(c.contact_email)}</div>` : '<span class="muted">—</span>'}
        <div><button class="btn ghost sm" data-contact="${c.id}">${c.contact_email ? 'Change' : 'Set'}</button></div></td>
      <td><button class="btn ghost sm" data-rename="${c.id}">Rename</button> <button class="btn danger sm" data-del="${c.id}">Delete</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="6" class="muted">No companies yet. Add one above.</td></tr>';
}

$('#new').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    await api('/api/admin/companies', { name: f.get('name'), max_agents: Number(f.get('max_agents')) });
    e.target.reset();
  } catch (err) { alert(err.message); }
  load();
});

document.addEventListener('click', async (e) => {
  const ds = e.target.dataset || {};
  const c = companies.find((x) => String(x.id) === (ds.save || ds.copy || ds.newlink || ds.rename || ds.del || ds.contact));
  if (!c) return;
  try {
    if (ds.save) {
      const max = Number($(`[data-max="${c.id}"]`).value);
      if (max < c.used && !confirm(`${c.name} already has ${c.used} agents. With ${max} seats nobody new can join, but nobody is removed. Continue?`)) return;
      await api(`/api/admin/companies/${c.id}`, { max_agents: max });
    }
    if (ds.copy) {
      const input = $(`[data-url="${c.id}"]`);
      try { await navigator.clipboard.writeText(input.value); } catch { input.select(); document.execCommand('copy'); }
      e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1500);
      return;
    }
    if (ds.newlink) {
      if (!confirm(`Make a new sign-up link for ${c.name}? The current link stops working.`)) return;
      await api(`/api/admin/companies/${c.id}/new-link`, {});
    }
    if (ds.contact) {
      const email = prompt(`Main contact for ${c.name} (their login email). They can link several WhatsApp numbers.\nLeave empty to remove.`, c.contact_email || '');
      if (email === null) return;
      await api(`/api/admin/companies/${c.id}/contact`, { email });
    }
    if (ds.rename) {
      const name = prompt('Company name:', c.name);
      if (!name) return;
      await api(`/api/admin/companies/${c.id}`, { name });
    }
    if (ds.del) {
      if (!confirm(`Delete ${c.name}? Its agents keep their accounts but no longer belong to a company, and the sign-up link stops working.`)) return;
      await api(`/api/admin/companies/${c.id}/delete`, {});
    }
  } catch (err) { alert(err.message); }
  load();
});

load();
