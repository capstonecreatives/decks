// © 2026 Aura by Capstone Property. All rights reserved. Proprietary and confidential.
// Onboarding tracker (super admin): a company's agents, as listed on Property
// Finder, and whether each one is set up in Aura. An agent with a WhatsApp
// number picked is "Linked" while that number is connected, "Needs re-scan"
// otherwise; without one, the status is what the super admin chose.
import { all, one, run } from './db.js';

export const MANUAL = { not_started: 'Not started', invited: 'Invited', check: 'Check', duplicate: 'Duplicate profile' };
const OK_WA = ['connected', 'connecting', 'reconnecting'];

export function statusOf(r) {
  if (r.wa_account_id && r.wa_status) return OK_WA.includes(r.wa_status) ? 'linked' : 'needs_rescan';
  return r.status;
}

export function listTracker(companyId = null) {
  const rows = all(`SELECT t.*, c.name AS company_name, w.status AS wa_status, w.phone AS wa_phone, w.label AS wa_label
    FROM tracker_agents t LEFT JOIN companies c ON c.id = t.company_id LEFT JOIN wa_accounts w ON w.id = t.wa_account_id
    ${companyId ? 'WHERE t.company_id = ?' : ''} ORDER BY lower(t.name), t.id`, ...(companyId ? [companyId] : []));
  return rows.map((r) => ({ ...r, state: statusOf(r) }));
}

export function trackerSummary(companyId = null) {
  const rows = listTracker(companyId);
  const n = (s) => rows.filter((r) => r.state === s).length;
  return { total: rows.length, linked: n('linked'), needs_rescan: n('needs_rescan'), invited: n('invited'),
    duplicate: n('duplicate'), to_do: n('not_started') + n('invited') + n('check') };
}

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const accountOk = (id) => id == null || !!one('SELECT 1 FROM wa_accounts WHERE id = ?', id);

export function addTracked({ company_id = null, name, superagent = 0, verified = 0, listings = null, status = 'not_started', wa_account_id = null, notes = '' }) {
  const n = clean(name, 80).replace(/,$/, '');
  if (!n) throw new Error('Enter the agent\'s name.');
  if (!MANUAL[status]) status = 'not_started';
  if (!accountOk(wa_account_id)) throw new Error('No such WhatsApp number.');
  return Number(run(`INSERT INTO tracker_agents (company_id, name, superagent, verified, listings, status, wa_account_id, notes)
    VALUES (?,?,?,?,?,?,?,?)`, company_id || null, n, superagent ? 1 : 0, verified ? 1 : 0,
  listings === '' || listings == null ? null : Math.max(0, Math.round(Number(listings)) || 0), status, wa_account_id || null, clean(notes, 500)).lastInsertRowid);
}

export function updateTracked(id, body) {
  const r = one('SELECT * FROM tracker_agents WHERE id = ?', id);
  if (!r) throw new Error('Not found');
  if ('name' in body) { const n = clean(body.name, 80); if (!n) throw new Error('Enter the agent\'s name.'); run('UPDATE tracker_agents SET name = ? WHERE id = ?', n, id); }
  if ('status' in body) { if (!MANUAL[body.status]) throw new Error('Unknown status'); run('UPDATE tracker_agents SET status = ? WHERE id = ?', body.status, id); }
  if ('wa_account_id' in body) {
    const acc = body.wa_account_id ? Number(body.wa_account_id) : null;
    if (!accountOk(acc)) throw new Error('No such WhatsApp number.');
    run('UPDATE tracker_agents SET wa_account_id = ? WHERE id = ?', acc, id);
  }
  if ('notes' in body) run('UPDATE tracker_agents SET notes = ? WHERE id = ?', clean(body.notes, 500), id);
  if ('superagent' in body) run('UPDATE tracker_agents SET superagent = ? WHERE id = ?', body.superagent ? 1 : 0, id);
  if ('listings' in body) run('UPDATE tracker_agents SET listings = ? WHERE id = ?', body.listings === '' || body.listings == null ? null : Math.max(0, Math.round(Number(body.listings)) || 0), id);
  return listTracker().find((x) => x.id === id);
}

export const removeTracked = (id) => run('DELETE FROM tracker_agents WHERE id = ?', id);

// One-off load from a JSON list (setup task). Rows already there (same
// company, name and listings) are left alone, so it is safe to run twice.
export function seedTracker({ company, agents }) {
  const c = one('SELECT id FROM companies WHERE name = ? COLLATE NOCASE', company);
  let added = 0;
  for (const [name, superagent, verified, listings, status, phone, notes] of agents) {
    if (one('SELECT 1 FROM tracker_agents WHERE company_id IS ? AND name = ? AND listings IS ?', c?.id ?? null, clean(name, 80).replace(/,$/, ''), listings ?? null)) continue;
    const acc = phone ? one('SELECT id FROM wa_accounts WHERE phone = ?', String(phone).replace(/\D/g, '')) : null;
    addTracked({ company_id: c?.id, name, superagent, verified, listings, status: MANUAL[status] ? status : 'not_started', wa_account_id: acc?.id ?? null, notes: notes || '' });
    added++;
  }
  return added;
}

// Link tracker agents to WhatsApp numbers whose saved name matches theirs
// (one agent only, by full name or first name). Numbers already picked and
// agents already linked are left alone. Returns what it did and what is left.
export function matchByLabel() {
  const rows = all('SELECT id, name, wa_account_id FROM tracker_agents');
  const taken = new Set(rows.map((r) => r.wa_account_id).filter(Boolean));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const linked = [];
  const left = [];
  for (const w of all('SELECT id, label, phone FROM wa_accounts ORDER BY id')) {
    if (taken.has(w.id)) continue;
    const label = norm(w.label);
    const free = rows.filter((r) => !r.wa_account_id);
    let hits = label ? free.filter((r) => norm(r.name) === label || label.includes(norm(r.name))) : [];
    if (!hits.length && label) hits = free.filter((r) => label.split(' ').includes(norm(r.name).split(' ')[0]));
    if (hits.length === 1) {
      run('UPDATE tracker_agents SET wa_account_id = ? WHERE id = ?', w.id, hits[0].id);
      hits[0].wa_account_id = w.id;
      linked.push(`${w.label} (+${w.phone}) -> ${hits[0].name}`);
    } else left.push(`+${w.phone || '?'} "${w.label || ''}"${hits.length > 1 ? ` matches ${hits.map((h) => h.name).join(' / ')}` : ''}`);
  }
  return { linked, left };
}

// Link numbers to agents by phone: "97411111111=Agent Name;…". An agent not on
// the list is added (to the number owner's company) with a note.
export function linkByPhone(spec) {
  const done = [];
  for (const pair of String(spec || '').split(';').map((x) => x.trim()).filter(Boolean)) {
    const [phoneRaw, nameRaw] = pair.split('=');
    const phone = String(phoneRaw).replace(/\D/g, '');
    const name = clean(nameRaw, 80);
    const w = one('SELECT w.id, a.company_id FROM wa_accounts w JOIN agents a ON a.id = w.agent_id WHERE w.phone = ?', phone);
    if (!w || !name) { done.push(`+${phone}: no such linked number`); continue; }
    run('UPDATE tracker_agents SET wa_account_id = NULL WHERE wa_account_id = ?', w.id);
    let t = one('SELECT id FROM tracker_agents WHERE lower(name) = lower(?) ORDER BY id LIMIT 1', name);
    if (!t) t = { id: addTracked({ company_id: w.company_id, name, notes: 'Not on the Property Finder list' }) };
    run('UPDATE tracker_agents SET wa_account_id = ? WHERE id = ?', w.id, t.id);
    done.push(`+${phone} -> ${name}`);
  }
  return done;
}
// "Agent Name=status;…" for agents without a number.
export function setStatuses(spec) {
  const done = [];
  for (const pair of String(spec || '').split(';').map((x) => x.trim()).filter(Boolean)) {
    const [nameRaw, status, ...note] = pair.split('=');
    if (!MANUAL[status]) continue;
    const r = run('UPDATE tracker_agents SET status = ?, notes = CASE WHEN ? <> \'\' THEN ? ELSE notes END WHERE lower(name) = lower(?)', status, note.join('='), note.join('='), clean(nameRaw, 80));
    done.push(`${clean(nameRaw, 80)}: ${status} (${r.changes})`);
  }
  return done;
}
